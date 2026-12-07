import { randomInt } from "node:crypto";
import { tierFor, type Me } from "@called/core";
import { getBalances, isUniqueViolation, prisma, toNum, type Db } from "@called/db";
import { adminSet, type Env } from "../env";
import { err } from "../lib/errors";
import { publicUser } from "../lib/map";

/**
 * Allocate a unique depositNonce. Amount-nonce matching uses `nonce % 1000` (1..999), so prefer an unused bucket;
 * the full value stays unique by adding multiples of 1000.
 */
export async function allocateDepositNonce(db: Db): Promise<number> {
  for (let i = 0; i < 20; i++) {
    const bucket = randomInt(1, 1000);
    const r = await db.$queryRaw<{ m: number | null }[]>`SELECT MAX("depositNonce") AS m FROM "User" WHERE "depositNonce" % 1000 = ${bucket}`;
    const max = r[0]?.m;
    if (max == null) return bucket;
    if (i >= 10) return Number(max) + 1000; // all tried buckets used; reuse bucket (amount-matching becomes ambiguous → sender match only)
  }
  return randomInt(1, 1000) + 1000 * randomInt(1000, 1_000_000);
}

export async function findOrCreateUser(env: Env, address: string) {
  const addr = address.toLowerCase();
  const role = adminSet(env).has(addr) ? "ADMIN" : "USER";
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await prisma.user.findUnique({ where: { address: addr } });
    if (existing) {
      if (existing.role !== role) return prisma.user.update({ where: { id: existing.id }, data: { role } });
      return existing;
    }
    try {
      return await prisma.user.create({ data: { address: addr, role, depositNonce: await allocateDepositNonce(prisma) } });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e; // address race or nonce collision → retry
    }
  }
  throw new Error("could not create user");
}

export async function buildMe(db: Db, userId: string): Promise<Me> {
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u) throw err.unauth();
  const [balances, unread] = await Promise.all([getBalances(db, userId), db.notification.count({ where: { userId, read: false } })]);
  const staked = toNum(u.stakedTokens);
  return {
    ...publicUser(u),
    role: u.role,
    balances,
    depositNonce: u.depositNonce,
    stakedTokens: staked,
    tier: tierFor(staked).name,
    unreadNotifications: unread,
  };
}
