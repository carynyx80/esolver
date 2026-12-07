/** Public stats (pools, burns, proof of reserves) and the admin overview. */
import { computeExposure, userLiabilities, type AdminOverview, type Side, type Stats } from "@called/core";
import { allBalances, prisma, toNum } from "@called/db";
import type { Ctx } from "../context";
import { usdcBalanceOf } from "../lib/chain";
import { positionDto, withdrawalDto } from "../lib/map";
import { withdrawalsPaused } from "./withdrawals";

let reservesCache: { t: number; wallet: number | null; hedge: number | null } | null = null;

async function externalReserves(ctx: Ctx): Promise<{ wallet: number | null; hedge: number | null }> {
  if (reservesCache && ctx.now() - reservesCache.t < 15_000) return reservesCache;
  const [wallet, hedge] = await Promise.all([
    ctx.env.COMPANY_WALLET_ADDRESS
      ? usdcBalanceOf(ctx.env, ctx.chain(), ctx.env.COMPANY_WALLET_ADDRESS).then((b) => Number(b)).catch((e: Error) => {
          ctx.log.warn({ err: e.message }, "company wallet balanceOf failed");
          return null;
        })
      : Promise.resolve(null),
    ctx.trader.accountValueMicro().catch(() => null),
  ]);
  reservesCache = { t: ctx.now(), wallet, hedge };
  return reservesCache;
}

export function resetReservesCache() { reservesCache = null; }

export async function getStats(ctx: Ctx): Promise<Stats> {
  const balances = await allBalances(prisma);
  const [burns, vol, fees] = await Promise.all([
    prisma.burn.findMany({ where: { status: "CONFIRMED" }, select: { tokenAmount: true } }),
    prisma.market.aggregate({ _sum: { volume: true } }),
    prisma.$queryRaw<{ s: bigint | null }[]>`SELECT COALESCE(SUM(amount),0)::bigint AS s FROM "LedgerLine" WHERE account = 'house:fees' AND amount > 0`,
  ]);
  const totalBurned = burns.reduce((s, b) => s + BigInt(b.tokenAmount || "0"), 0n);
  const liabilities = userLiabilities(balances);
  const ext = await externalReserves(ctx);
  const assets = ext.wallet == null && ext.hedge == null ? null : (ext.wallet ?? 0) + (ext.hedge ?? 0);
  return {
    totalBurnedTokens: totalBurned.toString(),
    burnPoolUsdc: balances["pool:burn"] ?? 0,
    jackpotPool: balances["pool:jackpot"] ?? 0,
    opsPool: balances["pool:ops"] ?? 0,
    totalVolume: toNum(vol._sum.volume),
    totalFees: toNum(fees[0]?.s ?? 0n),
    reserves: { companyWalletUsdc: ext.wallet, hedgeVenueUsdc: ext.hedge, userLiabilities: liabilities, ratio: assets == null ? null : liabilities > 0 ? assets / liabilities : null },
    paper: ctx.env.PAPER_MODE,
  };
}

export async function adminOverview(ctx: Ctx): Promise<AdminOverview> {
  const markets = await prisma.market.findMany({
    where: { OR: [{ status: { in: ["OPEN", "PAUSED", "CLOSED"] } }, { positions: { some: { status: "OPEN" } } }] },
    include: { positions: { where: { status: "OPEN" } }, hedges: { where: { status: { in: ["FILLED", "PARTIAL"] } } } },
    orderBy: { closesAt: "asc" },
    take: 300,
  });
  const exposure = markets.map((m) => {
    const e = computeExposure(m.positions.map(positionDto));
    const hedgedShares = m.hedges.reduce((n, h) => n + (h.side === "YES" ? h.filledSize : -h.filledSize), 0);
    return { marketId: m.id, question: m.question, yesShares: e.yesShares, noShares: e.noShares, netShares: e.netShares, worstCase: e.worstCase, hedgedShares, status: m.status };
  });
  const hedges = await prisma.hedge.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  const withdrawals = await prisma.withdrawal.findMany({
    where: { status: { in: ["REQUESTED", "NEEDS_APPROVAL", "APPROVED", "SENDING", "FAILED"] } },
    include: { user: { select: { address: true } } },
    orderBy: { createdAt: "asc" },
    take: 200,
  });
  const byKindRows = await prisma.$queryRaw<{ kind: string; s: bigint }[]>`
    SELECT e.kind, COALESCE(SUM(l.amount),0)::bigint AS s FROM "LedgerLine" l JOIN "LedgerEntry" e ON e.id = l."entryId"
    WHERE l.account = 'house:fees' AND l.amount > 0 GROUP BY e.kind`;
  const pools = await prisma.$queryRaw<{ account: string; s: bigint }[]>`
    SELECT account, COALESCE(SUM(amount),0)::bigint AS s FROM "LedgerLine" WHERE account IN ('pool:burn','pool:jackpot','pool:ops') AND amount > 0 GROUP BY account`;
  const pool = (a: string) => toNum(pools.find((p) => p.account === a)?.s ?? 0n);
  const byKind: Record<string, number> = {};
  for (const r of byKindRows) byKind[r.kind] = toNum(r.s);
  const stats = await getStats(ctx);
  return {
    exposure,
    hedges: hedges.map((h) => ({ id: h.id, marketId: h.marketId, side: h.side as Side, size: h.size, filledSize: h.filledSize, avgPrice: h.avgPrice, status: h.status, createdAt: h.createdAt.toISOString() })),
    withdrawals: withdrawals.map((w) => ({ ...withdrawalDto(w), userAddress: w.user.address })),
    fees: { total: Object.values(byKind).reduce((a, b) => a + b, 0), burn: pool("pool:burn"), jackpot: pool("pool:jackpot"), ops: pool("pool:ops"), byKind },
    treasury: stats.reserves,
    killSwitch: await withdrawalsPaused(ctx, prisma),
  };
}
