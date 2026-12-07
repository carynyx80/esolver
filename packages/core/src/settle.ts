import { MICRO, STREAK } from "./config";
import { L } from "./ledger";
import type { LedgerLine, Micro, Parlay, ParlayLeg, Position, PositionStatus, Side } from "./types";

export function settlePosition(p: Position, resolution: Side | "VOID"): { status: PositionStatus; payout: Micro; lines: LedgerLine[] } {
  const net = p.stake - p.fee;
  if (resolution === "VOID") return { status: "VOID", payout: p.stake, lines: L.refund(p.userId, p.stake, p.fee) };
  if (resolution === p.side) {
    const payout = Math.floor(p.shares * MICRO);
    return { status: "WON", payout, lines: L.settleWin(p.userId, net, payout) };
  }
  return { status: "LOST", payout: 0, lines: L.settleLoss(p.userId, net) };
}

/**
 * Settle a parlay given known market results (null/undefined = unresolved).
 * Any VOID leg voids the whole parlay (refund). A losing leg is final (LOST) even if others are pending.
 * Returns null while undecided.
 */
export function settleParlay(
  p: Parlay,
  results: Record<string, Side | "VOID" | null | undefined>,
): null | { status: PositionStatus; payout: Micro; legs: ParlayLeg[]; lines: LedgerLine[] } {
  const legs: ParlayLeg[] = p.legs.map((l) => {
    const r = results[l.marketId];
    return { ...l, result: r == null ? null : r === "VOID" ? "VOID" : r === l.side ? "WON" : "LOST" };
  });
  const net = p.stake - p.fee;
  if (legs.some((l) => l.result === "VOID")) return { status: "VOID", payout: p.stake, legs, lines: L.refund(p.userId, p.stake, p.fee) };
  if (legs.some((l) => l.result === "LOST")) return { status: "LOST", payout: 0, legs, lines: L.settleLoss(p.userId, net) };
  if (legs.some((l) => l.result == null)) return null;
  return { status: "WON", payout: p.potentialPayout, legs, lines: L.settleWin(p.userId, net, p.potentialPayout) };
}

/** Streak update for a settled (non-void) call. Stakes below STREAK.MIN_STAKE don't count. */
export function nextStreak(current: number, won: boolean, stake: Micro): { streak: number; hit: boolean } {
  if (stake < STREAK.MIN_STAKE) return { streak: current, hit: false };
  if (!won) return { streak: 0, hit: false };
  const s = current + 1;
  if (s >= STREAK.LENGTH) return { streak: 0, hit: true };
  return { streak: s, hit: false };
}

export function streakPayout(jackpotPool: Micro, jackpotBoostBps = 0): Micro {
  if (jackpotPool <= 0) return 0;
  const p = Math.floor(((jackpotPool * STREAK.PAYOUT_BPS) / 10_000) * (1 + jackpotBoostBps / 10_000));
  return Math.min(p, jackpotPool);
}
