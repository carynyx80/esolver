/** Leaderboard, public feed, follows (copy callers) and notifications. Private bets show as Anonymous (user: null, stake: null). */
import type { FeedItem, LeaderRow, Notification, PublicUser, Side } from "@called/core";
import { prisma, toNum } from "@called/db";
import { err } from "../lib/errors";
import { publicUser } from "../lib/map";

export async function leaderboard(limit = 20): Promise<LeaderRow[]> {
  const rows = await prisma.$queryRaw<{ userId: string; private: boolean; pnl: bigint; wins: bigint; bets: bigint }[]>`
    SELECT "userId", private, (SUM(payout) - SUM(stake))::bigint AS pnl,
           COUNT(*) FILTER (WHERE status = 'WON')::bigint AS wins, COUNT(*)::bigint AS bets
    FROM "Position" WHERE status IN ('WON','LOST','CASHED_OUT')
    GROUP BY "userId", private`;
  const users = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.userId))] } } });
  const byId = new Map(users.map((u) => [u.id, u]));
  const out = rows
    .map((r) => {
      const bets = Number(r.bets);
      const wins = Number(r.wins);
      const u = byId.get(r.userId);
      return { user: r.private || !u ? null : publicUser(u), pnl: toNum(r.pnl), wins, bets, winRate: bets ? wins / bets : 0 };
    })
    .sort((a, b) => b.pnl - a.pnl)
    .slice(0, Math.min(Math.max(limit, 1), 100));
  return out.map((r, i) => ({ rank: i + 1, ...r }));
}

export async function feed(limit = 30): Promise<FeedItem[]> {
  const rows = await prisma.position.findMany({ orderBy: { createdAt: "desc" }, take: Math.min(Math.max(limit, 1), 100), include: { user: true, market: { select: { question: true } } } });
  return rows.map((p) => ({
    id: p.id,
    user: p.private ? null : publicUser(p.user),
    marketId: p.marketId,
    question: p.market.question,
    side: p.side as Side,
    stake: p.private ? null : toNum(p.stake),
    createdAt: p.createdAt.toISOString(),
  }));
}

export async function follow(userId: string, followeeId: string) {
  if (userId === followeeId) throw err.bad("SELF_FOLLOW", "You cannot follow yourself");
  const target = await prisma.user.findUnique({ where: { id: followeeId }, select: { id: true } });
  if (!target) throw err.notFound("User");
  await prisma.follow.upsert({ where: { followerId_followeeId: { followerId: userId, followeeId } }, create: { followerId: userId, followeeId }, update: {} });
}

export async function unfollow(userId: string, followeeId: string) {
  await prisma.follow.deleteMany({ where: { followerId: userId, followeeId } });
}

export async function following(userId: string): Promise<PublicUser[]> {
  const rows = await prisma.follow.findMany({ where: { followerId: userId }, include: { followee: true }, orderBy: { createdAt: "desc" } });
  return rows.map((r) => publicUser(r.followee));
}

export async function notifications(userId: string): Promise<Notification[]> {
  const rows = await prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 100 });
  return rows.map((n) => ({ id: n.id, kind: n.kind as Notification["kind"], payload: n.payload as Record<string, unknown>, read: n.read, createdAt: n.createdAt.toISOString() }));
}

export async function markRead(userId: string) {
  await prisma.notification.updateMany({ where: { userId, read: false }, data: { read: true } });
}
