import { FEES, FEE_SPLIT_BPS, LIMITS, MICRO, STAKING_TIERS } from "./config";
import { CalledError } from "./client";
import type { CashoutQuote, ParlayQuote } from "./client";
import type { FeeSplit, Market, Micro, Position, Quote, Side } from "./types";

export const QUOTE_TTL_MS = 10_000;

export type StakingTier = (typeof STAKING_TIERS)[number];
export type FeeKind = "BET" | "CASHOUT" | "PARLAY";

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** Mid probability of the chosen side. */
export function sidePrice(market: Market, side: Side): number {
  return side === "YES" ? market.yesPrice : 1 - market.yesPrice;
}

/** Highest staking tier whose minStake <= stakedTokens. */
export function tierFor(stakedTokens: number): StakingTier {
  let t: StakingTier = STAKING_TIERS[0];
  for (const tier of STAKING_TIERS) if (stakedTokens >= tier.minStake) t = tier;
  return t;
}

/** Effective fee bps after staking discount (may be fractional, fee amounts are floored). */
export function feeBpsFor(kind: FeeKind, stakedTokens = 0): number {
  const base = kind === "BET" ? FEES.BET_FEE_BPS : kind === "CASHOUT" ? FEES.CASHOUT_FEE_BPS : FEES.PARLAY_FEE_BPS;
  return base * (1 - tierFor(stakedTokens).feeDiscountBps / 10_000);
}

export function feeFor(kind: FeeKind, amount: Micro, stakedTokens = 0): Micro {
  return Math.floor((amount * feeBpsFor(kind, stakedTokens)) / 10_000);
}

/** Ask (buy) price for a side incl. half spread. */
export function askPrice(market: Market, side: Side): number {
  return round6(clamp(sidePrice(market, side) + FEES.HALF_SPREAD_BPS / 10_000, LIMITS.MIN_PRICE, LIMITS.MAX_PRICE));
}
/** Bid (sell-back) price for a side incl. half spread. */
export function bidPrice(market: Market, side: Side): number {
  return round6(clamp(sidePrice(market, side) - FEES.HALF_SPREAD_BPS / 10_000, LIMITS.MIN_PRICE, LIMITS.MAX_PRICE));
}

function closesAtMs(market: Market): number {
  return Date.parse(market.closesAt);
}

export function assertMarketTradable(market: Market, now = Date.now()): void {
  if (market.status !== "OPEN") throw new CalledError("MARKET_NOT_OPEN", `Market is ${market.status}`);
  if (closesAtMs(market) <= now) throw new CalledError("MARKET_CLOSED", "Market has closed");
}

function assertStake(stake: Micro): void {
  if (!Number.isInteger(stake)) throw new CalledError("BAD_STAKE", "Stake must be an integer micro-USDC amount");
  if (stake < LIMITS.MIN_STAKE) throw new CalledError("STAKE_TOO_SMALL", `Minimum stake is ${LIMITS.MIN_STAKE / MICRO} USDC`);
  if (stake > LIMITS.MAX_STAKE) throw new CalledError("STAKE_TOO_LARGE", `Maximum stake is ${LIMITS.MAX_STAKE / MICRO} USDC`);
}

export function quoteBet(args: { market: Market; side: Side; stake: Micro; stakedTokens?: number; now?: number }): Quote {
  const { market, side, stake, stakedTokens = 0, now = Date.now() } = args;
  assertStake(stake);
  assertMarketTradable(market, now);
  const price = askPrice(market, side);
  const fee = feeFor("BET", stake, stakedTokens);
  const shares = (stake - fee) / MICRO / price;
  const payout = Math.floor(shares * MICRO);
  return { marketId: market.id, side, stake, fee, price, shares, payout, multiple: payout / stake, expiresAt: now + QUOTE_TTL_MS };
}

export function quoteCashout(args: { position: Position; market: Market; stakedTokens?: number; now?: number }): CashoutQuote {
  const { position, market, stakedTokens = 0, now = Date.now() } = args;
  const price = bidPrice(market, position.side);
  const value = Math.floor(position.shares * price * MICRO);
  const fee = feeFor("CASHOUT", value, stakedTokens);
  const net = value - fee;
  let reason: string | undefined;
  if (position.status !== "OPEN") reason = `Position is ${position.status}`;
  else if (market.status !== "OPEN") reason = `Market is ${market.status}`;
  else if (now > closesAtMs(market) - LIMITS.CASHOUT_CUTOFF_MS) reason = "Cash-out closes 30 minutes before market close";
  return { positionId: position.id, allowed: !reason, ...(reason ? { reason } : {}), value, fee, net, price };
}

export function quoteParlay(args: { legs: { market: Market; side: Side }[]; stake: Micro; stakedTokens?: number; now?: number }): ParlayQuote {
  const { legs, stake, stakedTokens = 0, now = Date.now() } = args;
  if (legs.length < LIMITS.PARLAY_MIN_LEGS || legs.length > LIMITS.PARLAY_MAX_LEGS)
    throw new CalledError("BAD_LEGS", `Parlays need ${LIMITS.PARLAY_MIN_LEGS}-${LIMITS.PARLAY_MAX_LEGS} legs`);
  const ids = new Set(legs.map((l) => l.market.id));
  if (ids.size !== legs.length) throw new CalledError("DUPLICATE_LEG", "Each parlay leg must be a different market");
  assertStake(stake);
  const out = legs.map((l) => {
    assertMarketTradable(l.market, now);
    return { marketId: l.market.id, side: l.side, price: askPrice(l.market, l.side) };
  });
  const fee = feeFor("PARLAY", stake, stakedTokens);
  const multiple = out.reduce((m, l) => m / l.price, 1);
  const raw = Math.floor((stake - fee) * multiple);
  const capped = raw > LIMITS.PARLAY_MAX_PAYOUT;
  return { legs: out, stake, fee, multiple, potentialPayout: capped ? LIMITS.PARLAY_MAX_PAYOUT : raw, capped };
}

/** Split a fee per FEE_SPLIT_BPS; rounding remainder goes to ops so parts sum exactly to fee. */
export function splitFee(fee: Micro): FeeSplit {
  const burn = Math.floor((fee * FEE_SPLIT_BPS.BURN) / 10_000);
  const jackpotAndHolders = Math.floor((fee * FEE_SPLIT_BPS.JACKPOT_AND_HOLDERS) / 10_000);
  return { burn, jackpotAndHolders, ops: fee - burn - jackpotAndHolders };
}
