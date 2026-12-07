/** DB row → @called/core DTO mappers (BigInt → number, Date → ISO). */
import type {
  BurnRecord, Category, LedgerEntry as CoreEntry, Market, MarketSourceName, MarketStatus, Parlay, ParlayLeg, Position,
  PositionStatus, PublicUser, Side, Withdrawal,
} from "@called/core";
import { toNum, type Prisma } from "@called/db";

type DbMarket = Prisma.MarketGetPayload<object>;
type DbPosition = Prisma.PositionGetPayload<object>;
type DbParlay = Prisma.ParlayGetPayload<object>;
type DbUser = Prisma.UserGetPayload<object>;
type DbWithdrawal = Prisma.WithdrawalGetPayload<object>;
type DbBurn = Prisma.BurnGetPayload<object>;

export const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function marketDto(m: DbMarket): Market & { curated: boolean; earlyAccessUntil: string | null } {
  return {
    id: m.id,
    source: m.source as MarketSourceName,
    sourceId: m.sourceId,
    question: m.question,
    category: m.category as Category,
    closesAt: m.closesAt.toISOString(),
    status: m.status as MarketStatus,
    yesPrice: m.yesPrice,
    volume: toNum(m.volume),
    resolution: (m.resolution as Side | null) ?? null,
    imageEmoji: m.imageEmoji ?? undefined,
    curated: m.curated,
    earlyAccessUntil: m.earlyAccessUntil?.toISOString() ?? null,
  };
}

export function positionDto(p: DbPosition): Position {
  return {
    id: p.id,
    userId: p.userId,
    marketId: p.marketId,
    side: p.side as Side,
    stake: toNum(p.stake),
    fee: toNum(p.fee),
    shares: p.shares,
    price: p.price,
    status: p.status as PositionStatus,
    private: p.private,
    payout: toNum(p.payout),
    createdAt: p.createdAt.toISOString(),
    settledAt: p.settledAt?.toISOString() ?? null,
    copiedFromUserId: p.copiedFromUserId ?? null,
  };
}

export function parlayDto(p: DbParlay): Parlay {
  return {
    id: p.id,
    userId: p.userId,
    legs: p.legs as unknown as ParlayLeg[],
    stake: toNum(p.stake),
    fee: toNum(p.fee),
    potentialPayout: toNum(p.potentialPayout),
    status: p.status as PositionStatus,
    private: p.private,
    payout: toNum(p.payout),
    createdAt: p.createdAt.toISOString(),
  };
}

export function publicUser(u: Pick<DbUser, "id" | "address" | "displayName" | "streak" | "bestStreak">): PublicUser {
  return { id: u.id, address: u.address, displayName: u.displayName ?? shortAddr(u.address), streak: u.streak, bestStreak: u.bestStreak };
}

export function withdrawalDto(w: DbWithdrawal): Withdrawal {
  return { id: w.id, toAddress: w.toAddress, amount: toNum(w.amount), status: w.status, txHash: w.txHash ?? null, createdAt: w.createdAt.toISOString() };
}

export function burnDto(b: DbBurn): BurnRecord {
  return {
    id: b.id,
    usdcAmount: toNum(b.usdcAmount),
    tokenAmount: b.tokenAmount,
    swapTxHash: b.swapTxHash ?? null,
    burnTxHash: b.burnTxHash ?? null,
    paper: b.paper,
    createdAt: b.createdAt.toISOString(),
  };
}

export function entryDto(e: Prisma.LedgerEntryGetPayload<{ include: { lines: true } }>, onlyAccounts?: (a: string) => boolean): CoreEntry {
  return {
    id: e.id,
    kind: e.kind as CoreEntry["kind"],
    ref: e.ref,
    memo: e.memo ?? undefined,
    createdAt: e.createdAt.toISOString(),
    lines: e.lines.filter((l) => !onlyAccounts || onlyAccounts(l.account)).map((l) => ({ account: l.account as CoreEntry["lines"][number]["account"], amount: toNum(l.amount) })),
  };
}
