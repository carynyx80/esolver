/**
 * Hedger: per market, net user exposure (core computeExposure) minus what is already hedged → core planHedge →
 * IOC order via the HedgeTrader → Hedge row + HEDGE ledger entry (L.hedge(notional): house:book → house:hedge).
 */
import { randomUUID } from "node:crypto";
import { L, MICRO, computeExposure, planHedge, type Side } from "@called/core";
import { audit, postEntry, prisma, serializable } from "@called/db";
import type { Ctx } from "../context";
import { positionDto } from "../lib/map";

export interface HedgeRunResult { markets: number; orders: number; filled: number; failed: number; skipped: number }

export async function hedgedNetShares(marketId: string): Promise<number> {
  const hs = await prisma.hedge.findMany({ where: { marketId, status: { in: ["FILLED", "PARTIAL"] } }, select: { side: true, filledSize: true } });
  return hs.reduce((n, h) => n + (h.side === "YES" ? h.filledSize : -h.filledSize), 0);
}

export async function runHedger(ctx: Ctx): Promise<HedgeRunResult> {
  const res: HedgeRunResult = { markets: 0, orders: 0, filled: 0, failed: 0, skipped: 0 };
  const markets = await prisma.market.findMany({ where: { status: { in: ["OPEN", "PAUSED"] }, positions: { some: { status: "OPEN" } } } });
  for (const m of markets) {
    // live: only Hyperliquid markets have a hedge venue (paper/polymarket exposure stays on the house book)
    if (!ctx.env.PAPER_MODE && m.source !== "hyperliquid") continue;
    res.markets++;
    const open = await prisma.position.findMany({ where: { marketId: m.id, status: "OPEN" } });
    const exp = computeExposure(open.map(positionDto));
    const hedged = await hedgedNetShares(m.id);
    const plan = planHedge({ netShares: exp.netShares, hedgedNetShares: hedged, mid: m.yesPrice });
    if (!plan) continue;
    const clientOrderId = `hedge-${randomUUID()}`;
    const h = await prisma.hedge.create({ data: { marketId: m.id, side: plan.side, size: plan.size, limitPrice: plan.limitPrice, clientOrderId } });
    res.orders++;
    const fill = await ctx.trader
      .placeHedge({ source: m.source, sourceId: m.sourceId, side: plan.side as Side, size: plan.size, limitPrice: plan.limitPrice, clientOrderId })
      .catch((e: Error) => ({ filledSize: 0, avgPrice: 0, txRef: "", status: "FAILED" as const, error: e.message }));
    const notional = Math.round(fill.filledSize * fill.avgPrice * MICRO);
    await serializable(async (tx) => {
      await tx.hedge.update({
        where: { id: h.id },
        data: { status: fill.status, filledSize: fill.filledSize, avgPrice: fill.avgPrice, txRef: fill.txRef || null, error: fill.error ?? null, notional: BigInt(notional) },
      });
      if (notional > 0) await postEntry(tx, { kind: "HEDGE", ref: h.id, lines: L.hedge(notional), idempotencyKey: `hedge:${h.id}`, memo: `${plan.side} ${fill.filledSize}@${fill.avgPrice}` });
      await audit(tx, { actor: "worker:hedger", action: "hedge.order", target: h.id, meta: { marketId: m.id, plan, fill: { ...fill } } });
    });
    if (fill.status === "FILLED" || fill.status === "PARTIAL") res.filled++;
    else if (fill.status === "SKIPPED") res.skipped++;
    else res.failed++;
  }
  return res;
}
