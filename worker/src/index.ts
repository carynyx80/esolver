/**
 * CALLED worker: market sync (60s), price refresh (5s), deposit watcher, hedger (HEDGE_BATCH_MS), settlement,
 * burn and withdrawals. BullMQ when REDIS_URL is set, setInterval otherwise. Logic lives in @called/api services.
 *   WORKER_JOBS=market-sync,price-refresh  → run a subset (e.g. split across services)
 */
import { consoleLogger, createContext, loadEnv, startScheduler } from "@called/api";
import { disconnectPrisma } from "@called/db";

const env = loadEnv();
const ctx = await createContext(env, { log: consoleLogger });
const only = process.env.WORKER_JOBS?.split(",").map((s) => s.trim()).filter(Boolean);

ctx.log.info({ paper: env.PAPER_MODE, source: env.MARKET_SOURCE, redis: !!env.REDIS_URL, jobs: only ?? "all" }, "CALLED worker starting");
if (!env.PAPER_MODE && !env.COMPANY_WALLET_ADDRESS) ctx.log.warn({}, "COMPANY_WALLET_ADDRESS not set: deposit watcher idle");
if (!env.PAPER_MODE && !env.HL_PRIVATE_KEY) ctx.log.warn({}, "HL_PRIVATE_KEY not set: hedges will be SKIPPED");

const stop = await startScheduler(ctx, only);

const shutdown = async (sig: string) => {
  ctx.log.info({ sig }, "worker shutting down");
  await stop();
  await ctx.cache.close();
  await disconnectPrisma();
  process.exit(0);
};
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
