/**
 * Full-flow e2e in PAPER_MODE, no Docker: PGlite over the PG wire protocol → `prisma migrate deploy` →
 * Fastify app on a real port → everything through HTTP (plus worker services called directly, as the worker would).
 *   pnpm e2e
 */
import { exec } from "node:child_process";
import { promisify } from "node:util";
import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MICRO, PaperSource, LIMITS, quoteBet, splitFee, type Market, type Position } from "@called/core";
import { SiweMessage } from "siwe";
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { startPg } from "./pg";

const here = dirname(fileURLToPath(import.meta.url));
const dbDir = resolve(here, "../../packages/db");

type Row = { step: string; ok: boolean; detail: string };
const rows: Row[] = [];
function check(step: string, ok: boolean, detail = "") {
  rows.push({ step, ok, detail });
  console.log(`${ok ? "  PASS" : "  FAIL"}  ${step}${detail ? `  (${detail})` : ""}`);
}
async function section<T>(step: string, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    check(step, false, `threw: ${(e as Error).message}`);
    return undefined;
  }
}

function freePort(): Promise<number> {
  return new Promise((res, rej) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => res(p));
    });
    s.on("error", rej);
  });
}

const usd = (n: number) => Math.round(n * MICRO);

async function main() {
  const t0 = Date.now();
  console.log("CALLED e2e — booting PGlite…");
  const pg = await startPg({ port: await freePort() });
  process.env.DATABASE_URL = pg.url;
  // async: PGlite runs in this process, a sync exec would block its event loop
  await promisify(exec)("npx prisma migrate deploy", { cwd: dbDir, env: { ...process.env, DATABASE_URL: pg.url } });
  check("prisma migrate deploy on PGlite", true);

  // imports that touch Prisma/env only after DATABASE_URL is set
  const db = await import("@called/db");
  const { prisma } = db;
  const { loadEnv } = await import("../src/env");
  const { createContext, buildSources } = await import("../src/context");
  const { buildApp } = await import("../src/app");
  const markets = await import("../src/services/markets");
  const deposits = await import("../src/services/deposits");
  const hedging = await import("../src/services/hedging");
  const settlement = await import("../src/services/settlement");
  const burns = await import("../src/services/burns");
  const withdrawals = await import("../src/services/withdrawals");

  const adminAcct = privateKeyToAccount(generatePrivateKey());
  const company = privateKeyToAccount(generatePrivateKey()).address;
  const env = loadEnv({
    NODE_ENV: "test",
    DATABASE_URL: pg.url,
    REDIS_URL: "",
    PAPER_MODE: "true",
    MARKET_SOURCE: "paper",
    CORS_ORIGINS: "http://localhost:3000",
    ADMIN_ADDRESSES: adminAcct.address,
    COMPANY_WALLET_ADDRESS: company,
    COMPANY_WALLET_PRIVATE_KEY: "",
    HL_PRIVATE_KEY: "",
    HL_ACCOUNT_ADDRESS: "",
    TOKEN_ADDRESS: "",
    BURN_POOL_KEY: "",
    DEPOSIT_CONFIRMATIONS: "3",
    BURN_THRESHOLD_USDC: "0.01",
    SESSION_SECRET: randomBytes(24).toString("hex"),
    LOG_LEVEL: "warn",
  });

  let offset = 0;
  const now = () => Date.now() + offset;
  const paper = new PaperSource({ now });
  const quiet = { info() {}, warn() {}, error: (o: unknown, m?: string) => console.error("[app error]", m, o) };
  const fakeChain = { readContract: async () => 1_234_000_000n } as never; // company wallet USDC balanceOf stub
  const ctx = await createContext(env, { now, sources: buildSources(env, { paper, now }), log: quiet, chain: () => fakeChain });
  const { app } = await buildApp({ ctx, logger: false, wsIntervalMs: 300 });
  const port = await freePort();
  await app.listen({ port, host: "127.0.0.1" });
  const base = `http://127.0.0.1:${port}`;

  async function http<T = any>(method: string, path: string, body?: unknown, token?: string, extra: Record<string, string> = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as T, headers: res.headers };
  }

  async function siweLogin(acct: PrivateKeyAccount) {
    const { body } = await http<{ nonce: string }>("GET", "/v1/auth/nonce");
    const msg = new SiweMessage({
      domain: "localhost:3000",
      address: acct.address,
      statement: "Sign in to CALLED",
      uri: "http://localhost:3000",
      version: "1",
      chainId: 99901,
      nonce: body.nonce,
      issuedAt: new Date().toISOString(),
    }).prepareMessage();
    const signature = await acct.signMessage({ message: msg });
    const r = await http("POST", "/v1/auth/verify", { message: msg, signature });
    return { ...r, msg, signature };
  }

  try {
    // ------------------------------------------------------------ health + markets
    const h = await http("GET", "/health");
    check("GET /health", h.status === 200 && h.body.ok === true);
    const sync = await markets.syncMarkets(ctx);
    check("market sync (PaperSource → Market upsert)", sync.created >= 10, `${sync.created} markets`);
    const pr = await markets.refreshPrices(ctx);
    check("price refresh", pr.updated >= 10, `${pr.updated} prices`);
    const list = await http<Market[]>("GET", "/v1/markets");
    check("GET /v1/markets", list.status === 200 && list.body.length >= 10, `${list.body.length} open`);

    // ------------------------------------------------------------ SIWE
    const alice = privateKeyToAccount(generatePrivateKey());
    const bob = privateKeyToAccount(generatePrivateKey());
    const la = await siweLogin(alice);
    const A = la.body.token as string;
    check("SIWE login (real signature, chainId 99901)", la.status === 200 && !!A && la.body.address === alice.address.toLowerCase(), `depositNonce ${la.body.depositNonce}`);
    check("session cookie set (httpOnly)", /called_session=.*HttpOnly/i.test(la.headers.get("set-cookie") ?? ""));
    const replay = await http("POST", "/v1/auth/verify", { message: la.msg, signature: la.signature });
    check("SIWE nonce replay rejected", replay.status === 401 && replay.body.error?.code === "BAD_SIWE");
    const cookie = (la.headers.get("set-cookie") ?? "").split(";")[0]!;
    const meCookie = await http("GET", "/v1/me", undefined, undefined, { cookie });
    check("GET /v1/me via cookie", meCookie.body?.id === la.body.id);
    const lb = await siweLogin(bob);
    const B = lb.body.token as string;
    const ladm = await siweLogin(adminAcct);
    const ADM = ladm.body.token as string;
    check("admin role from ADMIN_ADDRESSES", ladm.body.role === "ADMIN" && la.body.role === "USER");
    const aliceId = la.body.id as string;
    const bobId = lb.body.id as string;

    // ------------------------------------------------------------ deposits
    await section("deposit watcher", async () => {
      const txA = `0x${randomBytes(32).toString("hex")}`;
      const log = { txHash: txA, logIndex: 0, from: alice.address, to: company, value: BigInt(usd(1000)), blockNumber: 100n };
      const rec = await deposits.recordTransfers(ctx, [log]);
      const dup = await deposits.recordTransfers(ctx, [log]);
      check("deposit log stored once (idempotent)", rec === 1 && dup === 0);
      const early = await deposits.creditConfirmed(ctx, 101n); // 2 confs < 3
      check("not credited before DEPOSIT_CONFIRMATIONS", early.credited === 0);
      const ok = await deposits.creditConfirmed(ctx, 102n);
      const me = await http("GET", "/v1/me", undefined, A);
      check("deposit credited by sender address", ok.credited === 1 && me.body.balances.available === usd(1000), `available ${me.body.balances.available / MICRO}`);
      const bobNonce = lb.body.depositNonce as number;
      const stranger = privateKeyToAccount(generatePrivateKey()).address;
      const amtB = BigInt(usd(500)) + BigInt(bobNonce % 1000);
      await deposits.recordTransfers(ctx, [
        { txHash: `0x${randomBytes(32).toString("hex")}`, logIndex: 1, from: stranger, to: company, value: amtB, blockNumber: 103n },
        { txHash: `0x${randomBytes(32).toString("hex")}`, logIndex: 2, from: stranger, to: company, value: BigInt(usd(7)), blockNumber: 103n },
        { txHash: `0x${randomBytes(32).toString("hex")}`, logIndex: 3, from: stranger, to: stranger, value: BigInt(usd(9)), blockNumber: 103n },
      ]);
      const r2 = await deposits.creditConfirmed(ctx, 110n);
      const meB = await http("GET", "/v1/me", undefined, B);
      check("deposit matched by amount nonce", meB.body.balances.available === Number(amtB), `bob ${meB.body.balances.available}`);
      check("unmatched deposit flagged UNMATCHED; foreign transfer ignored", r2.unmatched === 1 && (await prisma.deposit.count()) === 3);
      const di = await http("GET", "/v1/wallet/deposit-info", undefined, A);
      check("GET /v1/wallet/deposit-info", di.body.companyWallet === company && di.body.chainId === 99901 && di.body.paper === true);
      const fau = await http("POST", "/v1/wallet/paper-faucet", { amount: usd(100) }, B);
      check("paper faucet credit", fau.status === 200 && fau.body.balances.available === Number(amtB) + usd(100));
    });

    // ------------------------------------------------------------ pick markets
    const all = (await prisma.market.findMany({ where: { status: "OPEN" }, orderBy: { closesAt: "asc" } })).filter((m) => m.closesAt.getTime() > Date.now() + LIMITS.CASHOUT_CUTOFF_MS + 120_000);
    const playable = all.filter((m) => paper.outcomeOf(m.sourceId) !== "VOID");
    const [M, M2, M3, M4] = playable;
    if (!M || !M2 || !M3 || !M4) throw new Error("not enough playable paper markets");
    const W = paper.outcomeOf(M.sourceId) as "YES" | "NO";

    // ------------------------------------------------------------ follow + bets
    const f = await http("POST", `/v1/follow/${aliceId}`, undefined, B);
    check("bob follows alice", f.status === 204);
    let pos: Position | undefined;
    await section("bets", async () => {
      const q = await http("POST", "/v1/quote", { marketId: M.id, side: W, stake: usd(100) }, A);
      const mrow = await prisma.market.findUniqueOrThrow({ where: { id: M.id } });
      const local = quoteBet({ market: { ...(list.body.find((x) => x.id === M.id) as Market), yesPrice: mrow.yesPrice, status: "OPEN" }, side: W, stake: usd(100), now: now() });
      check("quote matches core quoteBet", q.status === 200 && q.body.price === local.price && q.body.fee === local.fee && q.body.payout === local.payout, `price ${q.body.price} fee ${q.body.fee}`);
      const key = `bet-${randomUUID()}`;
      const r1 = await http<Position>("POST", "/v1/bets", { marketId: M.id, side: W, stake: usd(100), maxPrice: q.body.price + 0.01, idempotencyKey: key }, A);
      const r2 = await http<Position>("POST", "/v1/bets", { marketId: M.id, side: W, stake: usd(100), maxPrice: q.body.price + 0.01, idempotencyKey: key }, A);
      pos = r1.body;
      check("place bet (instant fill)", r1.status === 200 && r1.body.status === "OPEN" && r1.body.price === q.body.price, `${W} @ ${r1.body.price}`);
      check("idempotency replay returns same position", r2.status === 200 && r2.body.id === r1.body.id && (await prisma.position.count({ where: { userId: aliceId } })) === 1);
      const me = await http("GET", "/v1/me", undefined, A);
      check("balance debited from ledger", me.body.balances.available === usd(900) && me.body.balances.locked === usd(100) - r1.body.fee);
      const slip = await http("POST", "/v1/bets", { marketId: M.id, side: W, stake: usd(10), maxPrice: 0.01, idempotencyKey: `bet-${randomUUID()}` }, A);
      check("maxPrice slippage guard", slip.status === 409 && slip.body.error.code === "SLIPPAGE");
      const broke = await http("POST", "/v1/bets", { marketId: M.id, side: W, stake: usd(5000), idempotencyKey: `bet-${randomUUID()}` }, A);
      check("insufficient funds rejected", broke.status === 400 && broke.body.error.code === "INSUFFICIENT_FUNDS");
      const notifs = await http<any[]>("GET", "/v1/notifications", undefined, B);
      check("COPY_BET notification to follower", notifs.body.some((n) => n.kind === "COPY_BET" && n.payload.positionId === r1.body.id));
      const copy = await http<Position>("POST", "/v1/bets", { marketId: M.id, side: W, stake: usd(20), copiedFromUserId: aliceId, idempotencyKey: `copy-${randomUUID()}` }, B);
      check("one-tap copy bet", copy.status === 200 && copy.body.copiedFromUserId === aliceId);
      const priv = await http<Position>("POST", "/v1/bets", { marketId: M3.id, side: paper.outcomeOf(M3.sourceId), stake: usd(5), private: true, idempotencyKey: `priv-${randomUUID()}` }, A);
      const feed = await http<any[]>("GET", "/v1/feed");
      const fi = feed.body.find((x) => x.id === priv.body.id);
      check("private bet shown as Anonymous in feed", !!fi && fi.user === null && fi.stake === null);
      const notifs2 = await http<any[]>("GET", "/v1/notifications", undefined, B);
      check("no COPY_BET for private bet", !notifs2.body.some((n) => n.payload.positionId === priv.body.id));
      // paused market
      const pause = await http("POST", `/v1/admin/markets/${M4.id}`, { status: "PAUSED" }, ADM);
      const onPaused = await http("POST", "/v1/bets", { marketId: M4.id, side: "YES", stake: usd(5), idempotencyKey: `p-${randomUUID()}` }, A);
      await http("POST", `/v1/admin/markets/${M4.id}`, { status: "OPEN" }, ADM);
      check("admin pause blocks betting (MARKET_NOT_OPEN)", pause.status === 200 && onPaused.status === 400 && onPaused.body.error.code === "MARKET_NOT_OPEN");
    });

    // ------------------------------------------------------------ parlay
    let parlayId: string | undefined;
    await section("parlay", async () => {
      const legs = [
        { marketId: M3.id, side: paper.outcomeOf(M3.sourceId) as "YES" | "NO" },
        { marketId: M4.id, side: paper.outcomeOf(M4.sourceId) as "YES" | "NO" },
      ];
      const pq = await http("POST", "/v1/parlays/quote", { legs, stake: usd(10) }, A);
      const key = `parlay-${randomUUID()}`;
      const p1 = await http("POST", "/v1/parlays", { legs, stake: usd(10), idempotencyKey: key }, A);
      const p2 = await http("POST", "/v1/parlays", { legs, stake: usd(10), idempotencyKey: key }, A);
      parlayId = p1.body.id;
      check("parlay quote + place (2 legs)", pq.status === 200 && p1.status === 200 && p1.body.potentialPayout === pq.body.potentialPayout && p1.body.fee === Math.floor(usd(10) * 0.02), `x${pq.body.multiple.toFixed(2)}`);
      check("parlay idempotency replay", p2.body.id === p1.body.id);
      const badLegs = await http("POST", "/v1/parlays", { legs: [legs[0]], stake: usd(10), idempotencyKey: `parlay-${randomUUID()}` }, A);
      check("parlay validation (min legs)", badLegs.status === 400 && badLegs.body.error.code === "VALIDATION");
    });

    // ------------------------------------------------------------ cashout
    await section("cashout", async () => {
      const b = await http<Position>("POST", "/v1/bets", { marketId: M2.id, side: "YES", stake: usd(20), idempotencyKey: `co-${randomUUID()}` }, A);
      const cq = await http("POST", `/v1/bets/${b.body.id}/cashout-quote`, {}, A);
      const key = `cash-${randomUUID()}`;
      const c1 = await http<Position>("POST", `/v1/bets/${b.body.id}/cashout`, { minNet: cq.body.net, idempotencyKey: key }, A);
      const c2 = await http<Position>("POST", `/v1/bets/${b.body.id}/cashout`, { minNet: cq.body.net, idempotencyKey: key }, A);
      check("cash-out at bid", cq.body.allowed === true && c1.status === 200 && c1.body.status === "CASHED_OUT" && c1.body.payout === cq.body.net, `net ${cq.body.net / MICRO}`);
      check("cash-out idempotency replay", c2.status === 200 && c2.body.id === c1.body.id && (await prisma.ledgerEntry.count({ where: { kind: "CASHOUT" } })) === 1);
      const again = await http("POST", `/v1/bets/${b.body.id}/cashout`, { idempotencyKey: `cash-${randomUUID()}` }, A);
      check("double cash-out rejected", again.status === 409);
    });

    // ------------------------------------------------------------ hedger
    await section("hedger", async () => {
      const r = await hedging.runHedger(ctx);
      const hs = await prisma.hedge.findMany();
      const hedgeEntries = await prisma.ledgerEntry.count({ where: { kind: "HEDGE" } });
      check("hedger paper fill recorded", r.filled >= 1 && hs.every((x) => x.status === "FILLED" && x.txRef?.startsWith("paper-")) && hedgeEntries === r.filled, `${r.filled} hedges`);
      const r2 = await hedging.runHedger(ctx);
      check("hedger idempotent (no re-hedge when flat)", r2.orders === 0);
    });

    // ------------------------------------------------------------ settlement
    await section("settlement", async () => {
      const latest = Math.max(M.closesAt.getTime(), M3.closesAt.getTime(), M4.closesAt.getTime());
      offset = latest - Date.now() + 60_000; // jump past close + resolution delay
      const s = await settlement.runSettlement(ctx);
      const p = await prisma.position.findUniqueOrThrow({ where: { id: pos!.id } });
      check("market closed + resolved from source", s.closed >= 3 && s.resolved >= 3, `closed ${s.closed}, resolved ${s.resolved}, voided ${s.voided}`);
      const expected = Math.floor(pos!.shares * MICRO);
      check("winner paid in ledger", p.status === "WON" && Number(p.payout) === expected, `payout ${expected / MICRO}`);
      const me = await http("GET", "/v1/me", undefined, A);
      check("streak increments", me.body.streak >= 1, `streak ${me.body.streak}`);
      const n = await http<any[]>("GET", "/v1/notifications", undefined, A);
      check("WIN notification", n.body.some((x) => x.kind === "WIN" && x.payload.positionId === pos!.id));
      const par = await prisma.parlay.findUniqueOrThrow({ where: { id: parlayId! } });
      check("parlay settled", par.status === "WON" && Number(par.payout) === Number(par.potentialPayout), par.status);
      const again = await settlement.runSettlement(ctx);
      check("settlement idempotent", again.positions === 0 && again.parlays === 0 && again.hedges === 0);
      const hedgeBal = await prisma.ledgerLine.aggregate({ where: { account: "house:hedge", entry: { ref: { in: (await prisma.hedge.findMany({ where: { market: { status: { in: ["RESOLVED", "VOID"] } } }, select: { id: true } })).map((h) => h.id) } } }, _sum: { amount: true } });
      check("hedges on settled markets unwound (house:hedge → 0)", s.hedges >= 1 && Number(hedgeBal._sum.amount ?? 0) === 0, `${s.hedges} hedges settled`);
      const share = await http("GET", `/v1/share/${pos!.id}`);
      check("share card for won position", share.status === 200 && share.body.multiple > 1 && share.body.xIntentUrl.includes("twitter.com/intent"), `${share.body.multiple}x`);
      const lb = await http<any[]>("GET", "/v1/leaderboard");
      check("leaderboard (private rows anonymous)", lb.status === 200 && lb.body.some((r) => r.user?.id === aliceId) && lb.body.every((r) => r.user === null || typeof r.user.address === "string"));
    });

    // ------------------------------------------------------------ fee split
    await section("fee split", async () => {
      const posFees = await prisma.position.findMany({ select: { fee: true } });
      const parFees = await prisma.parlay.findMany({ select: { fee: true } });
      const cashFees = await prisma.$queryRaw<{ s: bigint }[]>`SELECT amount AS s FROM "LedgerLine" l JOIN "LedgerEntry" e ON e.id=l."entryId" WHERE e.kind='CASHOUT' AND l.account='house:fees'`;
      const fees = [...posFees.map((x) => Number(x.fee)), ...parFees.map((x) => Number(x.fee)), ...cashFees.map((x) => Number(x.s))].filter((x) => x > 0);
      const exp = fees.reduce((a, f) => { const s = splitFee(f); return { burn: a.burn + s.burn, jp: a.jp + s.jackpotAndHolders, ops: a.ops + s.ops, total: a.total + f }; }, { burn: 0, jp: 0, ops: 0, total: 0 });
      const ov = await http("GET", "/v1/admin/overview", undefined, ADM);
      const fb = ov.body.fees;
      check("fee split = 50/30/20 of all fees", fb.total === exp.total && fb.burn === exp.burn && fb.jackpot === exp.jp && fb.ops === exp.ops, `fees ${exp.total} → ${exp.burn}/${exp.jp}/${exp.ops}`);
      check("house:fees fully split (balance 0)", (await db.accountBalance(prisma, "house:fees")) === 0);
      const forbidden = await http("GET", "/v1/admin/overview", undefined, A);
      check("admin routes role-gated", forbidden.status === 403 && forbidden.body.error.code === "FORBIDDEN");
    });

    // ------------------------------------------------------------ burn
    await section("burn", async () => {
      const before = await db.accountBalance(prisma, "pool:burn");
      const r = await burns.runBurn(ctx);
      const after = await db.accountBalance(prisma, "pool:burn");
      const list = await http<any[]>("GET", "/v1/burns");
      const stats = await http("GET", "/v1/stats");
      check("burn job consumes burn pool + records Burn", r.burned && before > 0 && after === 0 && list.body.length === 1 && list.body[0].paper === true && list.body[0].usdcAmount === before, `${before / MICRO} USDC → ${list.body[0]?.tokenAmount}`);
      check("stats burned total", BigInt(stats.body.totalBurnedTokens) > 0n && stats.body.burnPoolUsdc === 0);
    });

    // ------------------------------------------------------------ withdrawals
    await section("withdrawals", async () => {
      const key = `wd-${randomUUID()}`;
      const w1 = await http("POST", "/v1/wallet/withdraw", { toAddress: alice.address, amount: usd(50), idempotencyKey: key }, A);
      const w1b = await http("POST", "/v1/wallet/withdraw", { toAddress: alice.address, amount: usd(50), idempotencyKey: key }, A);
      check("withdrawal request APPROVED (below threshold)", w1.status === 200 && w1.body.status === "APPROVED" && w1b.body.id === w1.body.id);
      const pr1 = await withdrawals.processWithdrawals(ctx);
      const w1s = await prisma.withdrawal.findUniqueOrThrow({ where: { id: w1.body.id } });
      check("withdrawal job sends (paper tx)", pr1.sent === 1 && w1s.status === "SENT" && /^0x[0-9a-f]{64}$/.test(w1s.txHash ?? ""));
      const small = await http("POST", "/v1/wallet/withdraw", { toAddress: alice.address, amount: usd(1), idempotencyKey: `wd-${randomUUID()}` }, A);
      check("withdrawal min limit", small.status === 400 && small.body.error.code === "AMOUNT_TOO_SMALL");

      // large → admin approval
      await deposits.recordTransfers(ctx, [{ txHash: `0x${randomBytes(32).toString("hex")}`, logIndex: 0, from: alice.address, to: company, value: BigInt(usd(8000)), blockNumber: 200n }]);
      await deposits.creditConfirmed(ctx, 210n);
      const big = await http("POST", "/v1/wallet/withdraw", { toAddress: alice.address, amount: usd(3000), idempotencyKey: `wd-${randomUUID()}` }, A);
      const pr2 = await withdrawals.processWithdrawals(ctx);
      check("large withdrawal → NEEDS_APPROVAL (not sent)", big.body.status === "NEEDS_APPROVAL" && pr2.sent === 0);
      const nonAdmin = await http("POST", `/v1/admin/withdrawals/${big.body.id}/approve`, {}, A);
      const appr = await http("POST", `/v1/admin/withdrawals/${big.body.id}/approve`, {}, ADM);
      const pr3 = await withdrawals.processWithdrawals(ctx);
      const bigRow = await prisma.withdrawal.findUniqueOrThrow({ where: { id: big.body.id } });
      check("admin approval path → SENT", nonAdmin.status === 403 && appr.body.status === "APPROVED" && pr3.sent === 1 && bigRow.status === "SENT" && bigRow.approvedBy === ladm.body.id);

      const big2 = await http("POST", "/v1/wallet/withdraw", { toAddress: alice.address, amount: usd(3000), idempotencyKey: `wd-${randomUUID()}` }, A);
      const balBefore = (await http("GET", "/v1/me", undefined, A)).body.balances;
      const rej = await http("POST", `/v1/admin/withdrawals/${big2.body.id}/reject`, {}, ADM);
      const balAfter = (await http("GET", "/v1/me", undefined, A)).body.balances;
      check("admin reject refunds (L.withdrawReject)", rej.body.status === "REJECTED" && balAfter.available === balBefore.available + usd(3000) && balAfter.withdrawing === 0);

      // kill switch
      const pending = await http("POST", "/v1/wallet/withdraw", { toAddress: alice.address, amount: usd(10), idempotencyKey: `wd-${randomUUID()}` }, A);
      await http("POST", "/v1/admin/killswitch", { on: true }, ADM);
      const blocked = await http("POST", "/v1/wallet/withdraw", { toAddress: alice.address, amount: usd(10), idempotencyKey: `wd-${randomUUID()}` }, A);
      const pr4 = await withdrawals.processWithdrawals(ctx);
      check("kill switch blocks requests + sending", blocked.status === 503 && blocked.body.error.code === "WITHDRAWALS_PAUSED" && pr4.paused && pr4.sent === 0);
      await http("POST", "/v1/admin/killswitch", { on: false }, ADM);
      const pr5 = await withdrawals.processWithdrawals(ctx);
      check("kill switch off → queued withdrawal sent", pr5.sent === 1 && (await prisma.withdrawal.findUniqueOrThrow({ where: { id: pending.body.id } })).status === "SENT");
      const audits = await prisma.auditLog.groupBy({ by: ["action"], _count: true });
      const acts = new Set(audits.map((a) => a.action));
      check("audit log covers auth/bets/withdrawals/admin", ["auth.login", "bet.place", "withdraw.request", "withdraw.sent", "withdraw.approve", "admin.killswitch", "admin.market"].every((a) => acts.has(a)));
    });

    // ------------------------------------------------------------ validation, stats, ws
    await section("validation", async () => {
      const v = await http("POST", "/v1/bets", { marketId: M.id, side: "MAYBE", stake: 1.5, idempotencyKey: "x" }, A);
      check("zod validation → {error:{code,message}}", v.status === 400 && v.body.error.code === "VALIDATION" && typeof v.body.error.message === "string");
      const u = await http("POST", "/v1/bets", { marketId: M.id, side: "YES", stake: usd(5), idempotencyKey: `u-${randomUUID()}` });
      check("unauthenticated → 401", u.status === 401 && u.body.error.code === "UNAUTHORIZED");
      const nf = await http("GET", "/v1/nope");
      check("unknown route → 404 shape", nf.status === 404 && nf.body.error.code === "NOT_FOUND");
    });

    await section("stats", async () => {
      const s = await http("GET", "/v1/stats");
      const bals = await db.allBalances(prisma);
      const liab = Object.entries(bals).filter(([k]) => k.startsWith("user:")).reduce((a, [, v]) => a + v, 0);
      check("stats reserves vs liabilities", s.body.reserves.userLiabilities === liab && s.body.reserves.companyWalletUsdc === 1_234_000_000 && s.body.paper === true, `liabilities ${liab / MICRO} USDC`);
    });

    await section("websocket", async () => {
      const msg = await new Promise<any>((res, rej) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/ws`);
        const t = setTimeout(() => { ws.close(); rej(new Error("no ws message in 5s")); }, 5000);
        ws.onmessage = (ev) => {
          const m = JSON.parse(String(ev.data));
          if (m.type === "prices") { clearTimeout(t); ws.close(); res(m); }
        };
        ws.onerror = () => { clearTimeout(t); rej(new Error("ws error")); };
      });
      check("WS /v1/ws pushes prices", Array.isArray(msg.markets) && msg.markets.length > 0 && typeof msg.markets[0].yesPrice === "number");
    });

    // ------------------------------------------------------------ ledger invariants
    const sum = await db.ledgerGlobalSum(prisma);
    const unbalanced = await db.unbalancedEntries(prisma);
    const entries = await prisma.ledgerEntry.count();
    check("global ledger sum == 0", sum === 0, `${entries} entries`);
    check("every entry balanced", unbalanced.length === 0);
    const negUsers = Object.entries(await db.allBalances(prisma)).filter(([k, v]) => k.startsWith("user:") && v < 0);
    check("no negative user balances", negUsers.length === 0);
  } finally {
    await app.close();
    await db.disconnectPrisma();
    await pg.stop();
  }

  const failed = rows.filter((r) => !r.ok);
  const w = Math.max(...rows.map((r) => r.step.length));
  console.log(`\n${"=".repeat(w + 12)}\n  E2E RESULTS (${((Date.now() - t0) / 1000).toFixed(1)}s)\n${"=".repeat(w + 12)}`);
  for (const r of rows) console.log(`  ${r.ok ? "PASS" : "FAIL"} | ${r.step.padEnd(w)}`);
  console.log(`${"=".repeat(w + 12)}\n  ${rows.length - failed.length}/${rows.length} passed — ${failed.length ? "FAIL" : "PASS"}\n`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => {
  console.error("E2E crashed:", e);
  process.exit(1);
});
