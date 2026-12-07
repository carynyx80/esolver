import { describe, expect, it } from "vitest";
import { MICRO, LIMITS } from "./config";
import { MemoryEngine } from "./memory-engine";
import { PaperSource } from "./sources/paper";
import { userBalances } from "./ledger";

const ADDR = "0x1234567890abcdef1234567890ABCDEF12345678";
const SIWE = `example.com wants you to sign in with your Ethereum account:\n${ADDR}\n\nSign in to CALLED\n\nURI: https://example.com\nVersion: 1\nChain ID: 99901\nNonce: abc\nIssued At: 2026-12-07T12:00:00Z`;

function memStorage() { let v: string | null = null; return { load: () => v, save: (s: string) => { v = s; } }; }

function invariants(e: MemoryEngine) {
  const { balances, entries } = e.snapshot();
  for (const en of entries) {
    expect(en.lines.reduce((a, l) => a + l.amount, 0)).toBe(0);
    for (const l of en.lines) expect(Number.isInteger(l.amount)).toBe(true);
  }
  expect(Object.values(balances).reduce((a, b) => a + b, 0)).toBe(0);
  for (const [k, v] of Object.entries(balances)) if (k.startsWith("user:")) expect(v).toBeGreaterThanOrEqual(0);
  expect(balances["house:fees"] ?? 0).toBe(0); // fees are split immediately
}

describe("MemoryEngine end-to-end (paper, fake clock)", () => {
  it("runs the full flow", async () => {
    let t = Date.UTC(2026, 11, 7, 12, 0);
    const clock = () => t;
    const storage = memStorage();
    const e = new MemoryEngine({ source: new PaperSource({ now: clock }), storage, now: clock });

    expect(await e.me()).toBeNull();
    await expect(e.placeBet({ marketId: "x", side: "YES", stake: MICRO, idempotencyKey: "k" })).rejects.toThrow(/Sign in/);
    const { nonce } = await e.getNonce();
    expect(nonce).toBeTruthy();
    const me0 = await e.verify({ message: SIWE, signature: "0xdead" });
    expect(me0.address).toBe(ADDR.toLowerCase());
    expect(me0.role).toBe("ADMIN");
    expect(me0.balances.available).toBe(0);
    const me1 = await e.paperFaucet(1_000 * MICRO);
    expect(me1.balances.available).toBe(1_000 * MICRO);

    // seeded social data
    const lb = await e.leaderboard();
    expect(lb.length).toBeGreaterThanOrEqual(10);
    expect((await e.feed()).length).toBeGreaterThan(5);
    expect((await e.burns()).length).toBeGreaterThan(0);
    invariants(e);

    const markets = await e.listMarkets();
    expect(new Set(markets.map((m) => m.category)).size).toBe(5);
    expect((await e.listMarkets({ category: "Sports" })).every((m) => m.category === "Sports")).toBe(true);
    const tradable = markets.filter((m) => Date.parse(m.closesAt) - t > 2 * 60_000);
    const soon = tradable.slice(0, 3); // soonest closes
    const long = tradable.filter((m) => Date.parse(m.closesAt) - t > 2 * 3_600_000)[0]!;

    // bet + idempotency
    const q = await e.quote({ marketId: soon[0]!.id, side: "YES", stake: 10 * MICRO });
    const p1 = await e.placeBet({ marketId: soon[0]!.id, side: "YES", stake: 10 * MICRO, maxPrice: q.price, idempotencyKey: "bet-1" });
    const p1b = await e.placeBet({ marketId: soon[0]!.id, side: "YES", stake: 10 * MICRO, idempotencyKey: "bet-1" });
    expect(p1b.id).toBe(p1.id);
    expect((await e.me())!.balances.available).toBe(990 * MICRO);
    expect((await e.me())!.balances.locked).toBe(10 * MICRO - p1.fee);
    await expect(e.placeBet({ marketId: soon[0]!.id, side: "YES", stake: 10 * MICRO, maxPrice: 0.001, idempotencyKey: "bet-x" })).rejects.toThrow(/Price moved/);
    await expect(e.placeBet({ marketId: soon[0]!.id, side: "YES", stake: 5_000 * MICRO, idempotencyKey: "bet-y" })).rejects.toThrow(/Not enough/);

    // cashout on long market
    const p2 = await e.placeBet({ marketId: long.id, side: "NO", stake: 20 * MICRO, idempotencyKey: "bet-2", private: true });
    const cq = await e.cashoutQuote(p2.id);
    expect(cq.allowed).toBe(true);
    const co = await e.cashout({ positionId: p2.id, idempotencyKey: "co-1" });
    expect(co.status).toBe("CASHED_OUT");
    expect(co.payout).toBe(cq.net);
    await expect(e.cashout({ positionId: p2.id, idempotencyKey: "co-2" })).rejects.toThrow(/CASHED_OUT/);

    // parlay on soon[1], soon[2]
    const pq = await e.quoteParlay({ legs: [{ marketId: soon[1]!.id, side: "YES" }, { marketId: soon[2]!.id, side: "NO" }], stake: 5 * MICRO });
    const par = await e.placeParlay({ legs: [{ marketId: soon[1]!.id, side: "YES" }, { marketId: soon[2]!.id, side: "NO" }], stake: 5 * MICRO, idempotencyKey: "par-1" });
    expect(par.potentialPayout).toBe(pq.potentialPayout);
    invariants(e);

    // withdrawals
    const w1 = await e.requestWithdrawal({ toAddress: ADDR, amount: 50 * MICRO, idempotencyKey: "w-1" });
    expect(w1.status).toBe("REQUESTED");
    const big = LIMITS.WITHDRAW_ADMIN_APPROVAL_ABOVE + MICRO;
    await e.paperFaucet(big);
    const w2 = await e.requestWithdrawal({ toAddress: ADDR, amount: big, idempotencyKey: "w-2" });
    expect(w2.status).toBe("NEEDS_APPROVAL");
    const before = (await e.me())!.balances;
    expect(before.withdrawing).toBe(50 * MICRO + big);
    t += 4_000;
    await e.tick(t);
    const ws = await e.withdrawals();
    expect(ws.find((w) => w.id === w1.id)!.status).toBe("SENT");
    expect(ws.find((w) => w.id === w1.id)!.txHash).toMatch(/^paper-/);
    expect((await e.adminWithdrawal(w2.id, "reject")).status).toBe("REJECTED");
    expect((await e.me())!.balances.withdrawing).toBe(0);
    await e.adminKillSwitch(true);
    await expect(e.requestWithdrawal({ toAddress: ADDR, amount: 10 * MICRO, idempotencyKey: "w-3" })).rejects.toThrow(/paused/);
    await e.adminKillSwitch(false);

    // follow all public callers to get copy notifications
    for (const r of lb) if (r.user) await e.follow(r.user.id);
    expect((await e.following()).length).toBeGreaterThan(5);

    // advance past closes → settle
    const lastClose = Math.max(...soon.map((m) => Date.parse(m.closesAt)));
    while (t < lastClose + 60_000) { t += 20_000; await e.tick(t); }
    await e.tick(t + 20_000); t += 20_000;
    const settled = (await e.myBets({ status: "SETTLED" })).find((p) => p.id === p1.id)!;
    expect(["WON", "LOST", "VOID"]).toContain(settled.status);
    const m0 = await e.getMarket(soon[0]!.id);
    expect(["RESOLVED", "VOID"]).toContain(m0.status);
    const notes = await e.notifications();
    if (settled.status === "WON") {
      expect(notes.some((n) => n.kind === "WIN" && n.payload.positionId === p1.id)).toBe(true);
      expect(settled.payout).toBe(Math.floor(p1.shares * MICRO));
    }
    const parAfter = (await e.myParlays())[0]!;
    expect(parAfter.status).not.toBe("OPEN");
    expect(notes.some((n) => n.kind === "COPY_BET")).toBe(true);
    const copy = notes.find((n) => n.kind === "COPY_BET")!;
    expect(copy.payload).toMatchObject({ marketId: expect.any(String), side: expect.stringMatching(/YES|NO/), stake: expect.any(Number) });
    await e.markNotificationsRead();
    expect((await e.me())!.unreadNotifications).toBe(0);

    const me = (await e.me())!;
    const { balances } = e.snapshot();
    expect(me.balances).toEqual(userBalances(balances, me.id));
    expect(me.balances.locked).toBe(0);
    invariants(e);

    // stats, admin
    const st = await e.stats();
    expect(st.paper).toBe(true);
    expect(st.totalFees).toBeGreaterThan(0);
    expect(Number(st.totalBurnedTokens)).toBeGreaterThan(0);
    expect(st.reserves.ratio).toBeGreaterThan(0);
    const ov = await e.adminOverview();
    expect(ov.fees.total).toBe(st.totalFees);
    expect(ov.fees.burn + ov.fees.jackpot + ov.fees.ops).toBe(ov.fees.total);
    const paused = await e.adminSetMarket(long.id, { status: "PAUSED" });
    expect(paused.status).toBe("PAUSED");
    await expect(e.quote({ marketId: long.id, side: "YES", stake: MICRO })).rejects.toThrow(/PAUSED/);
    const staked = await e.stake(100_000);
    expect(staked.tier).toBe("Sharp");

    // ledger view for user
    const lg = await e.ledger();
    expect(lg.some((x) => x.kind === "DEPOSIT")).toBe(true);
    expect(lg.some((x) => x.kind === "BET")).toBe(true);

    // persistence: a new engine over the same storage resumes the session
    const e2 = new MemoryEngine({ source: new PaperSource({ now: clock }), storage, now: clock });
    const meAgain = await e2.me();
    expect(meAgain?.id).toBe(me.id);
    expect(meAgain?.balances.available).toBe((await e.me())!.balances.available);
    invariants(e2);
  });

  it("guest login + logout", async () => {
    let t = Date.UTC(2026, 11, 7, 12, 0);
    const clock = () => t;
    const e = new MemoryEngine({ source: new PaperSource({ now: clock }), now: clock, seedDemoUsers: false });
    const g = await e.loginAsGuest();
    expect(g.balances.available).toBeGreaterThan(0);
    expect(g.role).toBe("ADMIN");
    await e.logout();
    expect(await e.me()).toBeNull();
  });
});
