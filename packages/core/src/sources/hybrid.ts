/** HybridSource: Hyperliquid first, falls back to PaperSource on error or when HL lists nothing. */
import type { Market, MarketSource, MarketSourceName, OrderBook, Side } from "../types";
import { HyperliquidSource } from "./hyperliquid";
import { PaperSource } from "./paper";

const isHl = (sourceId: string) => /^\d+$/.test(sourceId);

export class HybridSource implements MarketSource {
  readonly primary: MarketSource;
  readonly fallback: PaperSource;
  /** which source served the last listMarkets() */
  active: MarketSourceName = "hyperliquid";

  constructor(opts: { primary?: MarketSource; fallback?: PaperSource; minMarkets?: number } = {}) {
    this.primary = opts.primary ?? new HyperliquidSource();
    this.fallback = opts.fallback ?? new PaperSource();
    this.minMarkets = opts.minMarkets ?? 1;
  }
  private minMarkets: number;

  get name(): MarketSourceName { return this.active; }

  private pick(sourceId: string): MarketSource { return isHl(sourceId) ? this.primary : this.fallback; }

  async listMarkets(): Promise<Market[]> {
    try {
      const m = await this.primary.listMarkets();
      if (m.length >= this.minMarkets) { this.active = this.primary.name; return m; }
    } catch { /* fall through */ }
    this.active = "paper";
    return this.fallback.listMarkets();
  }

  async getMids(sourceIds: string[]): Promise<Record<string, number>> {
    const hl = sourceIds.filter(isHl), other = sourceIds.filter((s) => !isHl(s));
    const [a, b] = await Promise.all([
      hl.length ? this.primary.getMids(hl).catch(() => ({})) : {},
      other.length ? this.fallback.getMids(other) : {},
    ]);
    return { ...a, ...b };
  }

  getOrderBook(sourceId: string): Promise<OrderBook> { return this.pick(sourceId).getOrderBook(sourceId); }
  getResolution(sourceId: string): Promise<Side | "VOID" | null> { return this.pick(sourceId).getResolution(sourceId); }
  placeHedge(args: { sourceId: string; side: Side; size: number; limitPrice: number; clientOrderId: string }) {
    return this.pick(args.sourceId).placeHedge(args);
  }
}
