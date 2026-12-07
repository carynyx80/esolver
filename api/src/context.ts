/**
 * Runtime context shared by routes, services and worker jobs. Everything external (clock, market sources,
 * hedge venue, price cache, chain) is injectable so tests/e2e can run fully offline in PAPER_MODE.
 */
import { HybridSource, HyperliquidSource, PaperSource, PolymarketSource, type MarketSource } from "@called/core";
import type { PublicClient } from "viem";
import type { Env } from "./env";
import { createPriceCache, type PriceCache } from "./lib/cache";
import { publicClient } from "./lib/chain";
import { HyperliquidTrader, type HedgeTrader } from "./liquidity/hyperliquidTrader";

export interface Logger {
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
  debug?(obj: unknown, msg?: string): void;
}

export interface SourceRegistry {
  /** source used to discover markets (MARKET_SOURCE) */
  lister: MarketSource;
  /** extra listers (e.g. Polymarket when enabled) */
  extra: MarketSource[];
  /** per-market source by Market.source */
  bySource(source: string): MarketSource | null;
}

export interface Ctx {
  env: Env;
  now(): number;
  sources: SourceRegistry;
  trader: HedgeTrader;
  cache: PriceCache;
  chain: () => PublicClient;
  log: Logger;
}

export const consoleLogger: Logger = {
  info: (o, m) => console.log(JSON.stringify({ level: "info", msg: m, ...(typeof o === "object" ? (o as object) : { o }) })),
  warn: (o, m) => console.warn(JSON.stringify({ level: "warn", msg: m, ...(typeof o === "object" ? (o as object) : { o }) })),
  error: (o, m) => console.error(JSON.stringify({ level: "error", msg: m, ...(typeof o === "object" ? (o as object) : { o }) })),
};

export function buildSources(env: Env, opts: { paper?: PaperSource; now?: () => number } = {}): SourceRegistry {
  const paper = opts.paper ?? new PaperSource({ now: opts.now });
  const hl = new HyperliquidSource({ baseUrl: env.HL_API_URL || (env.HL_TESTNET ? "https://api.hyperliquid-testnet.xyz" : undefined) });
  const pm = new PolymarketSource();
  const lister: MarketSource =
    env.MARKET_SOURCE === "paper" ? paper : env.MARKET_SOURCE === "hyperliquid" ? hl : new HybridSource({ primary: hl, fallback: paper });
  return {
    lister,
    extra: env.POLYMARKET_ENABLED ? [pm] : [],
    bySource(source) {
      if (source === "paper") return paper;
      if (source === "hyperliquid") return hl;
      if (source === "polymarket") return env.POLYMARKET_ENABLED ? pm : null;
      return null;
    },
  };
}

export async function createContext(env: Env, overrides: Partial<Ctx> = {}): Promise<Ctx> {
  const now = overrides.now ?? (() => Date.now());
  let pc: PublicClient | undefined;
  return {
    env,
    now,
    sources: overrides.sources ?? buildSources(env, { now }),
    trader: overrides.trader ?? new HyperliquidTrader(env),
    cache: overrides.cache ?? (await createPriceCache(env.REDIS_URL)),
    chain: overrides.chain ?? (() => (pc ??= publicClient(env))),
    log: overrides.log ?? consoleLogger,
  };
}
