/** Every CalledClient route (see packages/core/src/client.ts) + /health + /v1/share/:positionId. */
import { ELYSIUM, type DepositInfo } from "@called/core";
import { audit, prisma, serializable, toNum, type Prisma } from "@called/db";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { issueNonce, login, logout, requireAdmin, requireUser, resolveAuth } from "../auth";
import type { Ctx } from "../context";
import { CalledError, err } from "../lib/errors";
import { entryDto, marketDto } from "../lib/map";
import { S, parse } from "../schemas";
import * as betting from "../services/betting";
import { listBurns } from "../services/burns";
import { paperFaucet } from "../services/deposits";
import { adminSetMarket, getMarketOr404 } from "../services/markets";
import * as social from "../services/social";
import { adminOverview, getStats } from "../services/stats";
import { buildMe } from "../services/users";
import { adminWithdrawal, myWithdrawals, requestWithdrawal, setKillSwitch } from "../services/withdrawals";

const RL = {
  auth: { rateLimit: { max: 20, timeWindow: "1 minute" } },
  bets: { rateLimit: { max: 60, timeWindow: "1 minute" } },
  withdraw: { rateLimit: { max: 10, timeWindow: "1 minute" } },
  faucet: { rateLimit: { max: 10, timeWindow: "1 minute" } },
};

export async function registerRoutes(app: FastifyInstance, ctx: Ctx) {
  const ip = (req: FastifyRequest) => req.ip;

  app.get("/health", async () => {
    let db = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      db = true;
    } catch { /* db down */ }
    return { ok: db, db, paper: ctx.env.PAPER_MODE, source: ctx.env.MARKET_SOURCE, time: new Date(ctx.now()).toISOString() };
  });

  // ---------------------------------------------------------------- auth
  app.get("/v1/auth/nonce", { config: RL.auth }, async () => {
    return { nonce: await issueNonce(ctx) };
  });
  app.post("/v1/auth/verify", { config: RL.auth }, async (req, reply) => {
    const b = parse(S.verify, req.body);
    const { user, token } = await login(ctx, req, reply, b.message, b.signature);
    reply.header("x-session-token", token);
    return { ...(await buildMe(prisma, user.id)), token };
  });
  app.post("/v1/auth/logout", async (req, reply) => {
    await logout(ctx, req, reply);
    return reply.status(204).send();
  });
  app.get("/v1/me", async (req) => {
    const a = await resolveAuth(ctx, req);
    return a ? buildMe(prisma, a.userId) : null;
  });

  // ---------------------------------------------------------------- markets
  app.get("/v1/markets", async (req) => {
    const q = parse(S.marketsQuery, req.query);
    const a = await resolveAuth(ctx, req);
    const where: Prisma.MarketWhereInput = {};
    if (a?.role !== "ADMIN") where.curated = true;
    if (q.category) where.category = q.category;
    if (q.q) where.question = { contains: q.q, mode: "insensitive" };
    if (q.status && q.status !== "ALL") where.status = q.status;
    else if (!q.status) where.status = { in: ["OPEN", "PAUSED"] };
    const rows = await prisma.market.findMany({ where, orderBy: { closesAt: "asc" }, take: 500 });
    return rows.map(marketDto);
  });
  app.get("/v1/markets/:id", async (req) => {
    const { id } = parse(S.idParam, req.params);
    const m = await getMarketOr404(prisma, id);
    const a = await resolveAuth(ctx, req);
    if (!m.curated && a?.role !== "ADMIN") throw err.notFound("Market");
    return marketDto(m);
  });

  // ---------------------------------------------------------------- betting
  app.post("/v1/quote", async (req) => {
    const b = parse(S.quote, req.body);
    const a = await resolveAuth(ctx, req);
    return betting.quote(ctx, a?.userId ?? null, b);
  });
  app.post("/v1/bets", { config: RL.bets }, async (req) => {
    const a = await requireUser(ctx, req);
    return betting.placeBet(ctx, a.userId, parse(S.placeBet, req.body), ip(req));
  });
  app.post("/v1/bets/:id/cashout-quote", async (req) => {
    const a = await requireUser(ctx, req);
    const { id } = parse(S.idParam, req.params);
    return betting.cashoutQuote(ctx, a.userId, id);
  });
  app.post("/v1/bets/:id/cashout", { config: RL.bets }, async (req) => {
    const a = await requireUser(ctx, req);
    const { id } = parse(S.idParam, req.params);
    const b = parse(S.cashout, req.body);
    return betting.cashout(ctx, a.userId, { positionId: id, ...b }, ip(req));
  });
  app.get("/v1/bets", async (req) => {
    const a = await requireUser(ctx, req);
    return betting.myBets(a.userId, parse(S.betsQuery, req.query).status);
  });

  // ---------------------------------------------------------------- parlays
  app.post("/v1/parlays/quote", async (req) => {
    const a = await resolveAuth(ctx, req);
    return betting.quoteParlayFor(ctx, a?.userId ?? null, parse(S.quoteParlay, req.body));
  });
  app.post("/v1/parlays", { config: RL.bets }, async (req) => {
    const a = await requireUser(ctx, req);
    return betting.placeParlay(ctx, a.userId, parse(S.placeParlay, req.body), ip(req));
  });
  app.get("/v1/parlays", async (req) => {
    const a = await requireUser(ctx, req);
    return betting.myParlays(a.userId);
  });

  // ---------------------------------------------------------------- social
  app.get("/v1/leaderboard", async (req) => social.leaderboard(parse(S.limitQuery, req.query).limit ?? 20));
  app.get("/v1/feed", async (req) => social.feed(parse(S.limitQuery, req.query).limit ?? 30));
  app.post("/v1/follow/:userId", async (req, reply) => {
    const a = await requireUser(ctx, req);
    await social.follow(a.userId, parse(S.userIdParam, req.params).userId);
    return reply.status(204).send();
  });
  app.delete("/v1/follow/:userId", async (req, reply) => {
    const a = await requireUser(ctx, req);
    await social.unfollow(a.userId, parse(S.userIdParam, req.params).userId);
    return reply.status(204).send();
  });
  app.get("/v1/following", async (req) => social.following((await requireUser(ctx, req)).userId));
  app.get("/v1/notifications", async (req) => social.notifications((await requireUser(ctx, req)).userId));
  app.post("/v1/notifications/read", async (req, reply) => {
    await social.markRead((await requireUser(ctx, req)).userId);
    return reply.status(204).send();
  });

  // ---------------------------------------------------------------- wallet
  app.get("/v1/wallet/deposit-info", async (req): Promise<DepositInfo> => {
    const a = await requireUser(ctx, req);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: a.userId } });
    return {
      companyWallet: ctx.env.COMPANY_WALLET_ADDRESS ?? "",
      usdc: ctx.env.USDC_ADDRESS || ELYSIUM.usdc,
      chainId: ctx.env.CHAIN_ID,
      confirmations: ctx.env.DEPOSIT_CONFIRMATIONS,
      memoNonce: u.depositNonce % 1000,
      paper: ctx.env.PAPER_MODE,
    };
  });
  app.get("/v1/wallet/ledger", async (req) => {
    const a = await requireUser(ctx, req);
    const prefix = `user:${a.userId}:`;
    const entries = await prisma.ledgerEntry.findMany({
      where: { lines: { some: { account: { startsWith: prefix } } } },
      include: { lines: true },
      orderBy: { createdAt: "desc" },
      take: 300,
    });
    return entries.map((e) => entryDto(e, (acc) => acc.startsWith(prefix)));
  });
  app.post("/v1/wallet/withdraw", { config: RL.withdraw }, async (req) => {
    const a = await requireUser(ctx, req);
    return requestWithdrawal(ctx, a.userId, parse(S.withdraw, req.body), ip(req));
  });
  app.get("/v1/wallet/withdrawals", async (req) => myWithdrawals((await requireUser(ctx, req)).userId));
  app.post("/v1/wallet/paper-faucet", { config: RL.faucet }, async (req) => {
    const a = await requireUser(ctx, req);
    return paperFaucet(ctx, a.userId, parse(S.faucet, req.body).amount, ip(req));
  });

  // ---------------------------------------------------------------- token & stats
  app.get("/v1/stats", async () => getStats(ctx));
  app.get("/v1/burns", async () => listBurns());
  const stakeChange = (sign: 1 | -1) => async (req: FastifyRequest) => {
    const a = await requireUser(ctx, req);
    const { amount } = parse(S.stake, req.body);
    if (!ctx.env.PAPER_MODE) throw new CalledError("STAKING_ONCHAIN", "Staking is recorded from the on-chain staking contract in live mode", 501);
    await serializable(async (tx) => {
      const u = await tx.user.findUniqueOrThrow({ where: { id: a.userId } });
      const next = toNum(u.stakedTokens) + sign * amount;
      if (next < 0) throw err.bad("INSUFFICIENT_STAKE", "Cannot unstake more than staked");
      await tx.user.update({ where: { id: a.userId }, data: { stakedTokens: BigInt(next) } });
      await audit(tx, { actor: a.userId, action: sign > 0 ? "token.stake" : "token.unstake", meta: { amount, paper: true }, ip: req.ip });
    });
    return buildMe(prisma, a.userId);
  };
  app.post("/v1/token/stake", stakeChange(1));
  app.post("/v1/token/unstake", stakeChange(-1));

  // ---------------------------------------------------------------- share card
  app.get("/v1/share/:positionId", async (req) => {
    const { positionId } = parse(S.positionIdParam, req.params);
    const p = await prisma.position.findUnique({ where: { id: positionId }, include: { market: true, user: true } });
    if (!p || p.status !== "WON") throw err.notFound("Winning position");
    const multiple = Math.round((toNum(p.payout) / toNum(p.stake)) * 100) / 100;
    const text = `I called it: ${p.side} on "${p.market.question}" — ${multiple}x on Resolved Markets`;
    return {
      positionId: p.id,
      market: { id: p.market.id, question: p.market.question, category: p.market.category, imageEmoji: p.market.imageEmoji },
      side: p.side,
      multiple,
      payout: p.private ? null : toNum(p.payout),
      stake: p.private ? null : toNum(p.stake),
      user: p.private ? null : { id: p.user.id, address: p.user.address, displayName: p.user.displayName },
      settledAt: p.settledAt?.toISOString() ?? null,
      shareText: text,
      xIntentUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`,
    };
  });

  // ---------------------------------------------------------------- admin
  app.get("/v1/admin/overview", async (req) => {
    await requireAdmin(ctx, req);
    return adminOverview(ctx);
  });
  app.post("/v1/admin/markets/:id", async (req) => {
    const a = await requireAdmin(ctx, req);
    const { id } = parse(S.idParam, req.params);
    return marketDto(await adminSetMarket(ctx, a.userId, id, parse(S.adminMarket, req.body), ip(req)));
  });
  app.post("/v1/admin/withdrawals/:id/:action", async (req) => {
    const a = await requireAdmin(ctx, req);
    const { id, action } = parse(S.adminWithdrawalParam, req.params);
    return adminWithdrawal(a.userId, id, action, ip(req));
  });
  app.post("/v1/admin/killswitch", async (req, reply) => {
    const a = await requireAdmin(ctx, req);
    await setKillSwitch(a.userId, parse(S.killswitch, req.body).on, ip(req));
    return reply.status(204).send();
  });
}
