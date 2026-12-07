import { LIMITS, MICRO } from "./config";
import type { Micro, Position, Side } from "./types";

export interface Exposure {
  yesShares: number;
  noShares: number;
  /** yes - no (users' net long YES; the house is short this many YES shares) */
  netShares: number;
  /** sum of (stake - fee) the house holds against these positions */
  netStakes: Micro;
  /** max payout across outcomes minus net stakes */
  worstCase: Micro;
}

export interface ParlayLegExposure { yesShares?: number; noShares?: number; netStakes?: Micro }

function worst(yes: number, no: number, netStakes: Micro): Micro {
  return Math.floor(Math.max(yes, no) * MICRO) - netStakes;
}

/** Exposure of OPEN positions for a single market (+ optional parlay-leg contribution). */
export function computeExposure(positions: Position[], parlayLegExposure?: ParlayLegExposure): Exposure {
  let yes = parlayLegExposure?.yesShares ?? 0;
  let no = parlayLegExposure?.noShares ?? 0;
  let netStakes = parlayLegExposure?.netStakes ?? 0;
  for (const p of positions) {
    if (p.status !== "OPEN") continue;
    if (p.side === "YES") yes += p.shares;
    else no += p.shares;
    netStakes += p.stake - p.fee;
  }
  return { yesShares: yes, noShares: no, netShares: yes - no, netStakes, worstCase: worst(yes, no, netStakes) };
}

/** true if adding this bet keeps worst-case exposure within LIMITS.MAX_EXPOSURE_PER_MARKET */
export function checkExposure(current: Exposure, addSide: Side, addShares: number, addNet: Micro): boolean {
  const yes = current.yesShares + (addSide === "YES" ? addShares : 0);
  const no = current.noShares + (addSide === "NO" ? addShares : 0);
  const netStakes = current.netStakes ?? Math.floor(Math.max(current.yesShares, current.noShares) * MICRO) - current.worstCase;
  return worst(yes, no, netStakes + addNet) <= LIMITS.MAX_EXPOSURE_PER_MARKET;
}

/**
 * Plan a hedge for the unhedged delta. netShares = users' net YES (house short), hedgedNetShares = YES held on venue
 * (negative = NO held). Users long YES → buy YES on venue; users long NO → buy NO.
 * `mid` is the YES mid. Returns null if the delta is below HEDGE_MIN_NOTIONAL.
 */
export function planHedge(args: { netShares: number; hedgedNetShares: number; mid: number }): null | { side: Side; size: number; limitPrice: number } {
  const delta = args.netShares - args.hedgedNetShares;
  const side: Side = delta >= 0 ? "YES" : "NO";
  const size = Math.floor(Math.abs(delta));
  if (size <= 0) return null;
  const sideMid = side === "YES" ? args.mid : 1 - args.mid;
  if (size * sideMid * MICRO < LIMITS.HEDGE_MIN_NOTIONAL) return null;
  const raw = sideMid + LIMITS.HEDGE_MAX_SLIPPAGE_BPS / 10_000;
  const limitPrice = Math.round(Math.min(0.99999, Math.max(0.00001, raw)) * 1e5) / 1e5;
  return { side, size, limitPrice };
}
