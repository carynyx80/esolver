/** Market sync (source → Market upsert) and price refresh (mids → Market.yesPrice + price cache). */
import type { Market } from "@called/core";
import { audit, prisma, type Db, type MarketStatus } from "@called/db";
import type { Ctx } from "../context";
import { err } from "../lib/errors";

export async function syncMarkets(ctx: Ctx): Promise<{ upserted: number; created: number; closed: number }> {
  const lists: Market[] = [];
  for (const src of [ctx.sources.lister, ...ctx.sources.extra]) {
    try {
      lists.push(...(await src.listMarkets()));
    } catch (e) {
      ctx.log.warn({ source: src.name, err: (e as Error).message }, "listMarkets failed");
    }
  }
  let created = 0;
  let closed = 0;
  const now = ctx.now();
  for (const m of lists) {
    const existing = await prisma.market.findUnique({ where: { id: m.id } });
    if (!existing) {
      await prisma.market.create({
        data: {
          id: m.id,
          source: m.source,
          sourceId: m.sourceId,
          question: m.question,
          category: m.category,
          closesAt: new Date(m.closesAt),
          status: m.status === "OPEN" && Date.parse(m.closesAt) > now ? "OPEN" : "CLOSED",
          yesPrice: m.yesPrice,
          imageEmoji: m.imageEmoji ?? null,
          // Polymarket is read-only (no hedge venue) → not curated by default
          curated: ctx.env.AUTO_CURATE && m.source !== "polymarket",
        },
      });
      created++;
      continue;
    }
    // never resurrect/override settled or admin-paused state; only propagate source closes + price/metadata
    const data: { question: string; closesAt: Date; yesPrice?: number; status?: MarketStatus } = {
      question: m.question,
      closesAt: new Date(m.closesAt),
    };
    if (existing.status === "OPEN" || existing.status === "PAUSED") data.yesPrice = m.yesPrice;
    if ((existing.status === "OPEN" || existing.status === "PAUSED") && (m.status === "CLOSED" || m.status === "RESOLVED" || m.status === "VOID")) {
      data.status = "CLOSED";
      closed++;
    }
    await prisma.market.update({ where: { id: m.id }, data });
  }
  return { upserted: lists.length, created, closed };
}

/** Refresh mids for all OPEN/PAUSED markets, grouped by source. */
export async function refreshPrices(ctx: Ctx): Promise<{ updated: number }> {
  const markets = await prisma.market.findMany({ where: { status: { in: ["OPEN", "PAUSED"] } }, select: { id: true, source: true, sourceId: true, status: true } });
  const bySource = new Map<string, typeof markets>();
  for (const m of markets) bySource.set(m.source, [...(bySource.get(m.source) ?? []), m]);
  let updated = 0;
  const t = ctx.now();
  const cacheEntries = [];
  for (const [source, ms] of bySource) {
    const src = ctx.sources.bySource(source);
    if (!src) continue;
    let mids: Record<string, number> = {};
    try {
      mids = await src.getMids(ms.map((m) => m.sourceId));
    } catch (e) {
      ctx.log.warn({ source, err: (e as Error).message }, "getMids failed");
      continue;
    }
    for (const m of ms) {
      const p = mids[m.sourceId];
      if (p == null || !Number.isFinite(p) || p <= 0 || p >= 1) continue;
      await prisma.market.update({ where: { id: m.id }, data: { yesPrice: p } });
      cacheEntries.push({ id: m.id, yesPrice: p, status: m.status, t });
      updated++;
    }
  }
  await ctx.cache.setMany(cacheEntries).catch((e) => ctx.log.warn({ err: (e as Error).message }, "price cache write failed"));
  return { updated };
}

export async function getMarketOr404(db: Db, id: string) {
  const m = await db.market.findUnique({ where: { id } });
  if (!m) throw err.notFound("Market");
  return m;
}

export async function adminSetMarket(ctx: Ctx, actor: string, id: string, patch: { status?: "OPEN" | "PAUSED"; curated?: boolean }, ip?: string) {
  const m = await getMarketOr404(prisma, id);
  if (patch.status && !(m.status === "OPEN" || m.status === "PAUSED")) throw err.conflict("MARKET_SETTLED", `Market is ${m.status}`);
  if (patch.status === "OPEN" && m.closesAt.getTime() <= ctx.now()) throw err.conflict("MARKET_CLOSED", "Market has closed");
  const updated = await prisma.market.update({ where: { id }, data: { ...(patch.status ? { status: patch.status } : {}), ...(patch.curated !== undefined ? { curated: patch.curated } : {}) } });
  await audit(prisma, { actor, action: "admin.market", target: id, meta: patch, ip });
  return updated;
}
