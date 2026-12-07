import { disconnectPrisma } from "@called/db";
import { buildApp } from "./app";
import { loadEnv } from "./env";
import { startScheduler } from "./jobs/index";

const env = loadEnv();
const { app, ctx } = await buildApp({ env });
let stopJobs: (() => Promise<void>) | null = null;
if (env.EMBEDDED_WORKER) stopJobs = await startScheduler(ctx);

await app.listen({ port: env.PORT, host: env.HOST });
app.log.info({ paper: env.PAPER_MODE, source: env.MARKET_SOURCE, embeddedWorker: env.EMBEDDED_WORKER }, "Resolved Markets api listening");

const shutdown = async () => {
  await stopJobs?.();
  await app.close();
  await ctx.cache.close();
  await disconnectPrisma();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
