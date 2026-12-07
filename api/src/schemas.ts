/** zod request schemas for every route (exported for unit tests). */
import { CATEGORIES, LIMITS } from "@called/core";
import { z } from "zod";
import { err } from "./lib/errors";

export const micro = z.number().int("amount must be integer micro-USDC").positive().max(Number.MAX_SAFE_INTEGER);
export const side = z.enum(["YES", "NO"]);
export const idempotencyKey = z.string().min(8).max(128).regex(/^[A-Za-z0-9_\-:.]+$/, "idempotencyKey: [A-Za-z0-9_-:.] only");
export const id = z.string().min(1).max(128);
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/, "must be a 0x address");

const parlayLegs = z
  .array(z.object({ marketId: id, side }))
  .min(LIMITS.PARLAY_MIN_LEGS)
  .max(LIMITS.PARLAY_MAX_LEGS)
  .refine((legs) => new Set(legs.map((l) => l.marketId)).size === legs.length, "each leg must be a different market");

export const S = {
  verify: z.object({ message: z.string().min(1).max(4000), signature: z.string().regex(/^0x[0-9a-fA-F]+$/).max(2000) }),
  marketsQuery: z.object({
    category: z.enum(CATEGORIES).optional(),
    q: z.string().max(200).optional(),
    status: z.enum(["OPEN", "PAUSED", "CLOSED", "RESOLVED", "VOID", "ALL"]).optional(),
  }),
  idParam: z.object({ id }),
  userIdParam: z.object({ userId: id }),
  positionIdParam: z.object({ positionId: id }),
  quote: z.object({ marketId: id, side, stake: micro }),
  placeBet: z.object({
    marketId: id,
    side,
    stake: micro,
    private: z.boolean().optional(),
    maxPrice: z.number().gt(0).lt(1).optional(),
    copiedFromUserId: id.optional(),
    idempotencyKey,
  }),
  cashout: z.object({ minNet: z.number().int().nonnegative().optional(), idempotencyKey }),
  betsQuery: z.object({ status: z.enum(["OPEN", "SETTLED"]).optional() }),
  quoteParlay: z.object({ legs: parlayLegs, stake: micro }),
  placeParlay: z.object({ legs: parlayLegs, stake: micro, private: z.boolean().optional(), idempotencyKey }),
  limitQuery: z.object({ limit: z.coerce.number().int().min(1).max(100).optional() }),
  withdraw: z.object({ toAddress: address, amount: micro, idempotencyKey }),
  faucet: z.object({ amount: micro }),
  stake: z.object({ amount: z.number().int().positive().max(1e12) }),
  adminMarket: z.object({ status: z.enum(["OPEN", "PAUSED"]).optional(), curated: z.boolean().optional() }).refine((p) => p.status !== undefined || p.curated !== undefined, "status or curated required"),
  adminWithdrawalParam: z.object({ id, action: z.enum(["approve", "reject"]) }),
  killswitch: z.object({ on: z.boolean() }),
};

/** Parse or throw a 400 VALIDATION error with a readable message. */
export function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data ?? {});
  if (!r.success) {
    const msg = r.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; ");
    throw err.bad("VALIDATION", msg);
  }
  return r.data;
}
