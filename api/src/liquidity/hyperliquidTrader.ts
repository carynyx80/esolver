/**
 * Places IOC hedge orders on Hyperliquid HIP-4 outcome markets from the company HL account.
 *   asset id = 100000000 + 10*outcome + side (side 0 = YES, 1 = NO), whole-share size, ≤5-decimal price.
 * In PAPER_MODE (or for non-HL markets in paper) fills are simulated at the limit price with txRef "paper-...".
 * HL_PRIVATE_KEY is only used to build the signer and is never logged.
 */
import { createHash } from "node:crypto";
import type { Side } from "@called/core";
import type { Env } from "../env";

export interface HedgeOrder { source: string; sourceId: string; side: Side; size: number; limitPrice: number; clientOrderId: string }
export interface HedgeFill { filledSize: number; avgPrice: number; txRef: string; status: "FILLED" | "PARTIAL" | "FAILED" | "SKIPPED"; error?: string }

export interface HedgeTrader {
  placeHedge(o: HedgeOrder): Promise<HedgeFill>;
  /** USDC account value on the venue (micro) or null if unknown / not configured */
  accountValueMicro(): Promise<number | null>;
}

export const hlAsset = (outcome: number, side: Side) => 100_000_000 + 10 * outcome + (side === "YES" ? 0 : 1);
/** HL prices: at most 5 significant decimals; strip trailing zeros. */
export const hlPrice = (p: number) => String(Number(Math.min(0.99999, Math.max(0.00001, p)).toFixed(5)));
/** cloid must be 16 bytes hex */
export const toCloid = (clientOrderId: string) => `0x${createHash("sha256").update(clientOrderId).digest("hex").slice(0, 32)}` as `0x${string}`;

export class HyperliquidTrader implements HedgeTrader {
  constructor(private env: Env) {}

  private apiUrl(): string | undefined {
    return this.env.HL_API_URL || undefined;
  }

  async placeHedge(o: HedgeOrder): Promise<HedgeFill> {
    const size = Math.floor(o.size);
    if (size <= 0) return { filledSize: 0, avgPrice: 0, txRef: "", status: "SKIPPED", error: "size < 1 share" };
    const limit = Number(hlPrice(o.limitPrice));

    if (this.env.PAPER_MODE) {
      return { filledSize: size, avgPrice: limit, txRef: `paper-${o.clientOrderId}`, status: "FILLED" };
    }
    if (o.source !== "hyperliquid") {
      return { filledSize: 0, avgPrice: 0, txRef: "", status: "SKIPPED", error: `no hedge venue for source ${o.source}` };
    }
    if (!this.env.HL_PRIVATE_KEY) {
      return { filledSize: 0, avgPrice: 0, txRef: "", status: "SKIPPED", error: "HL_PRIVATE_KEY not configured" };
    }
    const outcome = Number(o.sourceId);
    if (!Number.isInteger(outcome)) return { filledSize: 0, avgPrice: 0, txRef: "", status: "FAILED", error: "bad HL outcome id" };

    const hl = await import("@nktkas/hyperliquid");
    const { privateKeyToAccount } = await import("viem/accounts");
    const transport = new hl.HttpTransport({ isTestnet: this.env.HL_TESTNET, ...(this.apiUrl() ? { apiUrl: this.apiUrl() } : {}) });
    const wallet = privateKeyToAccount(this.env.HL_PRIVATE_KEY as `0x${string}`);
    const client = new hl.ExchangeClient({ transport, wallet });
    try {
      const res = await client.order({
        orders: [
          {
            a: hlAsset(outcome, o.side),
            b: true, // always BUY the side we need (YES/NO share a merged book)
            p: hlPrice(limit),
            s: String(size),
            r: false,
            t: { limit: { tif: "Ioc" } },
            c: toCloid(o.clientOrderId),
          },
        ],
        grouping: "na",
      });
      const st = res.response.data.statuses[0];
      if (st && typeof st === "object" && "filled" in st) {
        const filled = Number(st.filled.totalSz);
        return {
          filledSize: filled,
          avgPrice: Number(st.filled.avgPx),
          txRef: `hl-oid-${st.filled.oid}`,
          status: filled >= size ? "FILLED" : filled > 0 ? "PARTIAL" : "FAILED",
        };
      }
      return { filledSize: 0, avgPrice: 0, txRef: "", status: "FAILED", error: `unexpected status ${JSON.stringify(st)}` };
    } catch (e) {
      // IOC with no liquidity inside the limit comes back as an error status → SDK throws
      return { filledSize: 0, avgPrice: 0, txRef: "", status: "FAILED", error: (e as Error).message.slice(0, 500) };
    }
  }

  async accountValueMicro(): Promise<number | null> {
    const user = this.env.HL_ACCOUNT_ADDRESS;
    if (!user) return null;
    try {
      const hl = await import("@nktkas/hyperliquid");
      const transport = new hl.HttpTransport({ isTestnet: this.env.HL_TESTNET, ...(this.apiUrl() ? { apiUrl: this.apiUrl() } : {}) });
      const info = new hl.InfoClient({ transport });
      const [perp, spot] = await Promise.all([
        info.clearinghouseState({ user: user as `0x${string}` }).catch(() => null),
        info.spotClearinghouseState({ user: user as `0x${string}` }).catch(() => null),
      ]);
      let usd = 0;
      if (perp) usd += Number(perp.marginSummary.accountValue);
      if (spot) for (const b of spot.balances) if (b.coin === "USDC") usd += Number(b.total);
      if (!perp && !spot) return null;
      return Math.round(usd * 1e6);
    } catch {
      return null;
    }
  }
}
