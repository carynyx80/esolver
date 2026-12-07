/**
 * WebSocket /v1/ws: every ~3s pushes {type:"prices", markets:[{id,yesPrice,status}]} built from the DB snapshot
 * overlaid with the (fresher) price cache, and {type:"market", ...} whenever a market's status changes.
 */
import { prisma } from "@called/db";
import type { FastifyInstance } from "fastify";
import type { WebSocket } from "@fastify/websocket";
import type { Ctx } from "../context";
import { marketDto } from "../lib/map";

export async function registerWs(app: FastifyInstance, ctx: Ctx, opts: { intervalMs?: number } = {}) {
  const clients = new Set<WebSocket>();
  const lastStatus = new Map<string, string>();
  let timer: NodeJS.Timeout | null = null;
  let running = false;

  const send = (msg: unknown) => {
    const s = JSON.stringify(msg);
    for (const c of clients) if (c.readyState === 1) c.send(s);
  };

  async function tick() {
    if (running) return;
    running = true;
    try {
      const rows = await prisma.market.findMany({
        where: { curated: true, OR: [{ status: { in: ["OPEN", "PAUSED"] } }, { updatedAt: { gte: new Date(ctx.now() - 10 * 60_000) } }] },
        orderBy: { closesAt: "asc" },
        take: 500,
      });
      const cached = new Map((await ctx.cache.getAll().catch(() => [])).map((e) => [e.id, e]));
      const markets = rows.map((m) => {
        const c = cached.get(m.id);
        return { id: m.id, yesPrice: c && c.t >= m.updatedAt.getTime() ? c.yesPrice : m.yesPrice, status: m.status };
      });
      for (const m of rows) {
        const prev = lastStatus.get(m.id);
        if (prev !== undefined && prev !== m.status) send({ type: "market", market: marketDto(m), previousStatus: prev });
        lastStatus.set(m.id, m.status);
      }
      if (clients.size) send({ type: "prices", markets, t: ctx.now() });
    } catch (e) {
      ctx.log.warn({ err: (e as Error).message }, "ws tick failed");
    } finally {
      running = false;
    }
  }

  app.get("/v1/ws", { websocket: true }, (socket) => {
    clients.add(socket);
    socket.on("close", () => clients.delete(socket));
    socket.on("error", () => clients.delete(socket));
    socket.on("message", (raw: Buffer) => {
      if (raw.toString() === "ping") socket.send(JSON.stringify({ type: "pong", t: ctx.now() }));
    });
    void tick();
  });

  app.addHook("onReady", async () => {
    timer = setInterval(() => void tick(), opts.intervalMs ?? 3000);
    timer.unref?.();
  });
  app.addHook("onClose", async () => {
    if (timer) clearInterval(timer);
    for (const c of clients) c.close();
  });
}
