/**
 * MemoryEngine — the whole Resolved Markets backend in memory, for the browser "paper demo" (no api deployed) and tests.
 * Implements CalledClient on top of the same pure functions the api uses (pricing / ledger / settle / exposure).
 *
 * PAPER MODE ONLY:
 * - `verify()` does NOT check the signature: it just extracts the first 0x-address from the SIWE message.
 * - every non-demo (local) user is ADMIN, so the admin screens are explorable.
 * - deposits come from `paperFaucet`, withdrawals are simulated (fake `paper-…` tx hashes), burns are simulated.
 * - hedges go to `source.placeHedge` (PaperSource fills at the limit); hedge capital is moved house:book → house:hedge
 *   and returned at market settlement (venue PnL not modelled).
 * State is JSON-persisted via `storage` after every mutation. Reads auto-run `tick()` at most every few seconds
 * (disable with autoTick:false); `start()` runs tick on an interval.
 */
import { FEE_SPLIT_BPS, LIMITS, MICRO, STAKING_TIERS } from "./config";
import { CalledError } from "./client";
import type {
  AdminOverview, BurnRecord, CalledClient, CashoutQuote, DepositInfo, FeedItem, LeaderRow, Me, Notification, ParlayQuote, Stats, Withdrawal,
} from "./client";
import { checkExposure, computeExposure, planHedge } from "./exposure";
import { applyLines, assertBalanced, balancesOf, L, userBalances, userLiabilities } from "./ledger";
import { quoteBet, quoteCashout, quoteParlay, splitFee, tierFor } from "./pricing";
import { nextStreak, settleParlay, settlePosition, streakPayout } from "./settle";
import type { Category, LedgerEntry, LedgerKind, LedgerLine, Market, MarketSource, Micro, Parlay, Position, PublicUser, Quote, Side } from "./types";

export const PAPER_COMPANY_WALLET = "0x000000000000000000000000000000000Ca11ed0";
export const PAPER_TOKEN_PRICE_USDC = 0.0042;
export const PAPER_HOUSE_BANKROLL: Micro = 250_000 * MICRO;
export const PAPER_GUEST_CREDIT: Micro = 1_000 * MICRO;
export const PAPER_FAUCET_MAX: Micro = 10_000 * MICRO;
export const BURN_EVERY_N_FEES = 5;
const PRICE_CACHE_MS = 10_000;
const AUTO_TICK_MS = 3_000;
const WITHDRAW_SEND_DELAY_MS = 3_000;
const RESOLUTION_CHECK_MS = 15_000;
const STATE_VERSION = 1;

export interface EngineStorage { load(): string | null; save(s: string): void }

interface UserRec {
  id: string; address: string; displayName: string; role: "USER" | "ADMIN"; streak: number; bestStreak: number;
  stakedTokens: number; depositNonce: number; createdAt: string; demo?: boolean;
}
interface HedgeRec { id: string; marketId: string; side: Side; size: number; limitPrice: number; filledSize: number; avgPrice: number; cost: Micro; status: string; createdAt: string; txRef?: string; error?: string }
interface WithdrawalRec extends Withdrawal { userId: string; approvedAt?: number | null }
interface ParlayRec extends Parlay { settledAt?: string | null }
interface MarketRec extends Market { lastResolutionCheck?: number }

interface State {
  v: number;
  seq: number;
  sessionUserId: string | null;
  users: Record<string, UserRec>;
  markets: Record<string, MarketRec>;
  positions: Position[];
  parlays: ParlayRec[];
  entries: LedgerEntry[];
  follows: Record<string, string[]>;
  notifications: Record<string, Notification[]>;
  withdrawals: WithdrawalRec[];
  burns: BurnRecord[];
  hedges: HedgeRec[];
  hedged: Record<string, number>;
  hedgeFailures: Record<string, number>;
  idem: Record<string, unknown>;
  nonces: string[];
  killSwitch: boolean;
  feeCount: number;
  feeTotals: { total: Micro; burn: Micro; jackpot: Micro; ops: Micro; byKind: Record<string, Micro> };
  totalVolume: Micro;
  totalBurnedTokens: number;
  lastPriceRefresh: number;
  lastHedgeRun: number;
  lastTick: number;
  nextDemoBetAt: number;
  seeded: boolean;
}

// ---------- small deterministic RNG ----------
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hex = (rnd: () => number, n: number) => Array.from({ length: n }, () => Math.floor(rnd() * 16).toString(16)).join("");

const DEMO_NAMES = ["satoshi_szn", "0xMaria", "degenerate_dave", "hype_oracle", "lime_lord", "ParlayPete", "fade_me", "sharpshooter", "moonmath", "kinetiq_kat", "callmeking", "anon_whale"];

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export class MemoryEngine implements CalledClient {
  readonly source: MarketSource;
  private storage?: EngineStorage;
  private seedDemoUsers: boolean;
  private autoTick: boolean;
  private clock: () => number;
  private s!: State;
  private bal: Record<string, Micro> = {};
  private rnd: () => number;
  private ticking: Promise<void> | null = null;
  private initPromise: Promise<void> | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(opts: { source: MarketSource; storage?: EngineStorage; seedDemoUsers?: boolean; now?: () => number; autoTick?: boolean; seed?: number }) {
    this.source = opts.source;
    this.storage = opts.storage;
    this.seedDemoUsers = opts.seedDemoUsers ?? true;
    this.autoTick = opts.autoTick ?? true;
    this.clock = opts.now ?? (() => Date.now());
    this.rnd = mulberry32(opts.seed ?? 0xca11ed);
    this.load();
  }

  // =====================================================================================
  // state / persistence
  // =====================================================================================
  private fresh(): State {
    return {
      v: STATE_VERSION, seq: 0, sessionUserId: null, users: {}, markets: {}, positions: [], parlays: [], entries: [], follows: {},
      notifications: {}, withdrawals: [], burns: [], hedges: [], hedged: {}, hedgeFailures: {}, idem: {}, nonces: [], killSwitch: false,
      feeCount: 0, feeTotals: { total: 0, burn: 0, jackpot: 0, ops: 0, byKind: {} }, totalVolume: 0, totalBurnedTokens: 0,
      lastPriceRefresh: 0, lastHedgeRun: 0, lastTick: 0, nextDemoBetAt: 0, seeded: false,
    };
  }

  private load() {
    let st: State | null = null;
    try {
      const raw = this.storage?.load();
      if (raw) { const p = JSON.parse(raw) as State; if (p && p.v === STATE_VERSION) st = p; }
    } catch { st = null; }
    this.s = st ?? this.fresh();
    this.bal = balancesOf(this.s.entries.flatMap((e) => e.lines));
  }

  private persist() {
    try { this.storage?.save(JSON.stringify(this.s)); } catch { /* quota etc. — keep running in memory */ }
  }

  /** Wipe everything (keeps source/storage). */
  async reset(): Promise<void> {
    this.s = this.fresh();
    this.bal = {};
    this.initPromise = null;
    this.persist();
    await this.ensureInit();
  }

  /** Raw state snapshot (debug/tests). */
  snapshot(): { balances: Record<string, Micro>; entries: LedgerEntry[]; state: unknown } {
    return { balances: { ...this.bal }, entries: clone(this.s.entries), state: clone(this.s) };
  }

  private now() { return this.clock(); }
  private iso(t = this.now()) { return new Date(t).toISOString(); }
  private id(prefix: string) { this.s.seq++; return `${prefix}_${this.s.seq.toString(36)}${hex(this.rnd, 6)}`; }

  private post(kind: LedgerKind, ref: string, lines: LedgerLine[], memo?: string, at?: number): void {
    if (!lines.length) return;
    assertBalanced(lines);
    const e: LedgerEntry = { id: this.id("le"), kind, ref, lines, createdAt: this.iso(at), ...(memo ? { memo } : {}) };
    this.s.entries.push(e);
    applyLines(this.bal, lines);
  }

  private async ensureInit(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        if (!Object.keys(this.s.markets).length) await this.refreshMarkets(this.now(), true);
        if (!this.s.seeded) {
          this.post("DEPOSIT", "house-bankroll", [{ account: "house:book", amount: PAPER_HOUSE_BANKROLL }, { account: "external:deposits", amount: -PAPER_HOUSE_BANKROLL }], "paper house bankroll");
          if (this.seedDemoUsers) this.seedDemo();
          this.s.seeded = true;
          this.persist();
        }
      })().catch((e) => { this.initPromise = null; throw e; });
    }
    return this.initPromise;
  }

  private async ready(): Promise<void> {
    await this.ensureInit();
    if (this.autoTick && this.now() - this.s.lastTick >= AUTO_TICK_MS) await this.tick();
  }

  /** Run tick() every intervalMs (browser). */
  start(intervalMs = 5_000) {
    this.stop();
    this.timer = setInterval(() => { this.tick().catch(() => {}); }, intervalMs);
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  // =====================================================================================
  // helpers
  // =====================================================================================
  private user(): UserRec {
    const u = this.s.sessionUserId ? this.s.users[this.s.sessionUserId] : undefined;
    if (!u) throw new CalledError("UNAUTHORIZED", "Sign in first", 401);
    return u;
  }
  private admin(): UserRec {
    const u = this.user();
    if (u.role !== "ADMIN") throw new CalledError("FORBIDDEN", "Admin only", 403);
    return u;
  }
  private market(id: string): MarketRec {
    const m = this.s.markets[id];
    if (!m) throw new CalledError("NOT_FOUND", `Market ${id} not found`, 404);
    return m;
  }
  private pub(u: UserRec | undefined): PublicUser | null {
    return u ? { id: u.id, address: u.address, displayName: u.displayName, streak: u.streak, bestStreak: u.bestStreak } : null;
  }
  private meOf(u: UserRec): Me {
    return {
      ...this.pub(u)!, role: u.role, balances: userBalances(this.bal, u.id), depositNonce: u.depositNonce, stakedTokens: u.stakedTokens,
      tier: tierFor(u.stakedTokens).name, unreadNotifications: (this.s.notifications[u.id] ?? []).filter((n) => !n.read).length,
    };
  }
  private notify(userId: string, kind: Notification["kind"], payload: Record<string, unknown>) {
    const list = (this.s.notifications[userId] ??= []);
    list.unshift({ id: this.id("nt"), kind, payload, read: false, createdAt: this.iso() });
    if (list.length > 200) list.length = 200;
  }
  private idem<T>(userId: string, op: string, key: string, fn: () => T): T {
    if (!key) throw new CalledError("IDEMPOTENCY_KEY_REQUIRED", "idempotencyKey is required");
    const k = `${userId}:${op}:${key}`;
    if (k in this.s.idem) return clone(this.s.idem[k]) as T;
    const r = fn();
    this.s.idem[k] = clone(r);
    return r;
  }
  private createUser(address: string, opts: { displayName?: string; demo?: boolean } = {}): UserRec {
    const addr = address.toLowerCase();
    const existing = Object.values(this.s.users).find((u) => u.address === addr);
    if (existing) return existing;
    const nonce = Object.keys(this.s.users).length + 1;
    const u: UserRec = {
      id: this.id("u"), address: addr, displayName: opts.displayName ?? `${addr.slice(0, 6)}…${addr.slice(-4)}`,
      role: opts.demo ? "USER" : "ADMIN", streak: 0, bestStreak: 0, stakedTokens: 0, depositNonce: nonce, createdAt: this.iso(), demo: opts.demo,
    };
    this.s.users[u.id] = u;
    return u;
  }
  private recordFee(kind: string, fee: Micro, ref: string) {
    if (fee <= 0) return;
    this.post("FEE_SPLIT", ref, L.feeSplit(fee));
    const sp = splitFee(fee);
    const t = this.s.feeTotals;
    t.total += fee; t.burn += sp.burn; t.jackpot += sp.jackpotAndHolders; t.ops += sp.ops;
    t.byKind[kind] = (t.byKind[kind] ?? 0) + fee;
    this.s.feeCount++;
    if (this.s.feeCount % BURN_EVERY_N_FEES === 0) this.runBurn();
  }
  private runBurn() {
    const amount = this.bal["pool:burn"] ?? 0;
    if (amount <= 0) return;
    const tokens = amount / MICRO / PAPER_TOKEN_PRICE_USDC;
    const rec: BurnRecord = {
      id: this.id("burn"), usdcAmount: amount, tokenAmount: tokens.toFixed(6), swapTxHash: `paper-swap-${hex(this.rnd, 24)}`,
      burnTxHash: `paper-burn-${hex(this.rnd, 24)}`, paper: true, createdAt: this.iso(),
    };
    this.post("BURN", rec.id, L.burn(amount), "paper burn");
    this.s.burns.unshift(rec);
    this.s.totalBurnedTokens += tokens;
  }

  /** core bet placement (also used by demo users). */
  private doBet(u: UserRec, args: { marketId: string; side: Side; stake: Micro; private?: boolean; maxPrice?: number; copiedFromUserId?: string }): Position {
    const m = this.market(args.marketId);
    const q = quoteBet({ market: m, side: args.side, stake: args.stake, stakedTokens: u.stakedTokens, now: this.now() });
    if (args.maxPrice != null && q.price > args.maxPrice + 1e-9) throw new CalledError("PRICE_MOVED", `Price moved to ${q.price}`, 409);
    if (userBalances(this.bal, u.id).available < args.stake) throw new CalledError("INSUFFICIENT_FUNDS", "Not enough available balance");
    const exp = computeExposure(this.s.positions.filter((p) => p.marketId === m.id && p.status === "OPEN"));
    if (!checkExposure(exp, args.side, q.shares, args.stake - q.fee)) throw new CalledError("EXPOSURE_LIMIT", "Market is at its exposure limit, try a smaller stake");
    const p: Position = {
      id: this.id("pos"), userId: u.id, marketId: m.id, side: args.side, stake: q.stake, fee: q.fee, shares: q.shares, price: q.price, status: "OPEN",
      private: !!args.private, payout: 0, createdAt: this.iso(), settledAt: null, copiedFromUserId: args.copiedFromUserId ?? null,
    };
    this.post("BET", p.id, L.bet(u.id, p.stake, p.fee));
    this.recordFee("BET", p.fee, p.id);
    this.s.positions.push(p);
    m.volume += p.stake;
    this.s.totalVolume += p.stake;
    if (!p.private) {
      for (const [follower, list] of Object.entries(this.s.follows)) {
        if (follower !== u.id && list.includes(u.id))
          this.notify(follower, "COPY_BET", { fromUserId: u.id, fromName: u.displayName, positionId: p.id, marketId: m.id, question: m.question, side: p.side, stake: p.stake, price: p.price });
      }
    }
    return p;
  }

  // =====================================================================================
  // markets / tick
  // =====================================================================================
  private async refreshMarkets(now: number, force = false) {
    if (!force && now - this.s.lastPriceRefresh < PRICE_CACHE_MS) return;
    let list: Market[] = [];
    try { list = await this.source.listMarkets(); } catch { list = []; }
    const seen = new Set<string>();
    for (const m of list) {
      seen.add(m.id);
      const cur = this.s.markets[m.id];
      if (!cur) this.s.markets[m.id] = { ...m, volume: 0, curated: true };
      else if (cur.status === "OPEN" || cur.status === "PAUSED") { cur.yesPrice = m.yesPrice; cur.question = m.question; cur.closesAt = m.closesAt; }
    }
    // markets we hold positions in but the source no longer lists → poll mids directly
    const stale = Object.values(this.s.markets).filter((m) => !seen.has(m.id) && (m.status === "OPEN" || m.status === "PAUSED"));
    if (stale.length) {
      try {
        const mids = await this.source.getMids(stale.map((m) => m.sourceId));
        for (const m of stale) if (mids[m.sourceId] != null) m.yesPrice = mids[m.sourceId]!;
      } catch { /* keep last price */ }
    }
    this.s.lastPriceRefresh = now;
  }

  /** Advance the simulation: prices, closes, resolution + settlement, streaks/jackpot, withdrawals, hedging, demo activity. */
  async tick(now = this.now()): Promise<void> {
    if (this.ticking) return this.ticking;
    this.ticking = (async () => {
      await this.ensureInit();
      this.s.lastTick = now;
      await this.refreshMarkets(now);
      // close
      for (const m of Object.values(this.s.markets)) {
        if ((m.status === "OPEN" || m.status === "PAUSED") && Date.parse(m.closesAt) <= now) m.status = "CLOSED";
      }
      // resolve markets that matter (open positions or open parlay legs)
      const needed = new Set<string>();
      for (const p of this.s.positions) if (p.status === "OPEN") needed.add(p.marketId);
      for (const pl of this.s.parlays) if (pl.status === "OPEN") for (const l of pl.legs) needed.add(l.marketId);
      for (const m of Object.values(this.s.markets)) {
        if (m.status !== "CLOSED" || !needed.has(m.id)) continue;
        if (m.lastResolutionCheck && now - m.lastResolutionCheck < RESOLUTION_CHECK_MS) continue;
        m.lastResolutionCheck = now;
        let r: Side | "VOID" | null = null;
        try { r = await this.source.getResolution(m.sourceId); } catch { r = null; }
        if (r === "VOID") { m.status = "VOID"; m.resolution = null; }
        else if (r) { m.status = "RESOLVED"; m.resolution = r; m.yesPrice = r === "YES" ? 1 : 0; }
      }
      this.settleAll(now);
      this.processWithdrawals(now);
      await this.runHedger(now);
      this.demoActivity(now);
      this.prune(now);
      this.persist();
    })();
    try { await this.ticking; } finally { this.ticking = null; }
  }

  private resultOf(marketId: string): Side | "VOID" | null {
    const m = this.s.markets[marketId];
    if (!m) return null;
    if (m.status === "VOID") return "VOID";
    if (m.status === "RESOLVED" && m.resolution) return m.resolution;
    return null;
  }

  private settleAll(now: number) {
    const open = this.s.positions.filter((p) => p.status === "OPEN").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const p of open) {
      const r = this.resultOf(p.marketId);
      if (!r) continue;
      const res = settlePosition(p, r);
      this.post(res.status === "VOID" ? "REFUND" : "PAYOUT", p.id, res.lines);
      p.status = res.status; p.payout = res.payout; p.settledAt = this.iso(now);
      const u = this.s.users[p.userId];
      if (!u) continue;
      const m = this.s.markets[p.marketId]!;
      if (res.status === "WON") this.notify(u.id, "WIN", { positionId: p.id, marketId: p.marketId, question: m.question, side: p.side, stake: p.stake, payout: res.payout, multiple: res.payout / p.stake });
      if (res.status === "WON" || res.status === "LOST") this.applyStreak(u, res.status === "WON", p.stake, p.id);
    }
    for (const pl of this.s.parlays) {
      if (pl.status !== "OPEN") continue;
      const results: Record<string, Side | "VOID" | null> = {};
      for (const l of pl.legs) results[l.marketId] = this.resultOf(l.marketId);
      const res = settleParlay(pl, results);
      if (!res) { pl.legs = pl.legs.map((l) => ({ ...l, result: results[l.marketId] == null ? null : results[l.marketId] === "VOID" ? "VOID" : results[l.marketId] === l.side ? "WON" : "LOST" })); continue; }
      this.post(res.status === "VOID" ? "REFUND" : "PAYOUT", pl.id, res.lines);
      pl.status = res.status; pl.payout = res.payout; pl.legs = res.legs; pl.settledAt = this.iso(now);
      if (res.status === "WON") this.notify(pl.userId, "WIN", { parlayId: pl.id, legs: pl.legs.length, stake: pl.stake, payout: res.payout, multiple: res.payout / pl.stake });
    }
  }

  private applyStreak(u: UserRec, won: boolean, stake: Micro, ref: string) {
    const before = u.streak;
    const r = nextStreak(u.streak, won, stake);
    u.streak = r.streak;
    u.bestStreak = Math.max(u.bestStreak, r.hit ? before + 1 : r.streak);
    if (r.hit) {
      const amount = streakPayout(this.bal["pool:jackpot"] ?? 0, tierFor(u.stakedTokens).jackpotBoostBps);
      if (amount > 0) this.post("JACKPOT", ref, L.jackpotPayout(u.id, amount), "streak jackpot");
      this.notify(u.id, "STREAK", { amount, ref });
    }
  }

  private processWithdrawals(now: number) {
    for (const w of this.s.withdrawals) {
      const readyAt = w.status === "APPROVED" ? (w.approvedAt ?? now) + WITHDRAW_SEND_DELAY_MS : Date.parse(w.createdAt) + WITHDRAW_SEND_DELAY_MS;
      if ((w.status === "REQUESTED" || w.status === "APPROVED") && now >= readyAt) {
        this.post("WITHDRAW_SENT", w.id, L.withdrawSent(w.userId, w.amount));
        w.status = "SENT";
        w.txHash = `paper-${hex(this.rnd, 40)}`;
        this.notify(w.userId, "WITHDRAWAL", { withdrawalId: w.id, status: "SENT", amount: w.amount, txHash: w.txHash });
      }
    }
  }

  private async runHedger(now: number) {
    if (now - this.s.lastHedgeRun < LIMITS.HEDGE_BATCH_MS) return;
    this.s.lastHedgeRun = now;
    const byMarket = new Map<string, Position[]>();
    for (const p of this.s.positions) if (p.status === "OPEN") (byMarket.get(p.marketId) ?? byMarket.set(p.marketId, []).get(p.marketId)!).push(p);
    for (const [marketId, ps] of byMarket) {
      const m = this.s.markets[marketId];
      if (!m || m.status !== "OPEN") continue;
      const exp = computeExposure(ps);
      const hedged = this.s.hedged[marketId] ?? 0;
      const plan = planHedge({ netShares: exp.netShares, hedgedNetShares: hedged, mid: m.yesPrice });
      if (!plan) continue;
      const delta = exp.netShares - hedged;
      if (this.s.hedgeFailures[marketId] === delta) continue;
      const h: HedgeRec = { id: this.id("hdg"), marketId, side: plan.side, size: plan.size, limitPrice: plan.limitPrice, filledSize: 0, avgPrice: 0, cost: 0, status: "PENDING", createdAt: this.iso(now) };
      try {
        const r = await this.source.placeHedge({ sourceId: m.sourceId, side: plan.side, size: plan.size, limitPrice: plan.limitPrice, clientOrderId: h.id });
        h.filledSize = r.filledSize; h.avgPrice = r.avgPrice; h.txRef = r.txRef;
        h.status = r.filledSize >= plan.size ? "FILLED" : r.filledSize > 0 ? "PARTIAL" : "FAILED";
        h.cost = Math.floor(r.filledSize * r.avgPrice * MICRO);
        if (h.cost > 0) this.post("HEDGE", h.id, L.hedge(h.cost), `hedge ${plan.side} ${r.filledSize} ${m.id}`);
        this.s.hedged[marketId] = hedged + (plan.side === "YES" ? r.filledSize : -r.filledSize);
        delete this.s.hedgeFailures[marketId];
      } catch (e) {
        h.status = "SKIPPED";
        h.error = (e as Error).message;
        this.s.hedgeFailures[marketId] = delta;
      }
      this.s.hedges.unshift(h);
      if (this.s.hedges.length > 300) this.s.hedges.length = 300;
    }
    // unwind hedge capital of settled markets
    for (const [marketId, shares] of Object.entries(this.s.hedged)) {
      const m = this.s.markets[marketId];
      if (!m || (m.status !== "RESOLVED" && m.status !== "VOID")) continue;
      const cost = this.s.hedges.filter((h) => h.marketId === marketId).reduce((a, h) => a + h.cost, 0);
      if (cost > 0) this.post("HEDGE", `unwind:${marketId}`, L.hedge(-cost), "hedge capital returned at settlement");
      delete this.s.hedged[marketId];
      void shares;
    }
  }

  private openMarkets(): MarketRec[] {
    const now = this.now();
    return Object.values(this.s.markets).filter((m) => m.status === "OPEN" && Date.parse(m.closesAt) - now > 60_000);
  }

  private demoActivity(now: number) {
    if (!this.seedDemoUsers) return;
    if (now < this.s.nextDemoBetAt) return;
    this.s.nextDemoBetAt = now + 15_000 + Math.floor(this.rnd() * 30_000);
    const demos = Object.values(this.s.users).filter((u) => u.demo);
    const markets = this.openMarkets();
    if (!demos.length || !markets.length) return;
    const u = demos[Math.floor(this.rnd() * demos.length)]!;
    const m = markets[Math.floor(this.rnd() * markets.length)]!;
    const stake = (5 + Math.floor(this.rnd() * 96)) * MICRO;
    if (userBalances(this.bal, u.id).available < stake) this.post("DEPOSIT", `paper-faucet:${u.id}`, L.deposit(u.id, 5_000 * MICRO), "paper faucet");
    try { this.doBet(u, { marketId: m.id, side: this.rnd() < m.yesPrice ? "YES" : "NO", stake, private: this.rnd() < 0.15 }); } catch { /* ignore */ }
  }

  private prune(now: number) {
    const used = new Set<string>();
    for (const p of this.s.positions) used.add(p.marketId);
    for (const pl of this.s.parlays) for (const l of pl.legs) used.add(l.marketId);
    for (const [id, m] of Object.entries(this.s.markets)) {
      if (used.has(id)) continue;
      if (m.status !== "OPEN" && m.status !== "PAUSED" && Date.parse(m.closesAt) < now - 60 * 60_000) delete this.s.markets[id];
    }
  }

  private seedDemo() {
    const markets = this.openMarkets();
    if (!markets.length) return;
    const now = this.now();
    DEMO_NAMES.forEach((name, i) => {
      const u = this.createUser(`0x${hex(this.rnd, 40)}`, { displayName: name, demo: true });
      u.stakedTokens = [0, 0, 15_000, 120_000, 0, 1_200_000][i % 6]!;
      this.post("DEPOSIT", `paper-faucet:${u.id}`, L.deposit(u.id, (2_000 + Math.floor(this.rnd() * 18_000)) * MICRO), "paper faucet", now - 14 * 86_400_000);
      const skill = 0.35 + this.rnd() * 0.4;
      const hist = 4 + Math.floor(this.rnd() * 8);
      for (let k = 0; k < hist; k++) {
        const m = markets[Math.floor(this.rnd() * markets.length)]!;
        const side: Side = this.rnd() < 0.5 ? "YES" : "NO";
        const stake = (5 + Math.floor(this.rnd() * 250)) * MICRO;
        const q = quoteBet({ market: m, side, stake, stakedTokens: u.stakedTokens, now });
        const at = now - Math.floor((1 + this.rnd() * 13) * 86_400_000);
        const p: Position = {
          id: this.id("pos"), userId: u.id, marketId: m.id, side, stake, fee: q.fee, shares: q.shares, price: q.price, status: "OPEN",
          private: this.rnd() < 0.1, payout: 0, createdAt: this.iso(at), settledAt: null, copiedFromUserId: null,
        };
        this.post("BET", p.id, L.bet(u.id, stake, q.fee), undefined, at);
        this.recordFee("BET", q.fee, p.id);
        const won = this.rnd() < skill;
        const res = settlePosition(p, won ? side : side === "YES" ? "NO" : "YES");
        this.post("PAYOUT", p.id, res.lines, "historical (demo)", at + 3_600_000);
        p.status = res.status; p.payout = res.payout; p.settledAt = this.iso(at + 3_600_000);
        this.s.positions.push(p);
        this.s.totalVolume += stake;
        this.applyStreak(u, won, stake, p.id);
      }
      const open = 1 + Math.floor(this.rnd() * 3);
      for (let k = 0; k < open; k++) {
        const m = markets[Math.floor(this.rnd() * markets.length)]!;
        try { this.doBet(u, { marketId: m.id, side: this.rnd() < m.yesPrice ? "YES" : "NO", stake: (5 + Math.floor(this.rnd() * 150)) * MICRO, private: this.rnd() < 0.15 }); } catch { /* skip */ }
      }
    });
    this.s.positions.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  // =====================================================================================
  // CalledClient: auth
  // =====================================================================================
  async getNonce(): Promise<{ nonce: string }> {
    const nonce = hex(this.rnd, 16);
    this.s.nonces.push(nonce);
    if (this.s.nonces.length > 20) this.s.nonces.shift();
    this.persist();
    return { nonce };
  }

  /** PAPER MODE: no signature verification — the address is parsed from the SIWE message. */
  async verify(args: { message: string; signature: string }): Promise<Me> {
    await this.ensureInit();
    const m = /0x[a-fA-F0-9]{40}/.exec(args.message ?? "");
    if (!m) throw new CalledError("BAD_MESSAGE", "No address found in SIWE message", 401);
    const u = this.createUser(m[0]);
    if (!u.demo) u.role = "ADMIN";
    this.s.sessionUserId = u.id;
    this.persist();
    return this.meOf(u);
  }

  /** Paper-only: create (or reuse the current) local demo user and sign in. New guests get PAPER_GUEST_CREDIT. */
  async loginAsGuest(): Promise<Me> {
    await this.ensureInit();
    const cur = this.s.sessionUserId ? this.s.users[this.s.sessionUserId] : undefined;
    if (cur && !cur.demo) return this.meOf(cur);
    const u = this.createUser(`0x${hex(this.rnd, 40)}`, { displayName: `guest-${hex(this.rnd, 4)}` });
    this.post("DEPOSIT", `paper-faucet:${u.id}`, L.deposit(u.id, PAPER_GUEST_CREDIT), "paper welcome credit");
    this.s.sessionUserId = u.id;
    this.persist();
    return this.meOf(u);
  }

  async logout(): Promise<void> { this.s.sessionUserId = null; this.persist(); }

  async me(): Promise<Me | null> {
    await this.ready();
    const u = this.s.sessionUserId ? this.s.users[this.s.sessionUserId] : undefined;
    return u ? this.meOf(u) : null;
  }

  // =====================================================================================
  // markets
  // =====================================================================================
  async listMarkets(args: { category?: Category; q?: string } = {}): Promise<Market[]> {
    await this.ready();
    const q = args.q?.trim().toLowerCase();
    return clone(
      Object.values(this.s.markets)
        .filter((m) => m.status === "OPEN" || m.status === "PAUSED")
        .filter((m) => !args.category || m.category === args.category)
        .filter((m) => !q || m.question.toLowerCase().includes(q))
        .sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt))
        .map(({ lastResolutionCheck: _x, ...m }) => m),
    );
  }

  async getMarket(id: string): Promise<Market> {
    await this.ready();
    const { lastResolutionCheck: _x, ...m } = this.market(id);
    return clone(m);
  }

  // =====================================================================================
  // betting
  // =====================================================================================
  async quote(args: { marketId: string; side: Side; stake: Micro }): Promise<Quote> {
    await this.ready();
    const u = this.s.sessionUserId ? this.s.users[this.s.sessionUserId] : undefined;
    return quoteBet({ market: this.market(args.marketId), side: args.side, stake: args.stake, stakedTokens: u?.stakedTokens ?? 0, now: this.now() });
  }

  async placeBet(args: { marketId: string; side: Side; stake: Micro; private?: boolean; maxPrice?: number; copiedFromUserId?: string; idempotencyKey: string }): Promise<Position> {
    await this.ready();
    const u = this.user();
    const r = this.idem(u.id, "bet", args.idempotencyKey, () => this.doBet(u, args));
    this.persist();
    return clone(r);
  }

  async cashoutQuote(positionId: string): Promise<CashoutQuote> {
    await this.ready();
    const u = this.user();
    const p = this.s.positions.find((x) => x.id === positionId && x.userId === u.id);
    if (!p) throw new CalledError("NOT_FOUND", "Position not found", 404);
    return quoteCashout({ position: p, market: this.market(p.marketId), stakedTokens: u.stakedTokens, now: this.now() });
  }

  async cashout(args: { positionId: string; minNet?: Micro; idempotencyKey: string }): Promise<Position> {
    await this.ready();
    const u = this.user();
    const r = this.idem(u.id, "cashout", args.idempotencyKey, () => {
      const p = this.s.positions.find((x) => x.id === args.positionId && x.userId === u.id);
      if (!p) throw new CalledError("NOT_FOUND", "Position not found", 404);
      const q = quoteCashout({ position: p, market: this.market(p.marketId), stakedTokens: u.stakedTokens, now: this.now() });
      if (!q.allowed) throw new CalledError("CASHOUT_NOT_ALLOWED", q.reason ?? "Cash-out not allowed");
      if (args.minNet != null && q.net < args.minNet) throw new CalledError("PRICE_MOVED", `Cash-out value moved to ${q.net}`, 409);
      this.post("CASHOUT", p.id, L.cashout(u.id, p.stake - p.fee, q.value, q.fee));
      this.recordFee("CASHOUT", q.fee, p.id);
      p.status = "CASHED_OUT"; p.payout = q.net; p.settledAt = this.iso();
      return p;
    });
    this.persist();
    return clone(r);
  }

  async myBets(args: { status?: "OPEN" | "SETTLED" } = {}): Promise<Position[]> {
    await this.ready();
    const u = this.user();
    return clone(
      this.s.positions
        .filter((p) => p.userId === u.id && (!args.status || (args.status === "OPEN" ? p.status === "OPEN" : p.status !== "OPEN")))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    );
  }

  // =====================================================================================
  // parlays
  // =====================================================================================
  async quoteParlay(args: { legs: { marketId: string; side: Side }[]; stake: Micro }): Promise<ParlayQuote> {
    await this.ready();
    const u = this.s.sessionUserId ? this.s.users[this.s.sessionUserId] : undefined;
    return quoteParlay({ legs: args.legs.map((l) => ({ market: this.market(l.marketId), side: l.side })), stake: args.stake, stakedTokens: u?.stakedTokens ?? 0, now: this.now() });
  }

  async placeParlay(args: { legs: { marketId: string; side: Side }[]; stake: Micro; private?: boolean; idempotencyKey: string }): Promise<Parlay> {
    await this.ready();
    const u = this.user();
    const r = this.idem(u.id, "parlay", args.idempotencyKey, () => {
      const q = quoteParlay({ legs: args.legs.map((l) => ({ market: this.market(l.marketId), side: l.side })), stake: args.stake, stakedTokens: u.stakedTokens, now: this.now() });
      if (userBalances(this.bal, u.id).available < args.stake) throw new CalledError("INSUFFICIENT_FUNDS", "Not enough available balance");
      const pl: ParlayRec = {
        id: this.id("par"), userId: u.id, legs: q.legs.map((l) => ({ ...l, result: null })), stake: q.stake, fee: q.fee, potentialPayout: q.potentialPayout,
        status: "OPEN", private: !!args.private, payout: 0, createdAt: this.iso(), settledAt: null,
      };
      this.post("PARLAY", pl.id, L.bet(u.id, pl.stake, pl.fee));
      this.recordFee("PARLAY", pl.fee, pl.id);
      this.s.parlays.push(pl);
      this.s.totalVolume += pl.stake;
      return pl;
    });
    this.persist();
    return clone(r);
  }

  async myParlays(): Promise<Parlay[]> {
    await this.ready();
    const u = this.user();
    return clone(this.s.parlays.filter((p) => p.userId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  // =====================================================================================
  // social
  // =====================================================================================
  async leaderboard(args: { limit?: number } = {}): Promise<LeaderRow[]> {
    await this.ready();
    type Agg = { user: PublicUser | null; pnl: number; wins: number; bets: number; settled: number };
    const rows = new Map<string, Agg>();
    const add = (userId: string, priv: boolean, status: string, stake: Micro, payout: Micro) => {
      const key = `${userId}:${priv ? "anon" : "pub"}`;
      const r = rows.get(key) ?? { user: priv ? null : this.pub(this.s.users[userId]), pnl: 0, wins: 0, bets: 0, settled: 0 };
      r.bets++;
      if (status !== "OPEN" && status !== "VOID") { r.settled++; r.pnl += payout - stake; if (status === "WON" || (status === "CASHED_OUT" && payout > stake)) r.wins++; }
      rows.set(key, r);
    };
    for (const p of this.s.positions) add(p.userId, p.private, p.status, p.stake, p.payout);
    for (const p of this.s.parlays) add(p.userId, p.private, p.status, p.stake, p.payout);
    return [...rows.values()]
      .sort((a, b) => b.pnl - a.pnl)
      .slice(0, args.limit ?? 50)
      .map((r, i) => ({ rank: i + 1, user: r.user, pnl: r.pnl, wins: r.wins, bets: r.bets, winRate: r.settled ? r.wins / r.settled : 0 }));
  }

  async feed(args: { limit?: number } = {}): Promise<FeedItem[]> {
    await this.ready();
    return [...this.s.positions]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, args.limit ?? 30)
      .map((p) => ({
        id: p.id, user: p.private ? null : this.pub(this.s.users[p.userId]), marketId: p.marketId, question: this.s.markets[p.marketId]?.question ?? p.marketId,
        side: p.side, stake: p.private ? null : p.stake, createdAt: p.createdAt,
      }));
  }

  async follow(userId: string): Promise<void> {
    const u = this.user();
    if (userId === u.id) throw new CalledError("BAD_REQUEST", "You can't follow yourself");
    if (!this.s.users[userId]) throw new CalledError("NOT_FOUND", "User not found", 404);
    const list = (this.s.follows[u.id] ??= []);
    if (!list.includes(userId)) list.push(userId);
    this.persist();
  }

  async unfollow(userId: string): Promise<void> {
    const u = this.user();
    this.s.follows[u.id] = (this.s.follows[u.id] ?? []).filter((x) => x !== userId);
    this.persist();
  }

  async following(): Promise<PublicUser[]> {
    const u = this.user();
    return (this.s.follows[u.id] ?? []).map((id) => this.pub(this.s.users[id])).filter((x): x is PublicUser => !!x);
  }

  async notifications(): Promise<Notification[]> {
    await this.ready();
    const u = this.user();
    return clone(this.s.notifications[u.id] ?? []);
  }

  async markNotificationsRead(): Promise<void> {
    const u = this.user();
    for (const n of this.s.notifications[u.id] ?? []) n.read = true;
    this.persist();
  }

  // =====================================================================================
  // wallet
  // =====================================================================================
  async depositInfo(): Promise<DepositInfo> {
    const u = this.user();
    return { companyWallet: PAPER_COMPANY_WALLET, usdc: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65", chainId: 99901, confirmations: LIMITS.DEPOSIT_CONFIRMATIONS, memoNonce: u.depositNonce, paper: true };
  }

  async ledger(): Promise<LedgerEntry[]> {
    await this.ready();
    const u = this.user();
    const prefix = `user:${u.id}:`;
    return clone(this.s.entries.filter((e) => e.lines.some((l) => l.account.startsWith(prefix))).reverse());
  }

  async requestWithdrawal(args: { toAddress: string; amount: Micro; idempotencyKey: string }): Promise<Withdrawal> {
    await this.ready();
    const u = this.user();
    const r = this.idem(u.id, "withdraw", args.idempotencyKey, () => {
      if (this.s.killSwitch) throw new CalledError("WITHDRAWALS_PAUSED", "Withdrawals are temporarily paused", 503);
      if (!/^0x[a-fA-F0-9]{40}$/.test(args.toAddress ?? "")) throw new CalledError("BAD_ADDRESS", "Invalid address");
      if (!Number.isInteger(args.amount) || args.amount < LIMITS.WITHDRAW_MIN) throw new CalledError("BAD_AMOUNT", `Minimum withdrawal is ${LIMITS.WITHDRAW_MIN / MICRO} USDC`);
      if (userBalances(this.bal, u.id).available < args.amount) throw new CalledError("INSUFFICIENT_FUNDS", "Not enough available balance");
      const dayAgo = this.now() - 86_400_000;
      const today = this.s.withdrawals.filter((w) => w.userId === u.id && w.status !== "REJECTED" && Date.parse(w.createdAt) >= dayAgo).reduce((a, w) => a + w.amount, 0);
      if (today + args.amount > LIMITS.WITHDRAW_DAILY_MAX) throw new CalledError("DAILY_LIMIT", "Daily withdrawal limit reached");
      const w: WithdrawalRec = {
        id: this.id("wd"), userId: u.id, toAddress: args.toAddress, amount: args.amount,
        status: args.amount > LIMITS.WITHDRAW_ADMIN_APPROVAL_ABOVE ? "NEEDS_APPROVAL" : "REQUESTED", txHash: null, createdAt: this.iso(),
      };
      this.post("WITHDRAW_REQUEST", w.id, L.withdrawRequest(u.id, w.amount));
      this.s.withdrawals.push(w);
      const { userId: _u, approvedAt: _a, ...pub } = w;
      return pub as Withdrawal;
    });
    this.persist();
    return clone(r);
  }

  async withdrawals(): Promise<Withdrawal[]> {
    await this.ready();
    const u = this.user();
    return this.s.withdrawals.filter((w) => w.userId === u.id).map(({ userId: _u, approvedAt: _a, ...w }) => clone(w)).reverse();
  }

  async paperFaucet(amount: Micro): Promise<Me> {
    await this.ensureInit();
    const u = this.user();
    if (!Number.isInteger(amount) || amount <= 0 || amount > PAPER_FAUCET_MAX) throw new CalledError("BAD_AMOUNT", `Faucet amount must be 1..${PAPER_FAUCET_MAX / MICRO} USDC`);
    this.post("DEPOSIT", `paper-faucet:${u.id}`, L.deposit(u.id, amount), "paper faucet");
    this.persist();
    return this.meOf(u);
  }

  // =====================================================================================
  // token & stats
  // =====================================================================================
  private reserves(): Stats["reserves"] {
    const b = this.bal;
    const hedgeVenue = b["house:hedge"] ?? 0;
    const wallet = -(b["external:deposits"] ?? 0) - (b["external:withdrawals"] ?? 0) - (b["external:burned"] ?? 0) - hedgeVenue;
    const liab = userLiabilities(b);
    return { companyWalletUsdc: wallet, hedgeVenueUsdc: hedgeVenue, userLiabilities: liab, ratio: liab > 0 ? (wallet + hedgeVenue) / liab : null };
  }

  async stats(): Promise<Stats> {
    await this.ready();
    return {
      totalBurnedTokens: this.s.totalBurnedTokens.toFixed(6), burnPoolUsdc: this.bal["pool:burn"] ?? 0, jackpotPool: this.bal["pool:jackpot"] ?? 0,
      opsPool: this.bal["pool:ops"] ?? 0, totalVolume: this.s.totalVolume, totalFees: this.s.feeTotals.total, reserves: this.reserves(), paper: true,
    };
  }

  async burns(): Promise<BurnRecord[]> { await this.ready(); return clone(this.s.burns); }

  async stake(amount: number): Promise<Me> {
    const u = this.user();
    if (!Number.isFinite(amount) || amount <= 0) throw new CalledError("BAD_AMOUNT", "Stake amount must be positive");
    u.stakedTokens += Math.floor(amount);
    this.persist();
    return this.meOf(u);
  }

  async unstake(amount: number): Promise<Me> {
    const u = this.user();
    if (!Number.isFinite(amount) || amount <= 0) throw new CalledError("BAD_AMOUNT", "Unstake amount must be positive");
    if (amount > u.stakedTokens) throw new CalledError("BAD_AMOUNT", "Cannot unstake more than staked");
    u.stakedTokens -= Math.floor(amount);
    this.persist();
    return this.meOf(u);
  }

  // =====================================================================================
  // admin
  // =====================================================================================
  async adminOverview(): Promise<AdminOverview> {
    await this.ready();
    this.admin();
    const byMarket = new Map<string, Position[]>();
    for (const p of this.s.positions) if (p.status === "OPEN") (byMarket.get(p.marketId) ?? byMarket.set(p.marketId, []).get(p.marketId)!).push(p);
    const exposure = [...byMarket.entries()].map(([marketId, ps]) => {
      const e = computeExposure(ps);
      const m = this.s.markets[marketId];
      return { marketId, question: m?.question ?? marketId, yesShares: e.yesShares, noShares: e.noShares, netShares: e.netShares, worstCase: e.worstCase, hedgedShares: this.s.hedged[marketId] ?? 0, status: m?.status ?? "UNKNOWN" };
    }).sort((a, b) => b.worstCase - a.worstCase);
    const t = this.s.feeTotals;
    return {
      exposure,
      hedges: this.s.hedges.map((h) => ({ id: h.id, marketId: h.marketId, side: h.side, size: h.size, filledSize: h.filledSize, avgPrice: h.avgPrice, status: h.status, createdAt: h.createdAt })),
      withdrawals: [...this.s.withdrawals].reverse().map(({ userId, approvedAt: _a, ...w }) => ({ ...w, userAddress: this.s.users[userId]?.address ?? "" })),
      fees: { total: t.total, burn: t.burn, jackpot: t.jackpot, ops: t.ops, byKind: { ...t.byKind } },
      treasury: this.reserves(),
      killSwitch: this.s.killSwitch,
    };
  }

  async adminSetMarket(id: string, patch: { status?: "OPEN" | "PAUSED"; curated?: boolean }): Promise<Market> {
    this.admin();
    const m = this.market(id);
    if (patch.status) {
      if (m.status !== "OPEN" && m.status !== "PAUSED") throw new CalledError("BAD_STATE", `Market is ${m.status}`);
      m.status = patch.status;
    }
    if (patch.curated != null) m.curated = patch.curated;
    this.persist();
    const { lastResolutionCheck: _x, ...out } = m;
    return clone(out);
  }

  async adminWithdrawal(id: string, action: "approve" | "reject"): Promise<Withdrawal> {
    this.admin();
    const w = this.s.withdrawals.find((x) => x.id === id);
    if (!w) throw new CalledError("NOT_FOUND", "Withdrawal not found", 404);
    if (w.status !== "NEEDS_APPROVAL" && w.status !== "REQUESTED") throw new CalledError("BAD_STATE", `Withdrawal is ${w.status}`);
    if (action === "approve") { w.status = "APPROVED"; w.approvedAt = this.now(); }
    else {
      this.post("WITHDRAW_REJECT", w.id, L.withdrawReject(w.userId, w.amount));
      w.status = "REJECTED";
      this.notify(w.userId, "WITHDRAWAL", { withdrawalId: w.id, status: "REJECTED", amount: w.amount });
    }
    this.persist();
    const { userId: _u, approvedAt: _a, ...out } = w;
    return clone(out);
  }

  async adminKillSwitch(on: boolean): Promise<void> {
    this.admin();
    this.s.killSwitch = on;
    this.persist();
  }

  // exported for UIs that want tier info without importing config
  static tiers = STAKING_TIERS;
  static feeSplitBps = FEE_SPLIT_BPS;
}

