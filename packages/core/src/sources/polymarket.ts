/** Polymarket — read-only adapter over the Gamma API (CORS *). No hedging. */
import type { Market, MarketSource, OrderBook, Side } from "../types";
import { categorize } from "./hyperliquid";

const parseJsonArr = (s: unknown): any[] => {
  if (Array.isArray(s)) return s;
  try { return JSON.parse(String(s ?? "[]")); } catch { return []; }
};

export class PolymarketSource implements MarketSource {
  name = "polymarket" as const;
  private gamma: string;
  private limit: number;
  private fetchImpl: (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

  constructor(opts: { gammaUrl?: string; limit?: number; fetchImpl?: (url: string) => Promise<any> } = {}) {
    this.gamma = (opts.gammaUrl ?? "https://gamma-api.polymarket.com").replace(/\/$/, "");
    this.limit = opts.limit ?? 100;
    this.fetchImpl = opts.fetchImpl ?? ((u) => (globalThis.fetch as any)(u));
  }

  private async raw(params: string): Promise<any[]> {
    const res = await this.fetchImpl(`${this.gamma}/markets?${params}`);
    if (!res.ok) throw new Error(`Polymarket gamma failed: HTTP ${res.status}`);
    return res.json();
  }

  static toMarket(m: any, now = Date.now()): Market | null {
    const outcomes = parseJsonArr(m.outcomes);
    const prices = parseJsonArr(m.outcomePrices).map(Number);
    if (outcomes.length !== 2 || String(outcomes[0]).toLowerCase() !== "yes") return null;
    const close = Date.parse(m.endDate ?? m.endDateIso ?? "");
    if (!isFinite(close) || close <= now) return null;
    const yes = prices[0];
    if (yes == null || !isFinite(yes) || yes <= 0 || yes >= 1) return null;
    const sourceId = String(m.id);
    return {
      id: `pm:${sourceId}`, source: "polymarket", sourceId, question: String(m.question ?? ""),
      category: categorize(`${m.question} ${m.category ?? ""}`), closesAt: new Date(close).toISOString(),
      status: "OPEN", yesPrice: yes, volume: 0, resolution: null,
    };
  }

  async listMarkets(): Promise<Market[]> {
    const rows = await this.raw(`active=true&closed=false&limit=${this.limit}&order=volume24hr&ascending=false`);
    const now = Date.now();
    return rows.map((m) => PolymarketSource.toMarket(m, now)).filter((m): m is Market => !!m);
  }

  async getMids(sourceIds: string[]): Promise<Record<string, number>> {
    if (!sourceIds.length) return {};
    const rows = await this.raw(sourceIds.map((id) => `id=${encodeURIComponent(id)}`).join("&"));
    const out: Record<string, number> = {};
    for (const m of rows) {
      const p = Number(parseJsonArr(m.outcomePrices)[0]);
      if (isFinite(p)) out[String(m.id)] = p;
    }
    return out;
  }

  async getOrderBook(sourceId: string): Promise<OrderBook> {
    const mid = (await this.getMids([sourceId]))[sourceId] ?? 0.5;
    return { bids: [{ price: Math.max(0.01, mid - 0.01), size: 0 }], asks: [{ price: Math.min(0.99, mid + 0.01), size: 0 }], mid };
  }

  async getResolution(sourceId: string): Promise<Side | "VOID" | null> {
    const [m] = await this.raw(`id=${encodeURIComponent(sourceId)}`);
    if (!m || !m.closed) return null;
    const p = Number(parseJsonArr(m.outcomePrices)[0]);
    if (p >= 0.99) return "YES";
    if (p <= 0.01) return "NO";
    return m.umaResolutionStatus === "resolved" ? "VOID" : null;
  }

  async placeHedge(): Promise<{ filledSize: number; avgPrice: number; txRef: string }> {
    throw new Error("not implemented: Polymarket adapter is read-only");
  }
}
