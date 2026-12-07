/**
 * SIWE (EIP-4361) auth. Messages are parsed/validated with `siwe` (domain, uri, chainId 99901, nonce, time bounds);
 * the signature is verified with viem against the exact signed text (EOA ecrecover, falling back to
 * EIP-1271/6492 via RPC for contract wallets). Sessions: random token → httpOnly cookie AND bearer token;
 * only an HMAC of the token is stored.
 */
import { createHmac, randomBytes } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { SiweMessage, generateNonce } from "siwe";
import { verifyMessage, type Address, type Hex } from "viem";
import { audit, prisma } from "@called/db";
import type { Ctx } from "./context";
import { corsOrigins, type Env } from "./env";
import { CalledError, err } from "./lib/errors";
import { findOrCreateUser } from "./services/users";

export const SESSION_COOKIE = "called_session";
const NONCE_TTL_MS = 10 * 60 * 1000;
const MAX_MESSAGE_AGE_MS = 15 * 60 * 1000;

export interface AuthInfo { userId: string; role: "USER" | "ADMIN"; sessionId: string }

declare module "fastify" {
  interface FastifyRequest { auth?: AuthInfo | null }
}

export const hashToken = (env: Env, token: string) => createHmac("sha256", env.SESSION_SECRET).update(token).digest("hex");

export async function issueNonce(ctx: Ctx): Promise<string> {
  const nonce = generateNonce();
  await prisma.siweNonce.create({ data: { nonce, expiresAt: new Date(ctx.now() + NONCE_TTL_MS) } });
  // opportunistic cleanup
  if (Math.random() < 0.05) await prisma.siweNonce.deleteMany({ where: { expiresAt: { lt: new Date(ctx.now() - NONCE_TTL_MS) } } }).catch(() => undefined);
  return nonce;
}

export function allowedSiweDomains(env: Env): Set<string> {
  const s = new Set<string>();
  for (const o of corsOrigins(env)) {
    try { s.add(new URL(o).host); } catch { /* ignore */ }
  }
  for (const d of (env.SIWE_DOMAINS ?? "").split(",").map((x) => x.trim()).filter(Boolean)) s.add(d);
  return s;
}

const bad = (message: string) => new CalledError("BAD_SIWE", message, 401);

export async function verifySiwe(ctx: Ctx, message: string, signature: string): Promise<{ address: string }> {
  let msg: SiweMessage;
  try {
    msg = new SiweMessage(message);
  } catch {
    throw bad("Malformed SIWE message");
  }
  const env = ctx.env;
  const domains = allowedSiweDomains(env);
  if (!domains.has(msg.domain)) throw bad(`Domain ${msg.domain} not allowed`);
  let uriHost: string;
  try { uriHost = new URL(msg.uri).host; } catch { throw bad("Bad URI"); }
  if (!domains.has(uriHost)) throw bad("URI not allowed");
  if (msg.version !== "1") throw bad("Unsupported SIWE version");
  if (Number(msg.chainId) !== env.CHAIN_ID) throw bad(`Wrong chain: sign in on chainId ${env.CHAIN_ID}`);
  const now = ctx.now();
  if (msg.expirationTime && Date.parse(msg.expirationTime) <= now) throw bad("Message expired");
  if (msg.notBefore && Date.parse(msg.notBefore) > now) throw bad("Message not yet valid");
  if (!msg.issuedAt || Math.abs(now - Date.parse(msg.issuedAt)) > MAX_MESSAGE_AGE_MS) throw bad("Message too old");

  // single-use nonce (consumed even if the signature turns out invalid)
  const used = await prisma.siweNonce.updateMany({ where: { nonce: msg.nonce, used: false, expiresAt: { gt: new Date(now) } }, data: { used: true } });
  if (used.count !== 1) throw bad("Invalid or expired nonce");

  let ok = false;
  try {
    ok = await verifyMessage({ address: msg.address as Address, message, signature: signature as Hex });
  } catch {
    ok = false;
  }
  if (!ok && !env.PAPER_MODE) {
    try { ok = await ctx.chain().verifyMessage({ address: msg.address as Address, message, signature: signature as Hex }); } catch { ok = false; }
  }
  if (!ok) throw bad("Invalid signature");
  return { address: msg.address.toLowerCase() };
}

export async function createSession(ctx: Ctx, userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(ctx.now() + ctx.env.SESSION_TTL_HOURS * 3600 * 1000);
  await prisma.session.create({ data: { id: hashToken(ctx.env, token), userId, expiresAt } });
  return { token, expiresAt };
}

export function setSessionCookie(ctx: Ctx, reply: FastifyReply, token: string, expiresAt: Date) {
  const prod = ctx.env.NODE_ENV === "production";
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: prod,
    sameSite: prod ? "none" : "lax", // web (Vercel) and api (Railway) are cross-site in prod
    path: "/",
    expires: expiresAt,
  });
}

export async function login(ctx: Ctx, req: FastifyRequest, reply: FastifyReply, message: string, signature: string) {
  const { address } = await verifySiwe(ctx, message, signature);
  const user = await findOrCreateUser(ctx.env, address);
  const { token, expiresAt } = await createSession(ctx, user.id);
  setSessionCookie(ctx, reply, token, expiresAt);
  await audit(prisma, { actor: user.id, action: "auth.login", target: address, ip: req.ip });
  return { user, token };
}

function tokenFrom(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  if (h && h.toLowerCase().startsWith("bearer ")) return h.slice(7).trim() || null;
  const c = req.cookies?.[SESSION_COOKIE];
  return c || null;
}

export async function resolveAuth(ctx: Ctx, req: FastifyRequest): Promise<AuthInfo | null> {
  if (req.auth !== undefined) return req.auth;
  const token = tokenFrom(req);
  if (!token) return (req.auth = null);
  const s = await prisma.session.findUnique({ where: { id: hashToken(ctx.env, token) }, include: { user: { select: { id: true, role: true } } } });
  if (!s || s.expiresAt.getTime() <= ctx.now()) return (req.auth = null);
  return (req.auth = { userId: s.user.id, role: s.user.role, sessionId: s.id });
}

export async function logout(ctx: Ctx, req: FastifyRequest, reply: FastifyReply) {
  const a = await resolveAuth(ctx, req);
  if (a) {
    await prisma.session.deleteMany({ where: { id: a.sessionId } });
    await audit(prisma, { actor: a.userId, action: "auth.logout", ip: req.ip });
  }
  reply.clearCookie(SESSION_COOKIE, { path: "/" });
}

export async function requireUser(ctx: Ctx, req: FastifyRequest): Promise<AuthInfo> {
  const a = await resolveAuth(ctx, req);
  if (!a) throw err.unauth();
  return a;
}

export async function requireAdmin(ctx: Ctx, req: FastifyRequest): Promise<AuthInfo> {
  const a = await requireUser(ctx, req);
  if (a.role !== "ADMIN") throw err.forbidden("Admin only");
  return a;
}
