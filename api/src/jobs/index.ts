/**
 * Repeatable background jobs (run by worker/, or in-process with EMBEDDED_WORKER=true).
 * REDIS_URL set → BullMQ job schedulers (one execution per tick across replicas); otherwise setInterval with
 * a no-overlap guard. Every job is idempotent; side effects are audit-logged inside the services.
 */
import type { Ctx } from "../context";
import { runBurn } from "../services/burns";
import { pollDeposits } from "../services/deposits";
import { runHedger } from "../services/hedging";
import { refreshPrices, syncMarkets } from "../services/markets";
import { runSettlement } from "../services/settlement";
import { processWithdrawals } from "../services/withdrawals";

export interface JobDef { name: string; everyMs: number; run: (ctx: Ctx) => Promise<unknown> }

export function jobDefs(ctx: Ctx): JobDef[] {
  return [
    { name: "market-sync", everyMs: 60_000, run: syncMarkets },
    { name: "price-refresh", everyMs: 5_000, run: refreshPrices },
    { name: "deposits", everyMs: 10_000, run: pollDeposits },
    { name: "hedger", everyMs: ctx.env.HEDGE_BATCH_MS, run: runHedger },
    { name: "settlement", everyMs: 15_000, run: runSettlement },
    { name: "burn", everyMs: 5 * 60_000, run: runBurn },
    { name: "withdrawals", everyMs: 15_000, run: processWithdrawals },
  ];
}

const isNoop = (r: unknown) => {
  if (!r || typeof r !== "object") return true;
  return !Object.entries(r as Record<string, unknown>).some(([k, v]) => typeof v === "number" && v > 0 && !["markets", "upserted", "usdcAmount"].includes(k)) && !(r as { burned?: boolean }).burned;
};

async function runJob(ctx: Ctx, job: JobDef) {
  const t0 = Date.now();
  try {
    const r = await job.run(ctx);
    if (!isNoop(r)) ctx.log.info({ job: job.name, ms: Date.now() - t0, result: r }, "job done");
  } catch (e) {
    ctx.log.error({ job: job.name, err: (e as Error).message }, "job failed");
  }
}

export async function startScheduler(ctx: Ctx, only?: string[]): Promise<() => Promise<void>> {
  const jobs = jobDefs(ctx).filter((j) => !only || only.includes(j.name));
  if (ctx.env.REDIS_URL) return startBull(ctx, jobs);
  const busy = new Set<string>();
  const timers = jobs.map((job) => {
    const fire = async () => {
      if (busy.has(job.name)) return;
      busy.add(job.name);
      try { await runJob(ctx, job); } finally { busy.delete(job.name); }
    };
    void fire();
    return setInterval(() => void fire(), job.everyMs);
  });
  ctx.log.info({ jobs: jobs.map((j) => j.name), mode: "interval" }, "scheduler started");
  return async () => {
    timers.forEach(clearInterval);
    while (busy.size) await new Promise((r) => setTimeout(r, 50));
  };
}

async function startBull(ctx: Ctx, jobs: JobDef[]): Promise<() => Promise<void>> {
  const { Queue, Worker } = await import("bullmq");
  const { Redis } = await import("ioredis");
  const connection = new Redis(ctx.env.REDIS_URL!, { maxRetriesPerRequest: null });
  const queue = new Queue("called-jobs", { connection });
  for (const j of jobs) {
    await queue.upsertJobScheduler(j.name, { every: j.everyMs }, { name: j.name, opts: { removeOnComplete: 100, removeOnFail: 500 } });
  }
  const byName = new Map(jobs.map((j) => [j.name, j]));
  const worker = new Worker(
    "called-jobs",
    async (bj) => {
      const job = byName.get(bj.name);
      if (job) await runJob(ctx, job);
    },
    { connection, concurrency: jobs.length },
  );
  ctx.log.info({ jobs: jobs.map((j) => j.name), mode: "bullmq" }, "scheduler started");
  return async () => {
    await worker.close();
    await queue.close();
    connection.disconnect();
  };
}
