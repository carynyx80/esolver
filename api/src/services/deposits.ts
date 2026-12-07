/**
 * Deposit watcher logic. USDC Transfer logs to COMPANY_WALLET_ADDRESS are stored as Deposit rows (PENDING),
 * then credited after DEPOSIT_CONFIRMATIONS. Matching: sender address == user address, else amount nonce
 * (`amount % 1000 == depositNonce % 1000`, only if exactly one user owns that bucket), else UNMATCHED.
 */
import { randomUUID } from "node:crypto";
import { L, MICRO, type Me } from "@called/core";
import { audit, getSetting, postEntry, prisma, serializable, setSetting, SETTING, type Db } from "@called/db";
import type { Address } from "viem";
import type { Ctx } from "../context";
import { TRANSFER_EVENT } from "../lib/chain";
import { err } from "../lib/errors";
import { buildMe } from "./users";

export interface TransferLog { txHash: string; logIndex: number; from: string; to: string; value: bigint; blockNumber: bigint }
export interface MatchUser { id: string; address: string; depositNonce: number }
export type MatchResult = { userId: string; by: "address" | "nonce" } | null;

/** Pure matching rule (unit-tested). */
export function matchDepositPure(from: string, amount: bigint, users: MatchUser[]): MatchResult {
  const f = from.toLowerCase();
  const byAddr = users.find((u) => u.address.toLowerCase() === f);
  if (byAddr) return { userId: byAddr.id, by: "address" };
  const bucket = Number(amount % 1000n);
  if (bucket === 0) return null;
  const candidates = users.filter((u) => u.depositNonce % 1000 === bucket);
  return candidates.length === 1 ? { userId: candidates[0]!.id, by: "nonce" } : null;
}

export async function matchDeposit(db: Db, from: string, amount: bigint): Promise<MatchResult> {
  const byAddr = await db.user.findUnique({ where: { address: from.toLowerCase() }, select: { id: true, address: true, depositNonce: true } });
  if (byAddr) return { userId: byAddr.id, by: "address" };
  const bucket = Number(amount % 1000n);
  if (bucket === 0) return null;
  const users = await db.$queryRaw<MatchUser[]>`SELECT id, address, "depositNonce" FROM "User" WHERE "depositNonce" % 1000 = ${bucket} LIMIT 2`;
  return matchDepositPure(from, amount, users.map((u) => ({ ...u, depositNonce: Number(u.depositNonce) })));
}

/** Store transfer logs (idempotent on txHash+logIndex). Logs not addressed to the company wallet are ignored. */
export async function recordTransfers(ctx: Ctx, logs: TransferLog[]): Promise<number> {
  const company = ctx.env.COMPANY_WALLET_ADDRESS?.toLowerCase();
  let n = 0;
  for (const l of logs) {
    if (company && l.to.toLowerCase() !== company) continue;
    if (l.value <= 0n) continue;
    const r = await prisma.deposit.createMany({
      data: [{ txHash: l.txHash.toLowerCase(), logIndex: l.logIndex, fromAddress: l.from.toLowerCase(), amount: l.value, blockNumber: l.blockNumber, status: "PENDING" }],
      skipDuplicates: true,
    });
    n += r.count;
  }
  return n;
}

async function creditOne(ctx: Ctx, depositId: string): Promise<"CREDITED" | "UNMATCHED" | null> {
  return serializable(async (tx) => {
    const d = await tx.deposit.findUnique({ where: { id: depositId } });
    if (!d || d.status !== "PENDING") return null;
    const match = await matchDeposit(tx, d.fromAddress, d.amount);
    if (!match) {
      await tx.deposit.update({ where: { id: d.id }, data: { status: "UNMATCHED" } });
      await audit(tx, { actor: "worker:deposits", action: "deposit.unmatched", target: d.id, meta: { txHash: d.txHash, from: d.fromAddress, amount: d.amount } });
      return "UNMATCHED";
    }
    const claim = await tx.deposit.updateMany({ where: { id: d.id, status: "PENDING" }, data: { status: "CREDITED", userId: match.userId, creditedAt: new Date(ctx.now()) } });
    if (claim.count !== 1) return null;
    await postEntry(tx, { kind: "DEPOSIT", ref: d.txHash, lines: L.deposit(match.userId, Number(d.amount)), idempotencyKey: `deposit:${d.txHash}:${d.logIndex}`, memo: `matched by ${match.by}` });
    await audit(tx, { actor: "worker:deposits", action: "deposit.credit", target: d.id, meta: { userId: match.userId, by: match.by, txHash: d.txHash, amount: d.amount } });
    return "CREDITED";
  });
}

/** Credit PENDING deposits with >= DEPOSIT_CONFIRMATIONS at chain head `head`. */
export async function creditConfirmed(ctx: Ctx, head: bigint): Promise<{ credited: number; unmatched: number }> {
  const conf = BigInt(Math.max(1, ctx.env.DEPOSIT_CONFIRMATIONS));
  const maxBlock = head - conf + 1n;
  const pending = await prisma.deposit.findMany({ where: { status: "PENDING", blockNumber: { lte: maxBlock } }, orderBy: [{ blockNumber: "asc" }, { logIndex: "asc" }], select: { id: true } });
  let credited = 0;
  let unmatched = 0;
  for (const d of pending) {
    const r = await creditOne(ctx, d.id);
    if (r === "CREDITED") credited++;
    else if (r === "UNMATCHED") unmatched++;
  }
  return { credited, unmatched };
}

/** One watcher tick: scan new blocks in chunks (cursor in Setting), record logs, credit confirmed. */
export async function pollDeposits(ctx: Ctx): Promise<{ scannedTo: string | null; recorded: number; credited: number; unmatched: number }> {
  const company = ctx.env.COMPANY_WALLET_ADDRESS;
  if (!company) return { scannedTo: null, recorded: 0, credited: 0, unmatched: 0 };
  const client = ctx.chain();
  const head = await client.getBlockNumber();
  const cursor = await getSetting<string | null>(prisma, SETTING.DEPOSIT_CURSOR, null);
  let from = cursor != null ? BigInt(cursor) + 1n : ctx.env.DEPOSIT_START_BLOCK ? BigInt(ctx.env.DEPOSIT_START_BLOCK) : head > 1000n ? head - 1000n : 0n;
  const chunk = BigInt(Math.max(1, ctx.env.DEPOSIT_LOG_CHUNK));
  let recorded = 0;
  let scannedTo: bigint | null = null;
  while (from <= head) {
    const to = from + chunk - 1n < head ? from + chunk - 1n : head;
    const logs = await client.getLogs({ address: ctx.env.USDC_ADDRESS as Address, event: TRANSFER_EVENT, args: { to: company as Address }, fromBlock: from, toBlock: to });
    recorded += await recordTransfers(
      ctx,
      logs.map((l) => ({ txHash: l.transactionHash!, logIndex: l.logIndex!, from: l.args.from!, to: l.args.to!, value: l.args.value!, blockNumber: l.blockNumber! })),
    );
    await setSetting(prisma, SETTING.DEPOSIT_CURSOR, to.toString());
    scannedTo = to;
    from = to + 1n;
  }
  const c = await creditConfirmed(ctx, head);
  return { scannedTo: scannedTo?.toString() ?? null, recorded, ...c };
}

/** PAPER_MODE only: instant simulated deposit, recorded as a CREDITED Deposit + DEPOSIT ledger entry. */
export async function paperFaucet(ctx: Ctx, userId: string, amount: number, ip?: string): Promise<Me> {
  if (!ctx.env.PAPER_MODE) throw err.forbidden("Faucet is only available in paper mode");
  if (!Number.isInteger(amount) || amount <= 0 || amount > ctx.env.PAPER_FAUCET_MAX_USDC * MICRO) {
    throw err.bad("BAD_AMOUNT", `Faucet amount must be 1..${ctx.env.PAPER_FAUCET_MAX_USDC} USDC`);
  }
  await serializable(async (tx) => {
    const u = await tx.user.findUniqueOrThrow({ where: { id: userId } });
    const txHash = `paper-faucet-${randomUUID()}`;
    await tx.deposit.create({ data: { txHash, logIndex: 0, fromAddress: u.address, amount: BigInt(amount), blockNumber: 0n, status: "CREDITED", userId, creditedAt: new Date(ctx.now()) } });
    await postEntry(tx, { kind: "DEPOSIT", ref: txHash, lines: L.deposit(userId, amount), idempotencyKey: `deposit:${txHash}:0`, memo: "paper faucet" });
    await audit(tx, { actor: userId, action: "deposit.paper_faucet", target: txHash, meta: { amount }, ip });
  });
  return buildMe(prisma, userId);
}
