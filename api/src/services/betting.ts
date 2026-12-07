/**
 * Instant fills against the house book at the core quote. All money math comes from @called/core
 * (quoteBet / quoteCashout / quoteParlay / L.*), so web paper mode and backend agree.
 * Every mutation: SERIALIZABLE tx + idempotency key (unique constraint → return the original).
 */
import {
  CalledError, L, checkExposure, computeExposure, quoteBet, quoteCashout, quoteParlay, tierFor,
  type CashoutQuote, type Micro, type Parlay, type ParlayQuote, type Position, type Quote, type Side,
} from "@called/core";
import { audit, getBalances, isUniqueViolation, postEntry, prisma, serializable, toNum, type Prisma, type Tx } from "@called/db";
import type { Ctx } from "../context";
import { err } from "../lib/errors";
import { marketDto, parlayDto, positionDto } from "../lib/map";
import { getMarketOr404 } from "./markets";

type DbMarket = Prisma.MarketGetPayload<object>;

async function stakedOf(db: Tx | typeof prisma, userId: string | null | undefined): Promise<number> {
  if (!userId) return 0;
  const u = await db.user.findUnique({ where: { id: userId }, select: { stakedTokens: true } });
  return toNum(u?.stakedTokens);
}

function assertListed(ctx: Ctx, m: DbMarket, staked: number) {
  if (!m.curated) throw new CalledError("MARKET_NOT_LISTED", "Market is not listed", 400);
  if (m.earlyAccessUntil && m.earlyAccessUntil.getTime() > ctx.now() && !tierFor(staked).earlyAccess) {
    throw new CalledError("EARLY_ACCESS_ONLY", `Early access for staked tiers until ${m.earlyAccessUntil.toISOString()}`, 403);
  }
}

async function splitFees(tx: Tx, fee: Micro, ref: string) {
  if (fee > 0) await postEntry(tx, { kind: "FEE_SPLIT", ref, lines: L.feeSplit(fee), idempotencyKey: `feesplit:${ref}` });
}

// ------------------------------------------------------------------ single bets

export async function quote(ctx: Ctx, userId: string | null, args: { marketId: string; side: Side; stake: Micro }): Promise<Quote> {
  const m = await getMarketOr404(prisma, args.marketId);
  const staked = await stakedOf(prisma, userId);
  assertListed(ctx, m, staked);
  return quoteBet({ market: marketDto(m), side: args.side, stake: args.stake, stakedTokens: staked, now: ctx.now() });
}

export interface PlaceBetArgs {
  marketId: string;
  side: Side;
  stake: Micro;
  private?: boolean;
  maxPrice?: number;
  copiedFromUserId?: string;
  idempotencyKey: string;
}

export async function placeBet(ctx: Ctx, userId: string, args: PlaceBetArgs, ip?: string): Promise<Position> {
  const key = `${userId}:${args.idempotencyKey}`;
  const prior = await prisma.position.findUnique({ where: { idempotencyKey: key } });
  if (prior) return positionDto(prior);
  try {
    const pos = await serializable(async (tx) => {
      const again = await tx.position.findUnique({ where: { idempotencyKey: key } });
      if (again) return again;
      const staked = await stakedOf(tx, userId);
      const m = await getMarketOr404(tx, args.marketId);
      assertListed(ctx, m, staked);
      const q = quoteBet({ market: marketDto(m), side: args.side, stake: args.stake, stakedTokens: staked, now: ctx.now() });
      if (args.maxPrice != null && q.price > args.maxPrice + 1e-9) {
        throw new CalledError("SLIPPAGE", `Price moved to ${q.price} (max ${args.maxPrice})`, 409);
      }
      const bal = await getBalances(tx, userId);
      if (bal.available < args.stake) throw new CalledError("INSUFFICIENT_FUNDS", "Insufficient balance", 400);

      const open = await tx.position.findMany({ where: { marketId: m.id, status: "OPEN" } });
      const exposure = computeExposure(open.map(positionDto));
      if (!checkExposure(exposure, args.side, q.shares, q.stake - q.fee)) {
        throw new CalledError("EXPOSURE_LIMIT", "Market exposure limit reached, try a smaller stake", 409);
      }
      let copiedFrom: string | null = null;
      if (args.copiedFromUserId && args.copiedFromUserId !== userId) {
        const src = await tx.user.findUnique({ where: { id: args.copiedFromUserId }, select: { id: true } });
        copiedFrom = src?.id ?? null;
      }

      const p = await tx.position.create({
        data: {
          userId,
          marketId: m.id,
          side: args.side,
          stake: BigInt(q.stake),
          fee: BigInt(q.fee),
          shares: q.shares,
          price: q.price,
          private: !!args.private,
          copiedFromUserId: copiedFrom,
          idempotencyKey: key,
        },
      });
      await postEntry(tx, { kind: "BET", ref: p.id, lines: L.bet(userId, q.stake, q.fee), idempotencyKey: `bet:${p.id}` });
      await splitFees(tx, q.fee, `bet:${p.id}`);
      await tx.market.update({ where: { id: m.id }, data: { volume: { increment: BigInt(q.stake) } } });

      if (!p.private) {
        const followers = await tx.follow.findMany({ where: { followeeId: userId }, select: { followerId: true } });
        if (followers.length) {
          await tx.notification.createMany({
            data: followers.map((f) => ({
              userId: f.followerId,
              kind: "COPY_BET",
              payload: { positionId: p.id, fromUserId: userId, marketId: m.id, question: m.question, side: args.side, price: q.price },
            })),
          });
        }
      }
      await audit(tx, { actor: userId, action: "bet.place", target: p.id, meta: { marketId: m.id, side: args.side, stake: q.stake, fee: q.fee, price: q.price, private: p.private }, ip });
      return p;
    });
    return positionDto(pos);
  } catch (e) {
    if (isUniqueViolation(e)) {
      const p = await prisma.position.findUnique({ where: { idempotencyKey: key } });
      if (p) return positionDto(p);
    }
    throw e;
  }
}

// ------------------------------------------------------------------ cash-out

async function ownedPosition(db: Tx | typeof prisma, userId: string, positionId: string) {
  const p = await db.position.findUnique({ where: { id: positionId } });
  if (!p || p.userId !== userId) throw err.notFound("Position");
  return p;
}

export async function cashoutQuote(ctx: Ctx, userId: string, positionId: string): Promise<CashoutQuote> {
  const p = await ownedPosition(prisma, userId, positionId);
  const m = await getMarketOr404(prisma, p.marketId);
  return quoteCashout({ position: positionDto(p), market: marketDto(m), stakedTokens: await stakedOf(prisma, userId), now: ctx.now() });
}

export async function cashout(ctx: Ctx, userId: string, args: { positionId: string; minNet?: Micro; idempotencyKey: string }, ip?: string): Promise<Position> {
  const key = `cashout:${userId}:${args.idempotencyKey}`;
  const done = async () => {
    const e = await prisma.ledgerEntry.findUnique({ where: { idempotencyKey: key } });
    if (!e) return null;
    return positionDto(await ownedPosition(prisma, userId, e.ref));
  };
  const prior = await done();
  if (prior) return prior;
  try {
    const pos = await serializable(async (tx) => {
      const e = await tx.ledgerEntry.findUnique({ where: { idempotencyKey: key } });
      if (e) return ownedPosition(tx, userId, e.ref);
      const p = await ownedPosition(tx, userId, args.positionId);
      const m = await getMarketOr404(tx, p.marketId);
      const q = quoteCashout({ position: positionDto(p), market: marketDto(m), stakedTokens: await stakedOf(tx, userId), now: ctx.now() });
      if (!q.allowed) throw new CalledError("CASHOUT_NOT_ALLOWED", q.reason ?? "Cash-out not allowed", 409);
      if (args.minNet != null && q.net < args.minNet) throw new CalledError("SLIPPAGE", `Cash-out value moved to ${q.net} (min ${args.minNet})`, 409);
      const claimed = await tx.position.updateMany({ where: { id: p.id, status: "OPEN" }, data: { status: "CASHED_OUT", payout: BigInt(q.net), settledAt: new Date(ctx.now()) } });
      if (claimed.count !== 1) throw new CalledError("CASHOUT_NOT_ALLOWED", "Position is no longer open", 409);
      const net = toNum(p.stake) - toNum(p.fee);
      await postEntry(tx, { kind: "CASHOUT", ref: p.id, lines: L.cashout(userId, net, q.value, q.fee), idempotencyKey: key });
      await splitFees(tx, q.fee, `cashout:${p.id}`);
      await audit(tx, { actor: userId, action: "bet.cashout", target: p.id, meta: { value: q.value, fee: q.fee, net: q.net, price: q.price }, ip });
      return tx.position.findUniqueOrThrow({ where: { id: p.id } });
    });
    return positionDto(pos);
  } catch (e) {
    if (isUniqueViolation(e)) {
      const p = await done();
      if (p) return p;
    }
    throw e;
  }
}

export async function myBets(userId: string, status?: "OPEN" | "SETTLED"): Promise<Position[]> {
  const rows = await prisma.position.findMany({
    where: { userId, ...(status === "OPEN" ? { status: "OPEN" } : status === "SETTLED" ? { status: { not: "OPEN" } } : {}) },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return rows.map(positionDto);
}

// ------------------------------------------------------------------ parlays

async function parlayLegs(ctx: Ctx, db: Tx | typeof prisma, legs: { marketId: string; side: Side }[], staked: number) {
  const out = [];
  for (const l of legs) {
    const m = await getMarketOr404(db, l.marketId);
    assertListed(ctx, m, staked);
    out.push({ market: marketDto(m), side: l.side });
  }
  return out;
}

export async function quoteParlayFor(ctx: Ctx, userId: string | null, args: { legs: { marketId: string; side: Side }[]; stake: Micro }): Promise<ParlayQuote> {
  const staked = await stakedOf(prisma, userId);
  const legs = await parlayLegs(ctx, prisma, args.legs, staked);
  return quoteParlay({ legs, stake: args.stake, stakedTokens: staked, now: ctx.now() });
}

export async function placeParlay(
  ctx: Ctx,
  userId: string,
  args: { legs: { marketId: string; side: Side }[]; stake: Micro; private?: boolean; idempotencyKey: string },
  ip?: string,
): Promise<Parlay> {
  const key = `${userId}:${args.idempotencyKey}`;
  const prior = await prisma.parlay.findUnique({ where: { idempotencyKey: key } });
  if (prior) return parlayDto(prior);
  try {
    const row = await serializable(async (tx) => {
      const again = await tx.parlay.findUnique({ where: { idempotencyKey: key } });
      if (again) return again;
      const staked = await stakedOf(tx, userId);
      const legs = await parlayLegs(ctx, tx, args.legs, staked);
      const q = quoteParlay({ legs, stake: args.stake, stakedTokens: staked, now: ctx.now() });
      const bal = await getBalances(tx, userId);
      if (bal.available < q.stake) throw new CalledError("INSUFFICIENT_FUNDS", "Insufficient balance", 400);
      const p = await tx.parlay.create({
        data: {
          userId,
          legs: q.legs.map((l) => ({ ...l, result: null })),
          stake: BigInt(q.stake),
          fee: BigInt(q.fee),
          potentialPayout: BigInt(q.potentialPayout),
          private: !!args.private,
          idempotencyKey: key,
        },
      });
      await postEntry(tx, { kind: "PARLAY", ref: p.id, lines: L.bet(userId, q.stake, q.fee), idempotencyKey: `parlay:${p.id}` });
      await splitFees(tx, q.fee, `parlay:${p.id}`);
      await audit(tx, { actor: userId, action: "parlay.place", target: p.id, meta: { legs: q.legs, stake: q.stake, fee: q.fee, potentialPayout: q.potentialPayout }, ip });
      return p;
    });
    return parlayDto(row);
  } catch (e) {
    if (isUniqueViolation(e)) {
      const p = await prisma.parlay.findUnique({ where: { idempotencyKey: key } });
      if (p) return parlayDto(p);
    }
    throw e;
  }
}

export async function myParlays(userId: string): Promise<Parlay[]> {
  const rows = await prisma.parlay.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 200 });
  return rows.map(parlayDto);
}
