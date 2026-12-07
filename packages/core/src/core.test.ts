import { describe, expect, it } from "vitest";
import { FEES, LIMITS, MICRO, STREAK } from "./config";
import { CalledError } from "./client";
import { assertBalanced, balancesOf, L, userBalances, userLiabilities } from "./ledger";
import { feeBpsFor, quoteBet, quoteCashout, quoteParlay, sidePrice, splitFee, tierFor } from "./pricing";
import { nextStreak, settleParlay, settlePosition, streakPayout } from "./settle";
import { checkExposure, computeExposure, planHedge } from "./exposure";
import type { LedgerLine, Market, Parlay, Position } from "./types";

const NOW = Date.UTC(2026, 11, 7, 12, 0);
const mk = (id: string, yes: number, closesInMs = 86_400_000, status: Market["status"] = "OPEN"): Market => ({
  id, source: "paper", sourceId: id, question: id, category: "Crypto", closesAt: new Date(NOW + closesInMs).toISOString(), status, yesPrice: yes, volume: 0,
});
const pos = (q: ReturnType<typeof quoteBet>, userId = "u1", over: Partial<Position> = {}): Position => ({
  id: "p1", userId, marketId: q.marketId, side: q.side, stake: q.stake, fee: q.fee, shares: q.shares, price: q.price, status: "OPEN",
  private: false, payout: 0, createdAt: new Date(NOW).toISOString(), ...over,
});

describe("pricing", () => {
  it("sidePrice / tiers / fee bps", () => {
    const m = mk("m", 0.3);
    expect(sidePrice(m, "YES")).toBe(0.3);
    expect(sidePrice(m, "NO")).toBeCloseTo(0.7);
    expect(tierFor(0).name).toBe("None");
    expect(tierFor(10_000).name).toBe("Caller");
    expect(tierFor(5_000_000).name).toBe("Oracle");
    expect(feeBpsFor("BET")).toBe(150);
    expect(feeBpsFor("BET", 100_000)).toBe(112.5);
    expect(feeBpsFor("PARLAY", 1_000_000)).toBe(100);
  });

  it("quoteBet math", () => {
    const q = quoteBet({ market: mk("m", 0.4), side: "YES", stake: 100 * MICRO, now: NOW });
    expect(q.price).toBeCloseTo(0.41);
    expect(q.fee).toBe(1.5 * MICRO);
    expect(q.shares).toBeCloseTo(98.5 / 0.41);
    expect(q.payout).toBe(Math.floor((98.5 / 0.41) * MICRO));
    expect(Number.isInteger(q.payout)).toBe(true);
    expect(q.multiple).toBeCloseTo(q.payout / q.stake);
    expect(q.expiresAt).toBe(NOW + 10_000);
    // clamps
    expect(quoteBet({ market: mk("m", 0.995), side: "YES", stake: MICRO, now: NOW }).price).toBe(LIMITS.MAX_PRICE);
    expect(quoteBet({ market: mk("m", 0.995), side: "NO", stake: MICRO, now: NOW }).price).toBe(LIMITS.MIN_PRICE);
  });

  it("quoteBet rejects bad input", () => {
    expect(() => quoteBet({ market: mk("m", 0.5), side: "YES", stake: LIMITS.MIN_STAKE - 1, now: NOW })).toThrow(CalledError);
    expect(() => quoteBet({ market: mk("m", 0.5), side: "YES", stake: LIMITS.MAX_STAKE + 1, now: NOW })).toThrow(CalledError);
    expect(() => quoteBet({ market: mk("m", 0.5, 1000, "PAUSED"), side: "YES", stake: MICRO, now: NOW })).toThrow(/PAUSED/);
    expect(() => quoteBet({ market: mk("m", 0.5, 0), side: "YES", stake: MICRO, now: NOW })).toThrow(/closed/);
  });

  it("cashout quote + cutoff", () => {
    const m = mk("m", 0.5, 2 * 3_600_000);
    const q = quoteBet({ market: m, side: "YES", stake: 100 * MICRO, now: NOW });
    const p = pos(q);
    const c = quoteCashout({ position: p, market: { ...m, yesPrice: 0.6 }, now: NOW });
    expect(c.allowed).toBe(true);
    expect(c.price).toBeCloseTo(0.59);
    expect(c.value).toBe(Math.floor(p.shares * 0.59 * MICRO));
    expect(c.fee).toBe(Math.floor((c.value * FEES.CASHOUT_FEE_BPS) / 10_000));
    expect(c.net).toBe(c.value - c.fee);
    const late = quoteCashout({ position: p, market: m, now: NOW + 2 * 3_600_000 - LIMITS.CASHOUT_CUTOFF_MS + 1 });
    expect(late.allowed).toBe(false);
    expect(late.reason).toMatch(/30 minutes/);
    expect(quoteCashout({ position: { ...p, status: "WON" }, market: m, now: NOW }).allowed).toBe(false);
    expect(quoteCashout({ position: p, market: { ...m, status: "PAUSED" }, now: NOW }).allowed).toBe(false);
  });

  it("parlay math + cap + validation", () => {
    const legs = [{ market: mk("a", 0.5), side: "YES" as const }, { market: mk("b", 0.3), side: "NO" as const }];
    const q = quoteParlay({ legs, stake: 10 * MICRO, now: NOW });
    expect(q.fee).toBe(0.2 * MICRO);
    expect(q.multiple).toBeCloseTo(1 / 0.51 / 0.71);
    expect(q.potentialPayout).toBe(Math.floor(9.8 * MICRO * q.multiple));
    expect(q.capped).toBe(false);
    const long = ["a", "b", "c", "d", "e"].map((id) => ({ market: mk(id, 0.03), side: "YES" as const }));
    const big = quoteParlay({ legs: long, stake: 1_000 * MICRO, now: NOW });
    expect(big.capped).toBe(true);
    expect(big.potentialPayout).toBe(LIMITS.PARLAY_MAX_PAYOUT);
    expect(() => quoteParlay({ legs: legs.slice(0, 1), stake: MICRO, now: NOW })).toThrow(/legs/);
    expect(() => quoteParlay({ legs: [legs[0]!, legs[0]!], stake: MICRO, now: NOW })).toThrow(/different/);
  });

  it("splitFee sums exactly", () => {
    for (const f of [0, 1, 7, 333, 1_500_001, 123_456_789]) {
      const s = splitFee(f);
      expect(s.burn + s.jackpotAndHolders + s.ops).toBe(f);
    }
    expect(splitFee(1000)).toEqual({ burn: 500, jackpotAndHolders: 300, ops: 200 });
  });
});

describe("ledger full flow", () => {
  it("every entry balances and balances add up", () => {
    const all: LedgerLine[] = [];
    const post = (ls: LedgerLine[]) => { assertBalanced(ls); all.push(...ls); };
    post(L.deposit("u1", 1_000 * MICRO));
    post(L.deposit("u2", 500 * MICRO));
    // win
    const q1 = quoteBet({ market: mk("m1", 0.4), side: "YES", stake: 100 * MICRO, now: NOW });
    post(L.bet("u1", q1.stake, q1.fee)); post(L.feeSplit(q1.fee));
    const w = settlePosition(pos(q1), "YES"); expect(w.status).toBe("WON"); expect(w.payout).toBe(q1.payout); post(w.lines);
    // loss
    const q2 = quoteBet({ market: mk("m2", 0.7), side: "NO", stake: 50 * MICRO, now: NOW });
    post(L.bet("u2", q2.stake, q2.fee)); post(L.feeSplit(q2.fee));
    const lo = settlePosition(pos(q2, "u2"), "YES"); expect(lo.status).toBe("LOST"); post(lo.lines);
    // void
    const q3 = quoteBet({ market: mk("m3", 0.5), side: "YES", stake: 20 * MICRO, now: NOW });
    post(L.bet("u2", q3.stake, q3.fee)); post(L.feeSplit(q3.fee));
    const v = settlePosition(pos(q3, "u2"), "VOID"); expect(v.payout).toBe(q3.stake); post(v.lines);
    // cashout
    const m4 = mk("m4", 0.5);
    const q4 = quoteBet({ market: m4, side: "YES", stake: 80 * MICRO, now: NOW });
    post(L.bet("u1", q4.stake, q4.fee)); post(L.feeSplit(q4.fee));
    const c = quoteCashout({ position: pos(q4), market: { ...m4, yesPrice: 0.65 }, now: NOW });
    post(L.cashout("u1", q4.stake - q4.fee, c.value, c.fee)); post(L.feeSplit(c.fee));
    // parlay win & void
    const legs = [{ market: mk("a", 0.5), side: "YES" as const }, { market: mk("b", 0.5), side: "YES" as const }];
    const pq = quoteParlay({ legs, stake: 10 * MICRO, now: NOW });
    const par: Parlay = { id: "x", userId: "u1", legs: pq.legs, stake: pq.stake, fee: pq.fee, potentialPayout: pq.potentialPayout, status: "OPEN", private: false, payout: 0, createdAt: "" };
    post(L.bet("u1", par.stake, par.fee)); post(L.feeSplit(par.fee));
    const pw = settleParlay(par, { a: "YES", b: "YES" })!; expect(pw.status).toBe("WON"); post(pw.lines);
    post(L.bet("u2", par.stake, par.fee)); post(L.feeSplit(par.fee));
    const pv = settleParlay({ ...par, userId: "u2" }, { a: "YES", b: "VOID" })!; expect(pv.status).toBe("VOID"); post(pv.lines);
    // withdrawals
    post(L.withdrawRequest("u1", 100 * MICRO)); post(L.withdrawSent("u1", 100 * MICRO));
    post(L.withdrawRequest("u2", 50 * MICRO)); post(L.withdrawReject("u2", 50 * MICRO));
    // burn + jackpot + hedge
    let b = balancesOf(all);
    post(L.burn(b["pool:burn"]!));
    post(L.jackpotPayout("u2", streakPayout(b["pool:jackpot"]!)));
    post(L.hedge(5 * MICRO)); post(L.hedge(-5 * MICRO));
    b = balancesOf(all);
    expect(Object.values(b).reduce((a, x) => a + x, 0)).toBe(0);
    expect(b["house:fees"] ?? 0).toBe(0);
    expect(b["pool:burn"] ?? 0).toBe(0);
    const u1 = userBalances(b, "u1");
    expect(u1.locked).toBe(0);
    expect(u1.withdrawing).toBe(0);
    const expectedU1 = 1_000 * MICRO - q1.stake + q1.payout - q4.stake + (c.value - c.fee) - par.stake + pq.potentialPayout - 100 * MICRO;
    expect(u1.available).toBe(expectedU1);
    expect(userBalances(b, "u2").locked).toBe(0);
    expect(userLiabilities(b)).toBe(u1.available + userBalances(b, "u2").available);
    for (const l of all) expect(Number.isInteger(l.amount)).toBe(true);
  });

  it("assertBalanced throws", () => {
    expect(() => assertBalanced([{ account: "house:book", amount: 1 }])).toThrow();
    expect(() => assertBalanced([{ account: "house:book", amount: 0.5 }, { account: "pool:ops", amount: -0.5 }])).toThrow();
  });
});

describe("settle", () => {
  it("parlay: pending → null, LOST immediately even if pending, VOID wins", () => {
    const par: Parlay = { id: "x", userId: "u", legs: [{ marketId: "a", side: "YES", price: 0.5 }, { marketId: "b", side: "NO", price: 0.5 }], stake: 10 * MICRO, fee: 200_000, potentialPayout: 39 * MICRO, status: "OPEN", private: false, payout: 0, createdAt: "" };
    expect(settleParlay(par, { a: "YES", b: null })).toBeNull();
    expect(settleParlay(par, { a: "NO", b: null })!.status).toBe("LOST");
    expect(settleParlay(par, { a: "NO", b: "VOID" })!.status).toBe("VOID");
    const won = settleParlay(par, { a: "YES", b: "NO" })!;
    expect(won.status).toBe("WON"); expect(won.payout).toBe(39 * MICRO);
    expect(won.legs.map((l) => l.result)).toEqual(["WON", "WON"]);
  });

  it("streaks", () => {
    const S = STREAK.MIN_STAKE;
    expect(nextStreak(2, true, S - 1)).toEqual({ streak: 2, hit: false });
    expect(nextStreak(2, false, S - 1)).toEqual({ streak: 2, hit: false });
    expect(nextStreak(2, true, S)).toEqual({ streak: 3, hit: false });
    expect(nextStreak(3, false, S)).toEqual({ streak: 0, hit: false });
    expect(nextStreak(STREAK.LENGTH - 1, true, S)).toEqual({ streak: 0, hit: true });
    expect(streakPayout(1_000 * MICRO)).toBe(100 * MICRO);
    expect(streakPayout(1_000 * MICRO, 5000)).toBe(150 * MICRO);
    expect(streakPayout(0)).toBe(0);
  });
});

describe("exposure & hedge", () => {
  it("computes worst case and limits", () => {
    const base = { userId: "u", marketId: "m", fee: 0, price: 0.5, status: "OPEN" as const, private: false, payout: 0, createdAt: "", id: "" };
    const e = computeExposure([{ ...base, side: "YES", stake: 50 * MICRO, shares: 100 }, { ...base, side: "NO", stake: 20 * MICRO, shares: 40 }]);
    expect(e.yesShares).toBe(100); expect(e.noShares).toBe(40); expect(e.netShares).toBe(60);
    expect(e.worstCase).toBe(100 * MICRO - 70 * MICRO);
    expect(checkExposure(e, "YES", 1000, 500 * MICRO)).toBe(true);
    expect(checkExposure(e, "YES", 200_000, 1_000 * MICRO)).toBe(false);
  });
  it("plans hedges", () => {
    expect(planHedge({ netShares: 100, hedgedNetShares: 0, mid: 0.4 })).toEqual({ side: "YES", size: 100, limitPrice: 0.42 });
    expect(planHedge({ netShares: -100.7, hedgedNetShares: 0, mid: 0.4 })).toEqual({ side: "NO", size: 100, limitPrice: 0.62 });
    expect(planHedge({ netShares: 100, hedgedNetShares: 95, mid: 0.4 })).toBeNull(); // below min notional
    expect(planHedge({ netShares: 1000, hedgedNetShares: 0, mid: 0.99 })!.limitPrice).toBe(0.99999);
  });
});
