/**
 * Settlement: close expired markets → read official result from the market's source → settle positions & parlays
 * via core settlePosition/settleParlay, update streaks (streak jackpot via L.jackpotPayout), notify winners.
 * Idempotent: only OPEN rows are claimed (updateMany where status=OPEN) and ledger entries carry unique keys.
 */
import { L, MICRO, STREAK, nextStreak, settleParlay, settlePosition, streakPayout, tierFor, type Side } from "@called/core";
import { accountBalance, audit, postEntry, prisma, serializable, toNum, type Prisma } from "@called/db";
import type { Ctx } from "../context";
import { parlayDto, positionDto } from "../lib/map";

export interface SettlementResult { closed: number; resolved: number; voided: number; positions: number; parlays: number; jackpots: number; hedges: number }

export async function closeExpiredMarkets(ctx: Ctx): Promise<number> {
  const r = await prisma.market.updateMany({ where: { status: { in: ["OPEN", "PAUSED"] }, closesAt: { lte: new Date(ctx.now()) } }, data: { status: "CLOSED" } });
  return r.count;
}

export async function resolveClosedMarkets(ctx: Ctx): Promise<{ resolved: number; voided: number }> {
  const closed = await prisma.market.findMany({ where: { status: "CLOSED" } });
  let resolved = 0;
  let voided = 0;
  for (const m of closed) {
    const src = ctx.sources.bySource(m.source);
    if (!src) continue;
    let res: Side | "VOID" | null;
    try {
      res = await src.getResolution(m.sourceId);
    } catch (e) {
      ctx.log.warn({ marketId: m.id, err: (e as Error).message }, "getResolution failed");
      continue;
    }
    if (res == null) continue;
    const upd = await prisma.market.updateMany({
      where: { id: m.id, status: "CLOSED" },
      data: res === "VOID" ? { status: "VOID", resolution: null } : { status: "RESOLVED", resolution: res },
    });
    if (upd.count) {
      res === "VOID" ? voided++ : resolved++;
      await audit(prisma, { actor: "worker:settlement", action: "market.resolve", target: m.id, meta: { resolution: res } });
    }
  }
  return { resolved, voided };
}

async function settleOnePosition(ctx: Ctx, positionId: string): Promise<{ settled: boolean; jackpot: boolean }> {
  return serializable(async (tx) => {
    const p = await tx.position.findUnique({ where: { id: positionId }, include: { market: true, user: true } });
    if (!p || p.status !== "OPEN") return { settled: false, jackpot: false };
    const m = p.market;
    const res: Side | "VOID" | null = m.status === "VOID" ? "VOID" : m.status === "RESOLVED" ? (m.resolution as Side | null) : null;
    if (!res) return { settled: false, jackpot: false };
    const r = settlePosition(positionDto(p), res);
    const claim = await tx.position.updateMany({ where: { id: p.id, status: "OPEN" }, data: { status: r.status, payout: BigInt(r.payout), settledAt: new Date(ctx.now()) } });
    if (claim.count !== 1) return { settled: false, jackpot: false };
    await postEntry(tx, { kind: r.status === "VOID" ? "REFUND" : "PAYOUT", ref: p.id, lines: r.lines, idempotencyKey: `settle:${p.id}` });

    let jackpot = false;
    if (res !== "VOID") {
      const won = r.status === "WON";
      const ns = nextStreak(p.user.streak, won, toNum(p.stake));
      const best = Math.max(p.user.bestStreak, ns.hit ? STREAK.LENGTH : ns.streak);
      await tx.user.update({ where: { id: p.userId }, data: { streak: ns.streak, bestStreak: best } });
      if (ns.hit) {
        const pool = await accountBalance(tx, "pool:jackpot");
        const amt = streakPayout(pool, tierFor(toNum(p.user.stakedTokens)).jackpotBoostBps);
        if (amt > 0) {
          await postEntry(tx, { kind: "JACKPOT", ref: p.id, lines: L.jackpotPayout(p.userId, amt), idempotencyKey: `streak:${p.id}`, memo: `${STREAK.LENGTH}-call streak` });
          jackpot = true;
        }
        await tx.notification.create({ data: { userId: p.userId, kind: "STREAK", payload: { positionId: p.id, amount: amt, streak: STREAK.LENGTH } } });
        await audit(tx, { actor: "worker:settlement", action: "streak.jackpot", target: p.userId, meta: { positionId: p.id, amount: amt } });
      }
      if (won) {
        await tx.notification.create({
          data: {
            userId: p.userId,
            kind: "WIN",
            payload: { positionId: p.id, marketId: m.id, question: m.question, side: p.side, payout: r.payout, multiple: r.payout / toNum(p.stake) },
          },
        });
      }
    }
    await audit(tx, { actor: "worker:settlement", action: "settle.position", target: p.id, meta: { status: r.status, payout: r.payout } });
    return { settled: true, jackpot };
  });
}

async function settleOneParlay(ctx: Ctx, parlayId: string): Promise<boolean> {
  return serializable(async (tx) => {
    const p = await tx.parlay.findUnique({ where: { id: parlayId } });
    if (!p || p.status !== "OPEN") return false;
    const dto = parlayDto(p);
    const markets = await tx.market.findMany({ where: { id: { in: dto.legs.map((l) => l.marketId) } } });
    const results: Record<string, Side | "VOID" | null> = {};
    for (const m of markets) results[m.id] = m.status === "VOID" ? "VOID" : m.status === "RESOLVED" ? (m.resolution as Side | null) : null;
    const r = settleParlay(dto, results);
    if (!r) return false;
    const claim = await tx.parlay.updateMany({
      where: { id: p.id, status: "OPEN" },
      data: { status: r.status, payout: BigInt(r.payout), legs: r.legs as unknown as Prisma.InputJsonValue, settledAt: new Date(ctx.now()) },
    });
    if (claim.count !== 1) return false;
    await postEntry(tx, { kind: r.status === "VOID" ? "REFUND" : "PAYOUT", ref: p.id, lines: r.lines, idempotencyKey: `settle:parlay:${p.id}` });
    if (r.status === "WON") {
      await tx.notification.create({ data: { userId: p.userId, kind: "WIN", payload: { parlayId: p.id, payout: r.payout, multiple: r.payout / dto.stake } } });
    }
    await audit(tx, { actor: "worker:settlement", action: "settle.parlay", target: p.id, meta: { status: r.status, payout: r.payout } });
    return true;
  });
}

export async function settleOpenBets(ctx: Ctx): Promise<{ positions: number; parlays: number; jackpots: number }> {
  const pos = await prisma.position.findMany({
    where: { status: "OPEN", market: { status: { in: ["RESOLVED", "VOID"] } } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  let positions = 0;
  let jackpots = 0;
  for (const p of pos) {
    const r = await settleOnePosition(ctx, p.id);
    if (r.settled) positions++;
    if (r.jackpot) jackpots++;
  }
  // parlays: any OPEN parlay with at least one decided leg market
  const decided = new Set((await prisma.market.findMany({ where: { status: { in: ["RESOLVED", "VOID"] } }, select: { id: true } })).map((m) => m.id));
  const openParlays = await prisma.parlay.findMany({ where: { status: "OPEN" }, select: { id: true, legs: true } });
  let parlays = 0;
  for (const p of openParlays) {
    const legs = p.legs as unknown as { marketId: string }[];
    if (!legs.some((l) => decided.has(l.marketId))) continue;
    if (await settleOneParlay(ctx, p.id)) parlays++;
  }
  return { positions, parlays, jackpots };
}

/**
 * Unwind filled hedges on decided markets: the venue pays filledSize USDC per share on the winning side, 0 on the
 * losing side; on VOID we assume the venue refunds cost (notional). Idempotent per hedge via the ledger key.
 */
export async function settleHedges(ctx: Ctx): Promise<number> {
  const hedges = await prisma.hedge.findMany({
    where: { status: { in: ["FILLED", "PARTIAL"] }, market: { status: { in: ["RESOLVED", "VOID"] } } },
    include: { market: true },
  });
  let n = 0;
  for (const h of hedges) {
    const notional = toNum(h.notional);
    if (notional <= 0) continue;
    const value = h.market.status === "VOID" ? notional : h.market.resolution === h.side ? Math.floor(h.filledSize * MICRO) : 0;
    const r = await postEntry(prisma, { kind: "HEDGE", ref: h.id, lines: L.hedgeSettle(notional, value), idempotencyKey: `hedge-settle:${h.id}`, memo: `settle ${h.side} ${h.filledSize} → ${value}` });
    if (r.created) {
      n++;
      await audit(prisma, { actor: "worker:settlement", action: "hedge.settle", target: h.id, meta: { notional, value } });
    }
  }
  return n;
}

export async function runSettlement(ctx: Ctx): Promise<SettlementResult> {
  const closed = await closeExpiredMarkets(ctx);
  const { resolved, voided } = await resolveClosedMarkets(ctx);
  const s = await settleOpenBets(ctx);
  const hedges = await settleHedges(ctx);
  return { closed, resolved, voided, ...s, hedges };
}
