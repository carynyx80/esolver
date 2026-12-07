/**
 * Single source of truth for product constants. Rename the product by editing APP_NAME / TOKEN_SYMBOL.
 * Money is always integer micro-USDC (1 USDC = 1_000_000). Prices are probabilities in (0,1).
 */
export const APP_NAME = "Resolved Markets";
export const TOKEN_SYMBOL = "$RESOLVED";
export const TOKEN_TICKER = "RESOLVED";

export const ELYSIUM = {
  chainId: 99901,
  name: "Elysium",
  nativeSymbol: "HYPE",
  rpcUrl: "https://rpc.elysium.kinetiq.xyz",
  explorerUrl: "https://elysium.kinetiq.xyz/explorer",
  usdc: "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65",
} as const;

export const USDC_DECIMALS = 6;
export const MICRO = 1_000_000;

export const FEES = {
  /** basis points */
  BET_FEE_BPS: 150,
  CASHOUT_FEE_BPS: 150,
  PARLAY_FEE_BPS: 200,
  /** half-spread applied around the mid on quotes, bps of price */
  HALF_SPREAD_BPS: 100,
} as const;

export const FEE_SPLIT_BPS = {
  BURN: 5000,
  JACKPOT_AND_HOLDERS: 3000,
  OPS: 2000,
} as const;

export const LIMITS = {
  MIN_STAKE: 1 * MICRO,
  MAX_STAKE: 10_000 * MICRO,
  /** max net house exposure (worst-case payout - stakes) per market */
  MAX_EXPOSURE_PER_MARKET: 50_000 * MICRO,
  PARLAY_MIN_LEGS: 2,
  PARLAY_MAX_LEGS: 5,
  PARLAY_MAX_PAYOUT: 25_000 * MICRO,
  /** cash-out disabled within this many ms of market close */
  CASHOUT_CUTOFF_MS: 30 * 60 * 1000,
  /** price bounds for quoting */
  MIN_PRICE: 0.02,
  MAX_PRICE: 0.98,
  HEDGE_MAX_SLIPPAGE_BPS: 200,
  HEDGE_BATCH_MS: 15_000,
  HEDGE_MIN_NOTIONAL: 10 * MICRO,
  WITHDRAW_MIN: 5 * MICRO,
  WITHDRAW_DAILY_MAX: 25_000 * MICRO,
  WITHDRAW_ADMIN_APPROVAL_ABOVE: 2_500 * MICRO,
  DEPOSIT_CONFIRMATIONS: 6,
} as const;

export const STREAK = {
  LENGTH: 5,
  MIN_STAKE: 5 * MICRO,
  /** share of jackpot pool paid to a streak winner, bps */
  PAYOUT_BPS: 1000,
} as const;

/** staking tiers: amount of token staked (whole tokens) → fee discount bps & jackpot boost bps */
export const STAKING_TIERS = [
  { name: "None", minStake: 0, feeDiscountBps: 0, jackpotBoostBps: 0, earlyAccess: false },
  { name: "Caller", minStake: 10_000, feeDiscountBps: 1000, jackpotBoostBps: 1000, earlyAccess: false },
  { name: "Sharp", minStake: 100_000, feeDiscountBps: 2500, jackpotBoostBps: 2500, earlyAccess: true },
  { name: "Oracle", minStake: 1_000_000, feeDiscountBps: 5000, jackpotBoostBps: 5000, earlyAccess: true },
] as const;

export const CATEGORIES = ["Crypto", "Sports", "Politics", "Macro", "Culture"] as const;

export const DEAD_ADDRESS = "0x000000000000000000000000000000000000dEaD";

export const SOCIALS = { x: "https://x.com/" };

/** Public company deposit wallet on Elysium mainnet. Override with COMPANY_WALLET_ADDRESS / NEXT_PUBLIC_COMPANY_WALLET. Its private key lives ONLY in the worker's env. */
export const DEFAULT_COMPANY_WALLET = "0x0B6a2a3AB3189B7643e3B81F4e67a9aF78FBDF58";
