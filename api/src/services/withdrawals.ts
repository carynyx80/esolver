/**
 * Withdrawals: request (limits, kill switch, approval threshold, L.withdrawRequest) → admin approve/reject →
 * worker sends USDC from the company wallet (L.withdrawSent) or fails & refunds (L.withdrawReject).
 */
import { randomBytes } from "node:crypto";
import { CalledError, L, LIMITS, MICRO, type Micro, type Withdrawal } from "@called/core";
import { audit, getBalances, getSetting, isUniqueViolation, postEntry, prisma, serializable, setSetting, SETTING, toNum, type Db } from "@called/db";
import { isAddress, type Address } from "viem";
import type { Ctx } from "../context";
import { companyWallet, ERC20_ABI } from "../lib/chain";
import { err } from "../lib/errors";
import { withdrawalDto } from "../lib/map";

export const isKillSwitchOn = (db: Db) => getSetting<boolean>(db, SETTING.KILLSWITCH, false);

/** Live mode without the signing key can't pay out: treat withdrawals as paused instead of failing each one. */
export const missingPayoutKey = (ctx: Ctx) => !ctx.env.PAPER_MODE && !ctx.env.COMPANY_WALLET_PRIVATE_KEY;
export const withdrawalsPaused = async (ctx: Ctx, db: Db) => missingPayoutKey(ctx) || (await isKillSwitchOn(db));

export async function setKillSwitch(actor: string, on: boolean, ip?: string) {
  await setSetting(prisma, SETTING.KILLSWITCH, on);
  await audit(prisma, { actor, action: "admin.killswitch", meta: { on }, ip });
}

export async function requestWithdrawal(ctx: Ctx, userId: string, args: { toAddress: string; amount: Micro; idempotencyKey: string }, ip?: string): Promise<Withdrawal> {
  const key = `${userId}:${args.idempotencyKey}`;
  const prior = await prisma.withdrawal.findUnique({ where: { idempotencyKey: key } });
  if (prior) return withdrawalDto(prior);
  if (!isAddress(args.toAddress)) throw err.bad("BAD_ADDRESS", "Invalid destination address");
  if (!Number.isInteger(args.amount) || args.amount < LIMITS.WITHDRAW_MIN) throw err.bad("AMOUNT_TOO_SMALL", `Minimum withdrawal is ${LIMITS.WITHDRAW_MIN / MICRO} USDC`);
  try {
    const w = await serializable(async (tx) => {
      const again = await tx.withdrawal.findUnique({ where: { idempotencyKey: key } });
      if (again) return again;
      if (await withdrawalsPaused(ctx, tx)) throw new CalledError("WITHDRAWALS_PAUSED", "Withdrawals are temporarily paused", 503);
      const since = new Date(ctx.now() - 24 * 3600 * 1000);
      const agg = await tx.withdrawal.aggregate({ where: { userId, createdAt: { gte: since }, status: { notIn: ["REJECTED", "FAILED"] } }, _sum: { amount: true } });
      if (toNum(agg._sum.amount) + args.amount > LIMITS.WITHDRAW_DAILY_MAX) throw new CalledError("DAILY_LIMIT", `Daily withdrawal limit is ${LIMITS.WITHDRAW_DAILY_MAX / MICRO} USDC`, 400);
      const bal = await getBalances(tx, userId);
      if (bal.available < args.amount) throw new CalledError("INSUFFICIENT_FUNDS", "Insufficient balance", 400);
      const status = args.amount > LIMITS.WITHDRAW_ADMIN_APPROVAL_ABOVE ? "NEEDS_APPROVAL" : "APPROVED";
      const row = await tx.withdrawal.create({ data: { userId, toAddress: args.toAddress.toLowerCase(), amount: BigInt(args.amount), status, idempotencyKey: key } });
      await postEntry(tx, { kind: "WITHDRAW_REQUEST", ref: row.id, lines: L.withdrawRequest(userId, args.amount), idempotencyKey: `wreq:${row.id}` });
      await audit(tx, { actor: userId, action: "withdraw.request", target: row.id, meta: { amount: args.amount, to: row.toAddress, status }, ip });
      return row;
    });
    return withdrawalDto(w);
  } catch (e) {
    if (isUniqueViolation(e)) {
      const w = await prisma.withdrawal.findUnique({ where: { idempotencyKey: key } });
      if (w) return withdrawalDto(w);
    }
    throw e;
  }
}

export async function myWithdrawals(userId: string): Promise<Withdrawal[]> {
  return (await prisma.withdrawal.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 200 })).map(withdrawalDto);
}

async function rejectInTx(tx: Db, id: string, from: string[], status: "REJECTED" | "FAILED", actor: string, error?: string) {
  const w = await tx.withdrawal.findUnique({ where: { id } });
  if (!w) throw err.notFound("Withdrawal");
  const claim = await tx.withdrawal.updateMany({ where: { id, status: { in: from as never } }, data: { status, error: error ?? null, approvedBy: status === "REJECTED" ? actor : w.approvedBy } });
  if (claim.count !== 1) throw err.conflict("BAD_STATE", `Withdrawal is ${w.status}`);
  await postEntry(tx, { kind: "WITHDRAW_REJECT", ref: id, lines: L.withdrawReject(w.userId, toNum(w.amount)), idempotencyKey: `wrej:${id}` });
  await tx.notification.create({ data: { userId: w.userId, kind: "WITHDRAWAL", payload: { withdrawalId: id, status, amount: toNum(w.amount) } } });
  await audit(tx, { actor, action: status === "REJECTED" ? "withdraw.reject" : "withdraw.fail", target: id, meta: { error } });
}

export async function adminWithdrawal(actor: string, id: string, action: "approve" | "reject", ip?: string): Promise<Withdrawal> {
  const w = await serializable(async (tx) => {
    if (action === "approve") {
      const claim = await tx.withdrawal.updateMany({ where: { id, status: "NEEDS_APPROVAL" }, data: { status: "APPROVED", approvedBy: actor } });
      if (claim.count !== 1) {
        const cur = await tx.withdrawal.findUnique({ where: { id } });
        if (!cur) throw err.notFound("Withdrawal");
        throw err.conflict("BAD_STATE", `Withdrawal is ${cur.status}`);
      }
      await audit(tx, { actor, action: "withdraw.approve", target: id, ip });
    } else {
      await rejectInTx(tx, id, ["NEEDS_APPROVAL", "APPROVED", "REQUESTED"], "REJECTED", actor);
    }
    return tx.withdrawal.findUniqueOrThrow({ where: { id } });
  });
  return withdrawalDto(w);
}

export interface WithdrawRunResult { sent: number; failed: number; paused: boolean }

/** Worker: send APPROVED withdrawals. Respects the kill switch. Paper mode fakes the tx hash. */
export async function processWithdrawals(ctx: Ctx, limit = 20): Promise<WithdrawRunResult> {
  if (await withdrawalsPaused(ctx, prisma)) return { sent: 0, failed: 0, paused: true };
  const res: WithdrawRunResult = { sent: 0, failed: 0, paused: false };
  await recoverSending(ctx);
  const batch = await prisma.withdrawal.findMany({ where: { status: "APPROVED" }, orderBy: { createdAt: "asc" }, take: limit });
  for (const w of batch) {
    if (await withdrawalsPaused(ctx, prisma)) { res.paused = true; break; }
    const claim = await prisma.withdrawal.updateMany({ where: { id: w.id, status: "APPROVED" }, data: { status: "SENDING" } });
    if (claim.count !== 1) continue;
    try {
      let txHash: string;
      if (ctx.env.PAPER_MODE) {
        txHash = `0x${randomBytes(32).toString("hex")}`;
      } else {
        const wallet = companyWallet(ctx.env);
        if (!wallet || !wallet.account) throw new Error("COMPANY_WALLET_PRIVATE_KEY not configured");
        const hash = await wallet.writeContract({
          address: ctx.env.USDC_ADDRESS as Address,
          abi: ERC20_ABI,
          functionName: "transfer",
          args: [w.toAddress as Address, w.amount],
          account: wallet.account,
          chain: wallet.chain,
        });
        // persist the hash before waiting so a crash can be recovered from the receipt
        await prisma.withdrawal.update({ where: { id: w.id }, data: { txHash: hash } });
        const receipt = await ctx.chain().waitForTransactionReceipt({ hash, timeout: 120_000 });
        if (receipt.status !== "success") throw new Error(`transfer reverted in ${hash}`);
        txHash = hash;
      }
      await markSent(w.id, txHash);
      res.sent++;
    } catch (e) {
      const msg = (e as Error).message.slice(0, 500);
      const cur = await prisma.withdrawal.findUnique({ where: { id: w.id } });
      if (cur?.txHash && !ctx.env.PAPER_MODE) {
        // broadcast but receipt unknown (timeout) → leave SENDING for recoverSending
        ctx.log.warn({ withdrawalId: w.id, err: msg }, "withdrawal receipt pending");
        continue;
      }
      await serializable((tx) => rejectInTx(tx, w.id, ["SENDING"], "FAILED", "worker:withdrawals", msg));
      res.failed++;
    }
  }
  return res;
}

async function markSent(id: string, txHash: string) {
  await serializable(async (tx) => {
    const w = await tx.withdrawal.findUniqueOrThrow({ where: { id } });
    const claim = await tx.withdrawal.updateMany({ where: { id, status: "SENDING" }, data: { status: "SENT", txHash } });
    if (claim.count !== 1) return;
    await postEntry(tx, { kind: "WITHDRAW_SENT", ref: id, lines: L.withdrawSent(w.userId, toNum(w.amount)), idempotencyKey: `wsent:${id}`, memo: txHash });
    await tx.notification.create({ data: { userId: w.userId, kind: "WITHDRAWAL", payload: { withdrawalId: id, status: "SENT", amount: toNum(w.amount), txHash } } });
    await audit(tx, { actor: "worker:withdrawals", action: "withdraw.sent", target: id, meta: { txHash, amount: w.amount } });
  });
}

/** SENDING rows with a tx hash: finalize from the receipt (crash recovery). Rows without a hash need manual review. */
async function recoverSending(ctx: Ctx) {
  if (ctx.env.PAPER_MODE) return;
  const stuck = await prisma.withdrawal.findMany({ where: { status: "SENDING", txHash: { not: null } } });
  for (const w of stuck) {
    try {
      const r = await ctx.chain().getTransactionReceipt({ hash: w.txHash as `0x${string}` });
      if (r.status === "success") await markSent(w.id, w.txHash!);
      else await serializable((tx) => rejectInTx(tx, w.id, ["SENDING"], "FAILED", "worker:withdrawals", `reverted ${w.txHash}`));
    } catch {
      /* receipt not yet available */
    }
  }
}
