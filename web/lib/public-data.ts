/**
 * Public, read-only data for the marketing site. Server-side (ISR) — never ships to the client bundle
 * except the tiny pure helpers at the bottom (balance read, formatting) used by live widgets.
 *
 * - NEXT_PUBLIC_API_URL set → `${API}/v1/markets`, `/v1/stats`, `/v1/leaderboard?limit=5`
 * - otherwise (paper demo) → live markets from Hyperliquid HIP-4 via core's HyperliquidSource,
 *   falling back to core's PaperSource, then a static sample.
 *   Stats/leaderboard are clearly-labelled paper demo values.
 */
import { HyperliquidSource, MICRO, PaperSource, type LeaderRow, type Market, type Stats } from "@called/core";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
export const COMPANY_WALLET = process.env.NEXT_PUBLIC_COMPANY_WALLET || "0x0B6a2a3AB3189B7643e3B81F4e67a9aF78FBDF58"; // = core DEFAULT_COMPANY_WALLET (inlined to keep core out of client bundles)

export interface PublicData {
  markets: Market[];
  marketsSource: "api" | "hyperliquid" | "paper" | "sample";
  /** count of open markets at the source (before curation) */
  marketsTotal: number;
  stats: Stats;
  statsPaper: boolean;
  leaderboard: LeaderRow[];
  leaderboardPaper: boolean;
  fetchedAt: string;
}

const TIMEOUT = 6000;

function withTimeout<T>(p: Promise<T>, ms = TIMEOUT): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

async function apiGet<T>(path: string): Promise<T | null> {
  if (!API_URL) return null;
  try {
    const res = await withTimeout(fetch(`${API_URL}${path}`, { next: { revalidate: 30 } }));
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ markets */

async function fromSource(src: { listMarkets(): Promise<Market[]> }): Promise<Market[] | null> {
  try {
    const m = await withTimeout(src.listMarkets());
    return Array.isArray(m) && m.length ? m : null;
  } catch {
    return null;
  }
}

/** Next's fetch with ISR caching, handed to core's adapter so HL reads are cached for 30s. */
type HlOpts = NonNullable<ConstructorParameters<typeof HyperliquidSource>[0]>;
const cachedFetch: HlOpts["fetchImpl"] = (input, init) => fetch(input, { ...init, next: { revalidate: 30 } });

const SAMPLE: Market[] = [
  ["BTC above $100,000 on Dec 31?", "Crypto", 0.41],
  ["ETH flips $5,000 this quarter?", "Crypto", 0.22],
  ["HYPE touches $80 before Jan 1?", "Crypto", 0.34],
  ["Fed cuts rates in December?", "Macro", 0.63],
  ["Arsenal win the Premier League?", "Sports", 0.29],
  ["Kansas City win the Super Bowl?", "Sports", 0.18],
  ["S&P 500 above 7,000 on Friday close?", "Macro", 0.55],
  ["Tyson Fury beat Anthony Joshua?", "Sports", 0.47],
].map(([question, category, yesPrice], i) => ({
  id: `sample:${i}`,
  source: "paper" as const,
  sourceId: String(i),
  question: question as string,
  category: category as Market["category"],
  closesAt: new Date(Date.now() + (i + 1) * 864e5).toISOString(),
  status: "OPEN" as const,
  yesPrice: yesPrice as number,
  volume: 0,
}));

/** Pick a varied, interesting set for the homepage: balanced categories, prices away from extremes. */
function curate(ms: Market[], n = 18): Market[] {
  const soon = Date.now() + 3 * 36e5;
  // skip markets about to close and untouched books (mid exactly 0.5 usually means no quotes yet)
  const open = ms.filter((m) => m.status === "OPEN" && m.yesPrice > 0.08 && m.yesPrice < 0.92 && Math.abs(m.yesPrice - 0.5) > 0.006 && Date.parse(m.closesAt) > soon);
  // soonest-closing first (feels live); stem de-dup below keeps one rung per price ladder
  const score = (m: Market) => Date.parse(m.closesAt);
  const byCat = new Map<string, Market[]>();
  for (const m of [...open].sort((a, b) => score(a) - score(b))) {
    const arr = byCat.get(m.category) ?? [];
    // avoid near-duplicate ladders of the same asset/time
    const stem = m.question.replace(/[\d$,.]+/g, "#");
    if (!arr.some((x) => x.question.replace(/[\d$,.]+/g, "#") === stem)) arr.push(m);
    byCat.set(m.category, arr);
  }
  const out: Market[] = [];
  const lists = Array.from(byCat.values());
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && out.length < n) out.push(l[i]);
  return out.length >= 4 ? out : open.slice(0, n);
}

const openCount = (ms: Market[]) => ms.filter((m) => m.status === "OPEN" && Date.parse(m.closesAt) > Date.now()).length;

export async function getMarkets(): Promise<{ markets: Market[]; source: PublicData["marketsSource"]; total: number }> {
  if (API_URL) {
    const m = await apiGet<Market[] | { markets: Market[] }>("/v1/markets");
    const arr = Array.isArray(m) ? m : m?.markets;
    if (arr?.length) return { markets: curate(arr), source: "api", total: openCount(arr) };
  }
  const hl = await fromSource(new HyperliquidSource({ fetchImpl: cachedFetch, maxMarkets: 1000 }));
  if (hl?.length) return { markets: curate(hl), source: "hyperliquid", total: openCount(hl) };
  const paper = await fromSource(new PaperSource());
  if (paper?.length) return { markets: curate(paper), source: "paper", total: openCount(paper) };
  return { markets: SAMPLE, source: "sample", total: SAMPLE.length };
}

/* ------------------------------------------------------------------ stats & leaderboard */

const M = MICRO;
/** Paper demo values — labelled "paper" wherever shown. */
export const PAPER_STATS: Stats = {
  totalBurnedTokens: "18420000",
  burnPoolUsdc: 4_120 * M,
  jackpotPool: 12_480 * M,
  opsPool: 2_310 * M,
  totalVolume: 1_942_000 * M,
  totalFees: 31_400 * M,
  reserves: { companyWalletUsdc: null, hedgeVenueUsdc: null, userLiabilities: 184_250 * M, ratio: null },
  paper: true,
};

const PAPER_LEADERS: LeaderRow[] = [
  { rank: 1, user: { id: "p1", address: "0x7a3f…c91e", displayName: "oracle.hl", streak: 7, bestStreak: 11 }, pnl: 18_420 * M, wins: 64, bets: 91, winRate: 0.703 },
  { rank: 2, user: { id: "p2", address: "0x1be0…44a2", displayName: "fadeTheFed", streak: 3, bestStreak: 9 }, pnl: 11_905 * M, wins: 51, bets: 80, winRate: 0.638 },
  { rank: 3, user: null, pnl: 9_310 * M, wins: 38, bets: 57, winRate: 0.667 },
  { rank: 4, user: { id: "p4", address: "0x99d1…0b7f", displayName: "parlayPapi", streak: 0, bestStreak: 6 }, pnl: 6_780 * M, wins: 29, bets: 61, winRate: 0.475 },
  { rank: 5, user: { id: "p5", address: "0x0c44…e3d0", displayName: "elysian", streak: 5, bestStreak: 5 }, pnl: 4_215 * M, wins: 33, bets: 52, winRate: 0.635 },
];

export async function getPublicData(): Promise<PublicData> {
  const [mk, stats, leaders] = await Promise.all([
    getMarkets(),
    apiGet<Stats>("/v1/stats"),
    apiGet<LeaderRow[] | { rows: LeaderRow[] }>("/v1/leaderboard?limit=5"),
  ]);
  const lb = Array.isArray(leaders) ? leaders : leaders?.rows;
  return {
    markets: mk.markets,
    marketsSource: mk.source,
    marketsTotal: mk.total,
    stats: stats ?? PAPER_STATS,
    statsPaper: !stats || !!stats.paper,
    leaderboard: lb?.length ? lb.slice(0, 5) : PAPER_LEADERS,
    leaderboardPaper: !lb?.length,
    fetchedAt: new Date().toISOString(),
  };
}
