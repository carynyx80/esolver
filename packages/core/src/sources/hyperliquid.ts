/**
 * Hyperliquid HIP-4 outcome markets — read-only adapter (browser-safe, global fetch).
 * Encoding: enc = 10*outcome + side (0 = Yes, 1 = No); trading coin "#<enc>".
 * Signing / order placement lives in the api (HyperliquidTrader).
 */
import type { Category, Market, MarketSource, OrderBook, Side } from "../types";

export const HL_MAINNET = "https://api.hyperliquid.xyz";
export const HL_TESTNET = "https://api.hyperliquid-testnet.xyz";

export interface HlOutcome { outcome: number; name: string; description: string; sideSpecs?: { name: string }[]; quoteToken?: string }
export interface HlQuestion { question: number; name: string; description: string; fallbackOutcome?: number; namedOutcomes?: number[]; settledNamedOutcomes?: number[] }
export interface HlOutcomeMeta { outcomes: HlOutcome[]; questions?: HlQuestion[] }

export const hlCoin = (outcome: number, side: 0 | 1 = 0) => `#${outcome * 10 + side}`;
export const hlAssetId = (outcome: number, side: 0 | 1 = 0) => 100_000_000 + outcome * 10 + side;

/** "a:b|c:d" → {a:"b", c:"d"} (values may contain ':'; only the first ':' splits) */
export function parseDescription(desc: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (desc ?? "").split("|")) {
    const i = part.indexOf(":");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

/** "YYYYMMDD-HHMM" (UTC) → epoch ms, or null */
export function parseHlTime(s: string | undefined): number | null {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec((s ?? "").trim());
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fmtUtc(ms: number, now?: number): string {
  const d = new Date(ms);
  const sameYear = now === undefined || new Date(now).getUTCFullYear() === d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${sameYear ? "" : `, ${d.getUTCFullYear()}`}, ${hh}:${mm} UTC`;
}

export function fmtUsd(v: string | number): string {
  const n = typeof v === "number" ? v : parseFloat(v);
  if (!isFinite(n)) return `$${v}`;
  const decimals = n >= 1000 ? (Number.isInteger(n) ? 0 : 2) : n >= 1 ? 2 : 4;
  return "$" + n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

const CRYPTO = new Set(["BTC", "ETH", "HYPE", "SOL", "XRP", "DOGE", "BNB", "AVAX", "SUI", "LINK", "TON", "ADA", "PURR", "KNTQ", "WIF", "PEPE", "TRX", "LTC", "ENA", "TAO"]);

/** Strip HIP-3 dex prefix ("xyz:XYZ100" → "XYZ100") */
const ticker = (s: string | undefined) => (s ?? "").split(":").pop()!.split("/")[0]!.trim();

function priceCategory(rawUnderlying: string): Category {
  const t = ticker(rawUnderlying).toUpperCase();
  if (CRYPTO.has(t)) return "Crypto";
  if (rawUnderlying.includes(":")) return "Macro"; // HIP-3 builder dexes (equities, indices, commodities)
  return "Crypto";
}

export function categorize(text: string): Category {
  const s = text.toLowerCase();
  if (/(election|president|senate|congress|parliament|prime minister|governor|vote|policy|tariff|supreme court)/.test(s)) return "Politics";
  if (/(cpi|inflation|fed\b|fomc|federal|rate|gdp|payroll|unemployment|treasury|yield|recession)/.test(s)) return "Macro";
  if (/(btc|eth|bitcoin|ethereum|crypto|hype|sol\b|token)/.test(s)) return "Crypto";
  if (/(sport|league|cup|match|nba|nfl|nhl|mlb|uefa|fifa|tennis|golf|f1|ufc|esports|cs2)/.test(s)) return "Sports";
  return "Culture";
}

const EMOJI: Record<Category, string> = { Crypto: "🪙", Sports: "🏟️", Politics: "🏛️", Macro: "📈", Culture: "🎬" };

function shortInstitution(name: string | undefined): string {
  if (!name) return "the central bank";
  if (/federal open market committee|federal reserve/i.test(name)) return "the Fed";
  if (/european central bank/i.test(name)) return "the ECB";
  if (/bank of england/i.test(name)) return "the BoE";
  if (/bank of japan/i.test(name)) return "the BoJ";
  return name;
}

interface Draft { outcome: number; question: string; category: Category; closesAt: number | null }

function standaloneDraft(o: HlOutcome, now: number): Draft | null {
  const d = parseDescription(o.description);
  const name = o.name.replace(/^template:/, "");
  // Recurring daily price binary (class:priceBinary)
  if (d.class === "priceBinary" || name === "priceBinary") {
    const t = parseHlTime(d.expiry);
    return { outcome: o.outcome, question: `${ticker(d.underlying)} above ${fmtUsd(d.targetPrice)} by ${t ? fmtUtc(t, now) : d.expiry}?`, category: priceCategory(d.underlying ?? ""), closesAt: t };
  }
  if (name === "binaryPrice" || name === "binaryPriceExternal") {
    const und = d.perp ?? d.shortName ?? d.instrument ?? d.underlying ?? "";
    const t = parseHlTime(d.time ?? d.expiry);
    return { outcome: o.outcome, question: `${ticker(d.shortName ?? und)} above ${fmtUsd(d.threshold ?? d.targetPrice)} at ${t ? fmtUtc(t, now) : d.time}?`, category: priceCategory(und), closesAt: t };
  }
  if (name === "priceTouch") {
    const und = d.perp ?? d.shortName ?? d.instrument ?? "";
    const t = parseHlTime(d.time ?? d.expiry);
    return { outcome: o.outcome, question: `Will ${ticker(und)} hit ${fmtUsd(d.target ?? d.threshold)} by ${t ? fmtUtc(t, now) : d.time}?`, category: priceCategory(und), closesAt: t };
  }
  if (name === "scalarPrice") return null; // scalar payoff (Long/Short ranges) — not a binary we can quote
  if (name === "sportsContestWinner") {
    const t = parseHlTime(d.scheduledStart) ?? parseHlTime(d.resolutionDeadline);
    const a = d.participantA ?? d.shortNameA ?? "Team A";
    const b = d.participantB ?? d.shortNameB ?? "Team B";
    return { outcome: o.outcome, question: `Will ${a} beat ${b} — ${d.competition ?? d.sport ?? "match"}?`, category: "Sports", closesAt: t };
  }
  if (/fallback|^other$/i.test(o.name) || o.description === "other") return null;
  // generic best-effort
  const t = parseHlTime(d.time) ?? parseHlTime(d.expiry) ?? parseHlTime(d.scheduledStart) ?? parseHlTime(d.resolutionDeadline);
  const text = d.question ?? d.title ?? (o.description && !o.description.includes(":") ? o.description : name);
  if (!text) return null;
  return { outcome: o.outcome, question: /\?$/.test(text) ? text : `${text}?`, category: categorize(`${o.name} ${o.description}`), closesAt: t };
}

function questionDrafts(q: HlQuestion, byId: Map<number, HlOutcome>, now: number): Draft[] {
  const d = parseDescription(q.description);
  const name = q.name.replace(/^template:/, "");
  const settled = new Set(q.settledNamedOutcomes ?? []);
  const out: Draft[] = [];
  for (const id of q.namedOutcomes ?? []) {
    if (settled.has(id)) continue;
    const o = byId.get(id);
    if (!o) continue;
    const od = parseDescription(o.description);
    const oname = o.name.replace(/^template:/, "");
    let question: string | null = null;
    let category: Category = "Culture";
    let closesAt: number | null = null;
    if (name.startsWith("sports")) {
      category = "Sports";
      const comp = (d.competition ?? d.sport ?? "").trim();
      const isContest = name.includes("Contest");
      closesAt = isContest ? parseHlTime(d.scheduledStart) ?? parseHlTime(d.resolutionDeadline) : parseHlTime(d.resolutionDeadline);
      if (/draw/i.test(oname)) question = `Will ${d.participantA ?? "?"} vs ${d.participantB ?? "?"} end in a draw — ${comp}?`;
      else if (od.participant) {
        const opp = isContest ? (od.participant === d.participantA ? d.participantB : od.participant === d.participantB ? d.participantA : undefined) : undefined;
        question = opp ? `Will ${od.participant} beat ${opp} — ${comp}?` : `Will ${od.participant} win — ${comp}${d.season ? ` ${d.season}` : ""}?`;
      }
    } else if (name === "policyRateDecision") {
      category = "Macro";
      closesAt = parseHlTime(d.scheduledDecision) ?? parseHlTime(d.decisionDeadline);
      const who = shortInstitution(d.institution);
      const when = d.decisionLabel ? ` in ${d.decisionLabel}` : "";
      if (/decrease|cut/i.test(oname)) question = `Will ${who} cut rates${when}?`;
      else if (/increase|hike/i.test(oname)) question = `Will ${who} hike rates${when}?`;
      else if (/nochange|hold/i.test(oname)) question = `Will ${who} hold rates${when}?`;
    } else if (d.class === "priceBucket") {
      category = priceCategory(d.underlying ?? "");
      closesAt = parseHlTime(d.expiry);
      const th = (d.priceThresholds ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const idx = parseInt(od.index ?? "", 10);
      const und = ticker(d.underlying);
      const when = closesAt ? fmtUtc(closesAt, now) : d.expiry;
      if (Number.isInteger(idx) && th.length) {
        if (idx === 0) question = `${und} below ${fmtUsd(th[0]!)} at ${when}?`;
        else if (idx >= th.length) question = `${und} above ${fmtUsd(th[th.length - 1]!)} at ${when}?`;
        else question = `${und} between ${fmtUsd(th[idx - 1]!)} and ${fmtUsd(th[idx]!)} at ${when}?`;
      }
    } else {
      category = categorize(`${q.name} ${q.description}`);
      closesAt = parseHlTime(d.scheduledStart) ?? parseHlTime(d.resolutionDeadline) ?? parseHlTime(d.expiry) ?? parseHlTime(d.time);
      const label = od.participant ?? od.name ?? (o.description && !o.description.includes(":") ? o.description : oname);
      const topic = d.competition ?? d.title ?? d.question ?? name;
      question = `Will ${label} — ${topic}?`;
    }
    if (question) out.push({ outcome: id, question, category, closesAt });
  }
  return out;
}

/** Pure parser: outcomeMeta + allMids → open Market[] (expired / unparseable skipped). */
export function parseOutcomeMeta(meta: HlOutcomeMeta, mids: Record<string, string | number>, now = Date.now()): Market[] {
  const byId = new Map(meta.outcomes.map((o) => [o.outcome, o]));
  const inQuestion = new Set<number>();
  const drafts: Draft[] = [];
  for (const q of meta.questions ?? []) {
    if (q.fallbackOutcome != null) inQuestion.add(q.fallbackOutcome);
    for (const id of q.namedOutcomes ?? []) inQuestion.add(id);
    drafts.push(...questionDrafts(q, byId, now));
  }
  for (const o of meta.outcomes) {
    if (inQuestion.has(o.outcome)) continue;
    const dr = standaloneDraft(o, now);
    if (dr) drafts.push(dr);
  }
  const markets: Market[] = [];
  for (const dr of drafts) {
    if (dr.closesAt == null || dr.closesAt <= now) continue;
    const midRaw = mids[hlCoin(dr.outcome, 0)];
    let yes = midRaw != null ? Number(midRaw) : NaN;
    if (!isFinite(yes)) {
      const noRaw = mids[hlCoin(dr.outcome, 1)];
      yes = noRaw != null ? 1 - Number(noRaw) : 0.5;
    }
    if (!isFinite(yes) || yes <= 0 || yes >= 1) yes = Math.min(0.99, Math.max(0.01, isFinite(yes) ? yes : 0.5));
    markets.push({
      id: `hl:${dr.outcome}`,
      source: "hyperliquid",
      sourceId: String(dr.outcome),
      question: dr.question,
      category: dr.category,
      closesAt: new Date(dr.closesAt).toISOString(),
      status: "OPEN",
      yesPrice: yes,
      volume: 0,
      resolution: null,
      imageEmoji: EMOJI[dr.category],
    });
  }
  markets.sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt));
  return markets;
}

type FetchLike = (input: string, init?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export class HyperliquidSource implements MarketSource {
  name = "hyperliquid" as const;
  readonly baseUrl: string;
  private fetchImpl: FetchLike;
  private maxMarkets: number;

  constructor(opts: { baseUrl?: string; fetchImpl?: FetchLike; maxMarkets?: number } = {}) {
    this.baseUrl = (opts.baseUrl ?? HL_MAINNET).replace(/\/$/, "");
    this.fetchImpl = opts.fetchImpl ?? ((i, init) => (globalThis.fetch as any)(i, init));
    this.maxMarkets = opts.maxMarkets ?? 200;
  }

  async info<T = any>(body: Record<string, unknown>): Promise<T> {
    const res = await this.fetchImpl(`${this.baseUrl}/info`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`Hyperliquid info ${String(body.type)} failed: HTTP ${res.status}`);
    return res.json();
  }

  async listMarkets(): Promise<Market[]> {
    const [meta, mids] = await Promise.all([this.info<HlOutcomeMeta>({ type: "outcomeMeta" }), this.info<Record<string, string>>({ type: "allMids" })]);
    return parseOutcomeMeta(meta, mids, Date.now()).slice(0, this.maxMarkets);
  }

  async getMids(sourceIds: string[]): Promise<Record<string, number>> {
    const mids = await this.info<Record<string, string>>({ type: "allMids" });
    const out: Record<string, number> = {};
    for (const id of sourceIds) {
      const v = mids[hlCoin(Number(id), 0)];
      if (v != null && isFinite(Number(v))) out[id] = Number(v);
    }
    return out;
  }

  async getOrderBook(sourceId: string): Promise<OrderBook> {
    const r = await this.info<{ levels: { px: string; sz: string }[][] } | null>({ type: "l2Book", coin: hlCoin(Number(sourceId), 0) });
    const lv = r?.levels ?? [[], []];
    const bids = (lv[0] ?? []).map((l) => ({ price: Number(l.px), size: Number(l.sz) }));
    const asks = (lv[1] ?? []).map((l) => ({ price: Number(l.px), size: Number(l.sz) }));
    const mid = bids.length && asks.length ? (bids[0]!.price + asks[0]!.price) / 2 : bids[0]?.price ?? asks[0]?.price ?? 0.5;
    return { bids, asks, mid };
  }

  async getResolution(sourceId: string): Promise<Side | "VOID" | null> {
    const r = await this.info<{ settleFraction?: string | number } | null>({ type: "settledOutcome", outcome: Number(sourceId) });
    if (!r || r.settleFraction == null) return null;
    const f = Number(r.settleFraction);
    if (f === 1) return "YES";
    if (f === 0) return "NO";
    return "VOID";
  }

  async placeHedge(): Promise<{ filledSize: number; avgPrice: number; txRef: string }> {
    throw new Error("read-only: use api HyperliquidTrader");
  }
}
