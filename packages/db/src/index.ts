/**
 * @called/db — Prisma singleton + ledger/settings/audit helpers shared by api and worker.
 * Money in the DB is BigInt micro-USDC; helpers convert to JS number (safe below 2^53 micro = ~9e9 USDC).
 * Balances are NEVER stored: always derived from LedgerLine sums.
 */
import { Prisma, PrismaClient } from "@prisma/client";
import { assertBalanced, type LedgerKind, type LedgerLine } from "@called/core";

export * from "@prisma/client";
export { Prisma, PrismaClient };

export type Tx = Prisma.TransactionClient;
export type Db = PrismaClient | Tx;

const g = globalThis as unknown as { __calledPrisma?: PrismaClient };

/** Lazily created singleton so DATABASE_URL can be set before first use (tests/e2e). */
export function getPrisma(): PrismaClient {
  if (!g.__calledPrisma) {
    g.__calledPrisma = new PrismaClient({ log: process.env.PRISMA_LOG === "1" ? ["query", "warn", "error"] : ["warn", "error"] });
  }
  return g.__calledPrisma;
}

/** Proxy so `import { prisma } from "@called/db"` stays lazy. */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_t, prop) {
    const c = getPrisma() as unknown as Record<string | symbol, unknown>;
    const v = c[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(c) : v;
  },
});

export async function disconnectPrisma(): Promise<void> {
  if (g.__calledPrisma) {
    await g.__calledPrisma.$disconnect();
    g.__calledPrisma = undefined;
  }
}

export const toNum = (v: bigint | number | null | undefined): number => (v == null ? 0 : typeof v === "bigint" ? Number(v) : v);
export const toBig = (v: number | bigint): bigint => (typeof v === "bigint" ? v : BigInt(Math.trunc(v)));

/** Serialization / write-conflict errors that are safe to retry. */
export function isRetryableTxError(e: unknown): boolean {
  const err = e as { code?: string; message?: string };
  if (err?.code === "P2034") return true;
  const m = err?.message ?? "";
  return /could not serialize|deadlock detected|write conflict|40001|40P01/i.test(m);
}

export function isUniqueViolation(e: unknown): boolean {
  return (e as { code?: string })?.code === "P2002";
}

/** Run fn in a SERIALIZABLE interactive transaction, retrying serialization failures. */
export async function serializable<T>(fn: (tx: Tx) => Promise<T>, opts: { retries?: number; db?: PrismaClient } = {}): Promise<T> {
  const db = opts.db ?? getPrisma();
  const retries = opts.retries ?? 5;
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 20_000, timeout: 30_000 });
    } catch (e) {
      if (attempt < retries && isRetryableTxError(e)) {
        await new Promise((r) => setTimeout(r, 20 * 2 ** attempt + Math.random() * 20));
        continue;
      }
      throw e;
    }
  }
}

// ---------------------------------------------------------------- ledger

export interface PostEntryArgs {
  kind: LedgerKind;
  ref: string;
  lines: LedgerLine[];
  memo?: string;
  /** unique; re-posting the same key is a no-op that returns the existing entry id */
  idempotencyKey?: string;
}

/** Write one balanced double-entry ledger entry. Returns the entry id (existing one if idempotencyKey already used). */
export async function postEntry(tx: Db, args: PostEntryArgs): Promise<{ id: string; created: boolean }> {
  assertBalanced(args.lines);
  if (args.idempotencyKey) {
    const existing = await tx.ledgerEntry.findUnique({ where: { idempotencyKey: args.idempotencyKey }, select: { id: true } });
    if (existing) return { id: existing.id, created: false };
  }
  const entry = await tx.ledgerEntry.create({
    data: {
      kind: args.kind,
      ref: args.ref,
      memo: args.memo,
      idempotencyKey: args.idempotencyKey,
      lines: { create: args.lines.map((l) => ({ account: l.account, amount: toBig(l.amount) })) },
    },
    select: { id: true },
  });
  return { id: entry.id, created: true };
}

/** Balance of one account (sum of its lines). */
export async function accountBalance(tx: Db, account: string): Promise<number> {
  const r = await tx.$queryRaw<{ s: bigint | null }[]>`SELECT COALESCE(SUM(amount),0)::bigint AS s FROM "LedgerLine" WHERE account = ${account}`;
  return toNum(r[0]?.s ?? 0n);
}

/** A user's balances via one SQL aggregate over LedgerLine. */
export async function getBalances(tx: Db, userId: string): Promise<{ available: number; locked: number; withdrawing: number }> {
  const prefix = `user:${userId}:`;
  const rows = await tx.$queryRaw<{ account: string; s: bigint }[]>`
    SELECT account, COALESCE(SUM(amount),0)::bigint AS s FROM "LedgerLine"
    WHERE account IN (${prefix + "available"}, ${prefix + "locked"}, ${prefix + "withdrawing"})
    GROUP BY account`;
  const out = { available: 0, locked: 0, withdrawing: 0 };
  for (const r of rows) {
    const k = r.account.slice(prefix.length) as keyof typeof out;
    out[k] = toNum(r.s);
  }
  return out;
}

/** All non-zero account balances (for stats, liabilities and global checks). */
export async function allBalances(tx: Db): Promise<Record<string, number>> {
  const rows = await tx.$queryRaw<{ account: string; s: bigint }[]>`SELECT account, SUM(amount)::bigint AS s FROM "LedgerLine" GROUP BY account`;
  const out: Record<string, number> = {};
  for (const r of rows) out[r.account] = toNum(r.s);
  return out;
}

/** Sum of every ledger line ever written. Must always be 0. */
export async function ledgerGlobalSum(tx: Db): Promise<number> {
  const r = await tx.$queryRaw<{ s: bigint | null }[]>`SELECT COALESCE(SUM(amount),0)::bigint AS s FROM "LedgerLine"`;
  return toNum(r[0]?.s ?? 0n);
}

/** Entries whose per-entry sum != 0 (should always be empty). */
export async function unbalancedEntries(tx: Db): Promise<string[]> {
  const r = await tx.$queryRaw<{ entryId: string }[]>`SELECT "entryId" FROM "LedgerLine" GROUP BY "entryId" HAVING SUM(amount) <> 0`;
  return r.map((x) => x.entryId);
}

// ---------------------------------------------------------------- settings / audit

export async function getSetting<T>(tx: Db, key: string, fallback: T): Promise<T> {
  const s = await tx.setting.findUnique({ where: { key } });
  return s ? (s.value as T) : fallback;
}

export async function setSetting(tx: Db, key: string, value: unknown): Promise<void> {
  const v = value as Prisma.InputJsonValue;
  await tx.setting.upsert({ where: { key }, create: { key, value: v }, update: { value: v } });
}

export const SETTING = {
  KILLSWITCH: "withdrawals_killswitch",
  DEPOSIT_CURSOR: "worker_cursor:deposits",
} as const;

export async function audit(
  tx: Db,
  args: { actor: string; action: string; target?: string | null; meta?: Record<string, unknown>; ip?: string | null },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      actor: args.actor,
      action: args.action,
      target: args.target ?? null,
      meta: args.meta ? (JSON.parse(JSON.stringify(args.meta, (_k, v) => (typeof v === "bigint" ? v.toString() : v))) as Prisma.InputJsonValue) : undefined,
      ip: args.ip ?? null,
    },
  });
}
