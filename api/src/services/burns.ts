/**
 * Burn worker: when pool:burn ≥ BURN_THRESHOLD_USDC, swap it to the token and send to DEAD_ADDRESS.
 * Live: Uniswap v4 UniversalRouter swap with COMPANY_WALLET_PRIVATE_KEY (tx hashes logged in Burn).
 * Paper: simulated Burn at PAPER_TOKEN_PRICE_USDC. Ledger: L.burn(usdc) moves pool:burn → external:burned.
 */
import { randomBytes } from "node:crypto";
import { L, MICRO } from "@called/core";
import { accountBalance, audit, postEntry, prisma, serializable } from "@called/db";
import type { Address } from "viem";
import type { Ctx } from "../context";
import { companyWallet } from "../lib/chain";
import { burnDto } from "../lib/map";
import { parsePoolKey, swapUsdcAndBurn } from "../liquidity/uniswapV4";

export interface BurnRunResult { burned: boolean; usdcAmount: number; burnId?: string; reason?: string }

/** tokens (base units, `decimals`) for `usdcMicro` at `priceUsdc` per whole token */
export function paperTokenAmount(usdcMicro: number, priceUsdc: number, decimals = 18): string {
  const scale = 10n ** BigInt(decimals);
  const priceMicro = BigInt(Math.max(1, Math.round(priceUsdc * MICRO)));
  return ((BigInt(usdcMicro) * scale) / priceMicro).toString();
}

export async function runBurn(ctx: Ctx): Promise<BurnRunResult> {
  if (await prisma.burn.findFirst({ where: { status: "PENDING" } })) return { burned: false, usdcAmount: 0, reason: "burn in flight" };
  const pool = await accountBalance(prisma, "pool:burn");
  const threshold = Math.round(ctx.env.BURN_THRESHOLD_USDC * MICRO);
  if (pool <= 0 || pool < threshold) return { burned: false, usdcAmount: pool, reason: "below threshold" };

  if (ctx.env.PAPER_MODE) {
    const b = await serializable(async (tx) => {
      const amt = await accountBalance(tx, "pool:burn");
      if (amt <= 0) return null;
      const row = await tx.burn.create({
        data: {
          usdcAmount: BigInt(amt),
          tokenAmount: paperTokenAmount(amt, ctx.env.PAPER_TOKEN_PRICE_USDC, ctx.env.TOKEN_DECIMALS),
          swapTxHash: `0x${randomBytes(32).toString("hex")}`,
          burnTxHash: `0x${randomBytes(32).toString("hex")}`,
          paper: true,
          status: "CONFIRMED",
        },
      });
      await postEntry(tx, { kind: "BURN", ref: row.id, lines: L.burn(amt), idempotencyKey: `burn:${row.id}`, memo: "paper burn" });
      await audit(tx, { actor: "worker:burn", action: "burn.paper", target: row.id, meta: { usdc: amt, tokens: row.tokenAmount } });
      return row;
    });
    return b ? { burned: true, usdcAmount: Number(b.usdcAmount), burnId: b.id } : { burned: false, usdcAmount: 0 };
  }

  // live
  const env = ctx.env;
  if (!env.TOKEN_ADDRESS || !env.BURN_POOL_KEY) return { burned: false, usdcAmount: pool, reason: "TOKEN_ADDRESS / BURN_POOL_KEY not configured" };
  // a failed live burn may have swapped without burning: stop until an operator reviews it (set status to REVIEWED)
  const failed = await prisma.burn.findFirst({ where: { status: "FAILED", paper: false } });
  if (failed) return { burned: false, usdcAmount: pool, burnId: failed.id, reason: "previous live burn FAILED; needs operator review" };
  const wallet = companyWallet(env);
  if (!wallet) return { burned: false, usdcAmount: pool, reason: "COMPANY_WALLET_PRIVATE_KEY not configured" };
  const row = await prisma.burn.create({ data: { usdcAmount: BigInt(pool), tokenAmount: "0", paper: false, status: "PENDING" } });
  await audit(prisma, { actor: "worker:burn", action: "burn.start", target: row.id, meta: { usdc: pool } });
  try {
    const r = await swapUsdcAndBurn({
      pub: ctx.chain(),
      wallet,
      router: env.DEX_ROUTER as Address,
      quoter: env.DEX_QUOTER as Address,
      permit2: env.PERMIT2_ADDRESS as Address,
      usdc: env.USDC_ADDRESS as Address,
      token: env.TOKEN_ADDRESS as Address,
      key: parsePoolKey(env.BURN_POOL_KEY),
      amountIn: BigInt(pool),
      maxSlippageBps: env.BURN_MAX_SLIPPAGE_BPS,
    });
    await serializable(async (tx) => {
      await tx.burn.update({ where: { id: row.id }, data: { status: "CONFIRMED", tokenAmount: r.tokenAmount.toString(), swapTxHash: r.swapTxHash, burnTxHash: r.burnTxHash } });
      await postEntry(tx, { kind: "BURN", ref: row.id, lines: L.burn(pool), idempotencyKey: `burn:${row.id}`, memo: r.burnTxHash });
      await audit(tx, { actor: "worker:burn", action: "burn.confirmed", target: row.id, meta: { usdc: pool, tokens: r.tokenAmount.toString(), swapTxHash: r.swapTxHash, burnTxHash: r.burnTxHash } });
    });
    ctx.log.info({ burnId: row.id, swapTxHash: r.swapTxHash, burnTxHash: r.burnTxHash }, "burn confirmed");
    return { burned: true, usdcAmount: pool, burnId: row.id };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 500);
    await prisma.burn.update({ where: { id: row.id }, data: { status: "FAILED", error: msg } });
    await audit(prisma, { actor: "worker:burn", action: "burn.failed", target: row.id, meta: { error: msg } });
    return { burned: false, usdcAmount: pool, burnId: row.id, reason: msg };
  }
}

export async function listBurns() {
  return (await prisma.burn.findMany({ where: { status: "CONFIRMED" }, orderBy: { createdAt: "desc" }, take: 200 })).map(burnDto);
}
