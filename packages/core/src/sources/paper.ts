/**
 * PaperSource — deterministic simulated markets for paper mode / demos / tests.
 *
 * Every sample market is a ROLLING series: instance k of `slug` runs for `durationMs` and closes at
 *   EPOCH + phase(slug) + (k+1) * durationMs,
 * so at any moment there's an open instance of each, closing anywhere from minutes to 30 days out, and
 * closes/resolutions keep happening forever. Everything (prices, outcomes) is a pure function of
 * (seed, instance id, time) — identical across reloads, browsers and servers.
 * Prices random-walk and drift toward the (seeded) outcome as close approaches.
 */
import type { Category, Market, MarketSource, OrderBook, Side } from "../types";
import { fmtUtc } from "./hyperliquid";

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const EPOCH = Date.UTC(2026, 0, 1);

export interface SampleMarketDef {
  slug: string;
  /** `{date}` is replaced by the instance's close time */
  question: string;
  category: Category;
  emoji: string;
  /** base YES probability (also the chance the instance resolves YES) */
  baseYes: number;
  durationMs: number;
}

export const SAMPLE_MARKETS: SampleMarketDef[] = [
  // Crypto
  { slug: "btc-15m-up", question: "BTC higher at {date} than 15 minutes earlier?", category: "Crypto", emoji: "₿", baseYes: 0.5, durationMs: 15 * MIN },
  { slug: "eth-1h-3k", question: "ETH above $3,000 at {date}?", category: "Crypto", emoji: "Ξ", baseYes: 0.46, durationMs: HOUR },
  { slug: "hype-4h-50", question: "HYPE above $50 at {date}?", category: "Crypto", emoji: "🟢", baseYes: 0.58, durationMs: 4 * HOUR },
  { slug: "btc-daily-100k", question: "BTC above $100,000 at {date}?", category: "Crypto", emoji: "₿", baseYes: 0.41, durationMs: DAY },
  { slug: "sol-weekly-250", question: "Will SOL trade above $250 by {date}?", category: "Crypto", emoji: "◎", baseYes: 0.27, durationMs: 7 * DAY },
  { slug: "eth-etf-flows", question: "Net positive ETH ETF inflows this week (ends {date})?", category: "Crypto", emoji: "Ξ", baseYes: 0.62, durationMs: 7 * DAY },
  // Sports
  { slug: "nba-lakers-celtics", question: "Will the Lakers beat the Celtics ({date})?", category: "Sports", emoji: "🏀", baseYes: 0.44, durationMs: 2 * DAY },
  { slug: "epl-arsenal-city", question: "Will Arsenal beat Man City ({date})?", category: "Sports", emoji: "⚽", baseYes: 0.38, durationMs: 3 * DAY },
  { slug: "nfl-chiefs-bills", question: "Will the Chiefs beat the Bills ({date})?", category: "Sports", emoji: "🏈", baseYes: 0.53, durationMs: 4 * DAY },
  { slug: "ucl-real-hat-trick", question: "Will Mbappé score a hat-trick in the next Real Madrid match ({date})?", category: "Sports", emoji: "⚽", baseYes: 0.09, durationMs: 5 * DAY },
  { slug: "f1-verstappen-pole", question: "Will Verstappen take pole at the next Grand Prix ({date})?", category: "Sports", emoji: "🏎️", baseYes: 0.35, durationMs: 14 * DAY },
  { slug: "ufc-main-event-ko", question: "Will the next UFC main event end by KO/TKO ({date})?", category: "Sports", emoji: "🥊", baseYes: 0.48, durationMs: 10 * DAY },
  // Politics
  { slug: "us-shutdown", question: "Will the US government shut down by {date}?", category: "Politics", emoji: "🏛️", baseYes: 0.18, durationMs: 21 * DAY },
  { slug: "uk-snap-election", question: "Will the UK call a snap election by {date}?", category: "Politics", emoji: "🇬🇧", baseYes: 0.07, durationMs: 30 * DAY },
  { slug: "trump-tariff-eu", question: "Will new US tariffs on the EU be announced by {date}?", category: "Politics", emoji: "📜", baseYes: 0.33, durationMs: 14 * DAY },
  { slug: "senate-crypto-bill", question: "Will the Senate pass a crypto market-structure bill by {date}?", category: "Politics", emoji: "⚖️", baseYes: 0.22, durationMs: 30 * DAY },
  // Macro
  { slug: "fed-cut", question: "Will the Fed cut rates at the meeting on {date}?", category: "Macro", emoji: "🏦", baseYes: 0.64, durationMs: 9 * DAY },
  { slug: "cpi-above-3", question: "Will US CPI YoY print above 3.0% ({date})?", category: "Macro", emoji: "📈", baseYes: 0.42, durationMs: 6 * DAY },
  { slug: "spx-ath-week", question: "Will the S&P 500 close at an all-time high by {date}?", category: "Macro", emoji: "📊", baseYes: 0.55, durationMs: 7 * DAY },
  { slug: "gold-3k", question: "Gold above $3,000/oz at {date}?", category: "Macro", emoji: "🥇", baseYes: 0.71, durationMs: 2 * DAY },
  // Culture
  { slug: "gta6-trailer", question: "Will Rockstar drop a new GTA VI trailer by {date}?", category: "Culture", emoji: "🎮", baseYes: 0.24, durationMs: 20 * DAY },
  { slug: "taylor-album", question: "Will Taylor Swift announce a new album by {date}?", category: "Culture", emoji: "🎤", baseYes: 0.15, durationMs: 30 * DAY },
  { slug: "boxoffice-number-one", question: "Will the top new release open above $100M this weekend ({date})?", category: "Culture", emoji: "🎬", baseYes: 0.31, durationMs: 3 * DAY },
  { slug: "elon-tweets-200", question: "Will Elon post 10+ times before {date}?", category: "Culture", emoji: "🐦", baseYes: 0.57, durationMs: 30 * MIN },
];

// ---------- deterministic randomness ----------
function hash32(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}
const rand = (key: string) => hash32(key) / 4294967296;
const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const smooth = (t: number) => t * t * (3 - 2 * t);

function valueNoise(key: string, t: number, bucketMs: number): number {
  const i = Math.floor(t / bucketMs);
  const f = smooth((t - i * bucketMs) / bucketMs);
  const a = rand(`${key}:${i}`) * 2 - 1, b = rand(`${key}:${i + 1}`) * 2 - 1;
  return a + (b - a) * f;
}

export interface PaperInstance { def: SampleMarketDef; k: number; sourceId: string; opensAt: number; closesAt: number }

export class PaperSource implements MarketSource {
  name = "paper" as const;
  readonly seed: string;
  readonly createdAt: number;
  private clock: () => number;
  private defs: Map<string, SampleMarketDef>;

  constructor(opts: { seed?: string | number; now?: () => number; markets?: SampleMarketDef[] } = {}) {
    this.seed = String(opts.seed ?? "called");
    this.clock = opts.now ?? (() => Date.now());
    this.createdAt = this.clock();
    this.defs = new Map((opts.markets ?? SAMPLE_MARKETS).map((d) => [d.slug, d]));
  }

  private phase(def: SampleMarketDef) { return Math.floor(rand(`${this.seed}:phase:${def.slug}`) * def.durationMs); }

  instanceAt(def: SampleMarketDef, now: number): PaperInstance {
    const start = EPOCH + this.phase(def);
    const k = Math.floor((now - start) / def.durationMs);
    return this.instance(def, k);
  }

  instance(def: SampleMarketDef, k: number): PaperInstance {
    const closesAt = EPOCH + this.phase(def) + (k + 1) * def.durationMs;
    return { def, k, sourceId: `${def.slug}-${k}`, opensAt: closesAt - def.durationMs, closesAt };
  }

  parseSourceId(sourceId: string): PaperInstance | null {
    const m = /^(.*)-(-?\d+)$/.exec(sourceId);
    const def = m ? this.defs.get(m[1]!) : undefined;
    return def ? this.instance(def, parseInt(m![2]!, 10)) : null;
  }

  /** Deterministic outcome of an instance (exposed for tests/seed scripts). */
  outcomeOf(sourceId: string): Side | "VOID" {
    const inst = this.parseSourceId(sourceId);
    if (!inst) return "VOID";
    if (rand(`${this.seed}:void:${sourceId}`) < 0.02) return "VOID";
    return rand(`${this.seed}:outcome:${sourceId}`) < inst.def.baseYes ? "YES" : "NO";
  }

  /** YES mid at time t (pure). */
  priceAt(sourceId: string, t: number): number {
    const inst = this.parseSourceId(sourceId);
    if (!inst) return 0.5;
    const key = `${this.seed}:${sourceId}`;
    const span = Math.max(inst.def.durationMs, MIN);
    let x = logit(Math.min(0.97, Math.max(0.03, inst.def.baseYes)));
    x += 0.35 * valueNoise(`${key}:slow`, t, span / 4);
    x += 0.15 * valueNoise(`${key}:fast`, t, Math.max(30_000, span / 40));
    const progress = Math.min(1, Math.max(0, (t - inst.opensAt) / span));
    const out = this.outcomeOf(sourceId);
    if (out !== "VOID") x += (out === "YES" ? 1 : -1) * 3.2 * progress ** 3;
    return Math.round(Math.min(0.99, Math.max(0.01, sigmoid(x))) * 10_000) / 10_000;
  }

  marketFor(inst: PaperInstance, now: number): Market {
    const dateFmt = inst.def.durationMs < DAY ? fmtUtc(inst.closesAt, now) : fmtUtc(inst.closesAt, now).replace(/, \d\d:\d\d UTC$/, "");
    return {
      id: `paper:${inst.sourceId}`,
      source: "paper",
      sourceId: inst.sourceId,
      question: inst.def.question.replace("{date}", dateFmt),
      category: inst.def.category,
      closesAt: new Date(inst.closesAt).toISOString(),
      status: now < inst.closesAt ? "OPEN" : "CLOSED",
      yesPrice: this.priceAt(inst.sourceId, Math.min(now, inst.closesAt)),
      volume: 0,
      resolution: null,
      imageEmoji: inst.def.emoji,
    };
  }

  /** Current open instance of every sample market. */
  marketsAt(now: number): Market[] {
    return [...this.defs.values()].map((d) => this.marketFor(this.instanceAt(d, now), now)).sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt));
  }

  async listMarkets(): Promise<Market[]> { return this.marketsAt(this.clock()); }

  async getMids(sourceIds: string[]): Promise<Record<string, number>> {
    const now = this.clock();
    const out: Record<string, number> = {};
    for (const id of sourceIds) {
      const inst = this.parseSourceId(id);
      if (inst) out[id] = this.priceAt(id, Math.min(now, inst.closesAt));
    }
    return out;
  }

  async getOrderBook(sourceId: string): Promise<OrderBook> {
    const mid = (await this.getMids([sourceId]))[sourceId] ?? 0.5;
    const lv = (sign: number) => [1, 2, 3, 4, 5].map((i) => ({ price: Math.round(Math.min(0.99, Math.max(0.01, mid + sign * i * 0.005)) * 1e4) / 1e4, size: 500 * i }));
    return { bids: lv(-1), asks: lv(1), mid };
  }

  async getResolution(sourceId: string): Promise<Side | "VOID" | null> {
    const inst = this.parseSourceId(sourceId);
    if (!inst) return null;
    // resolves 30s after close
    if (this.clock() < inst.closesAt + 30_000) return null;
    return this.outcomeOf(sourceId);
  }

  async placeHedge(args: { sourceId: string; side: Side; size: number; limitPrice: number; clientOrderId: string }) {
    return { filledSize: args.size, avgPrice: args.limitPrice, txRef: `paper-hedge-${args.clientOrderId}` };
  }
}
