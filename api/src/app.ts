import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import Fastify, { type FastifyInstance } from "fastify";
import { CalledError } from "@called/core";
import { createContext, type Ctx } from "./context";
import { corsOrigins, getEnv, type Env } from "./env";
import { registerRoutes } from "./routes/index";
import { registerWs } from "./routes/ws";

export const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'res.headers["set-cookie"]',
  "*.privateKey",
  "*.signature",
  "*.token",
  "*.HL_PRIVATE_KEY",
  "*.COMPANY_WALLET_PRIVATE_KEY",
  "*.SESSION_SECRET",
  "*.DATABASE_URL",
  "*.REDIS_URL",
];

export interface BuildAppOptions { env?: Env; ctx?: Ctx; logger?: boolean; wsIntervalMs?: number }

export async function buildApp(opts: BuildAppOptions = {}): Promise<{ app: FastifyInstance; ctx: Ctx }> {
  const env = opts.ctx?.env ?? opts.env ?? getEnv();
  const app = Fastify({
    logger:
      opts.logger === false
        ? false
        : { level: env.LOG_LEVEL, redact: { paths: REDACT_PATHS, censor: "[redacted]" } },
    trustProxy: true, // Railway / Vercel proxies
    bodyLimit: 64 * 1024,
  });
  const ctx = opts.ctx ?? (await createContext(env, { log: app.log }));

  const origins = corsOrigins(env);
  await app.register(cors, {
    origin: (origin, cb) => cb(null, !origin || origins.includes(origin) || origins.includes("*")),
    credentials: true,
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["content-type", "authorization", "idempotency-key"],
    exposedHeaders: ["x-session-token"],
  });
  await app.register(cookie, { secret: env.SESSION_SECRET });
  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: "1 minute",
    ...(env.REDIS_URL ? { redis: new (await import("ioredis")).Redis(env.REDIS_URL, { maxRetriesPerRequest: 1, connectTimeout: 2000 }) } : {}),
    errorResponseBuilder: (_req, c) => ({ statusCode: 429, code: "RATE_LIMITED", message: `Too many requests, retry in ${Math.ceil(c.ttl / 1000)}s` }),
  });
  await app.register(websocket);

  app.setErrorHandler((error: Error & { statusCode?: number; code?: string; validation?: unknown }, req, reply) => {
    if (error instanceof CalledError) return reply.status(error.status).send({ error: { code: error.code, message: error.message } });
    if (error.statusCode === 429) return reply.status(429).send({ error: { code: "RATE_LIMITED", message: error.message } });
    if (error.validation || error.code === "FST_ERR_CTP_INVALID_MEDIA_TYPE" || error.code === "FST_ERR_CTP_EMPTY_JSON_BODY" || (error.statusCode === 400 && error.name === "SyntaxError")) {
      return reply.status(400).send({ error: { code: "VALIDATION", message: error.message } });
    }
    if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
      return reply.status(error.statusCode).send({ error: { code: error.code ?? "BAD_REQUEST", message: error.message } });
    }
    req.log.error({ err: error }, "unhandled error");
    return reply.status(500).send({ error: { code: "INTERNAL", message: "Internal server error" } });
  });
  app.setNotFoundHandler((req, reply) => reply.status(404).send({ error: { code: "NOT_FOUND", message: `Route ${req.method} ${req.url} not found` } }));

  await registerRoutes(app, ctx);
  await registerWs(app, ctx, { intervalMs: opts.wsIntervalMs });
  return { app, ctx };
}
