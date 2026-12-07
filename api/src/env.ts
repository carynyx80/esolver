import { z } from "zod";
import { ELYSIUM, LIMITS } from "@called/core";

const bool = (def: boolean) =>
  z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => (v === undefined || v === "" ? def : typeof v === "boolean" ? v : ["1", "true", "yes", "on"].includes(v.toLowerCase())));

const optStr = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined));

const optAddr = optStr.refine((v) => v === undefined || /^0x[0-9a-fA-F]{40}$/.test(v), "must be a 0x address");
const optKey = optStr.refine((v) => v === undefined || /^0x[0-9a-fA-F]{64}$/.test(v), "must be a 0x-prefixed 32-byte hex private key");
const num = (def: number) =>
  z
    .union([z.number(), z.string()])
    .optional()
    .transform((v) => (v === undefined || v === "" ? def : Number(v)))
    .refine((n) => Number.isFinite(n), "must be a number");

export const EnvSchema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: num(4000),
  HOST: z.string().default("0.0.0.0"),
  LOG_LEVEL: z.string().default("info"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: optStr,
  SESSION_SECRET: z.string().min(16, "SESSION_SECRET must be >= 16 chars").default("dev-session-secret-change-me"),
  SESSION_TTL_HOURS: num(24 * 7),
  CORS_ORIGINS: z.string().default("http://localhost:3000"),
  /** extra SIWE domains accepted (host[:port]); hosts from CORS_ORIGINS are always accepted */
  SIWE_DOMAINS: optStr,
  PAPER_MODE: bool(true),
  MARKET_SOURCE: z.enum(["hyperliquid", "paper", "hybrid"]).default("hybrid"),
  POLYMARKET_ENABLED: bool(false),
  AUTO_CURATE: bool(true),
  HL_API_URL: optStr,
  HL_TESTNET: bool(false),
  HL_PRIVATE_KEY: optKey,
  HL_ACCOUNT_ADDRESS: optAddr,
  ELYSIUM_RPC_URL: z.string().default(ELYSIUM.rpcUrl),
  CHAIN_ID: num(ELYSIUM.chainId),
  USDC_ADDRESS: z.string().default(ELYSIUM.usdc),
  COMPANY_WALLET_ADDRESS: optAddr,
  COMPANY_WALLET_PRIVATE_KEY: optKey,
  DEPOSIT_CONFIRMATIONS: num(LIMITS.DEPOSIT_CONFIRMATIONS),
  DEPOSIT_START_BLOCK: optStr,
  DEPOSIT_LOG_CHUNK: num(2000),
  ADMIN_ADDRESSES: z.string().default(""),
  TOKEN_ADDRESS: optAddr,
  TOKEN_DECIMALS: num(18),
  DEX_ROUTER: z.string().default("0x1B341FDD55d56F8E08409A2C25DDFad93Eb03C1a"),
  DEX_QUOTER: z.string().default("0x379F556c5a748BD7Cc9baF0F7A344094Ac1814f5"),
  PERMIT2_ADDRESS: z.string().default("0x000000000022D473030F116dDEE9F6B43aC78BA3"),
  /** JSON PoolKey {currency0,currency1,fee,tickSpacing,hooks} of the USDC/token v4 pool */
  BURN_POOL_KEY: optStr,
  BURN_THRESHOLD_USDC: num(100),
  BURN_MAX_SLIPPAGE_BPS: num(300),
  /** paper-mode simulated token price in USDC (for Burn.tokenAmount) */
  PAPER_TOKEN_PRICE_USDC: num(0.01),
  HEDGE_BATCH_MS: num(LIMITS.HEDGE_BATCH_MS),
  PAPER_FAUCET_MAX_USDC: num(10_000),
  EMBEDDED_WORKER: bool(false),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

export function loadEnv(overrides: Record<string, unknown> = {}): Env {
  const parsed = EnvSchema.safeParse({ ...process.env, ...overrides });
  if (!parsed.success) {
    // Only field names + messages — never values (could be secrets).
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${msg}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === "production" && env.SESSION_SECRET === "dev-session-secret-change-me") {
    throw new Error("Invalid environment: SESSION_SECRET must be set in production");
  }
  cached = env;
  return env;
}

export function getEnv(): Env {
  return cached ?? loadEnv();
}

/** For tests: replace the cached env. */
export function setEnv(env: Env): void {
  cached = env;
}

export const adminSet = (env: Env) =>
  new Set(
    env.ADMIN_ADDRESSES.split(",")
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean),
  );

export const corsOrigins = (env: Env) =>
  env.CORS_ORIGINS.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
