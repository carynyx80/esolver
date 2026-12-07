import type { Category, Market, Micro, Parlay, Position, Quote, Side, PublicUser, LedgerEntry } from "./types";

/**
 * The one contract between UI and backend.
 * - api/ serves it over HTTP (routes listed next to each method) — all JSON, Micro as number.
 * - web/ has HttpClient (talks to api) and uses MemoryEngine (packages/core, browser paper mode) when NEXT_PUBLIC_API_URL is unset.
 * Every mutating call takes an idempotencyKey; repeating a key returns the original result.
 */
export interface Me extends PublicUser {
  role: "USER" | "ADMIN";
  balances: { available: Micro; locked: Micro; withdrawing: Micro };
  depositNonce: number;
  stakedTokens: number;
  tier: string;
  unreadNotifications: number;
}

export interface CashoutQuote { positionId: string; allowed: boolean; reason?: string; value: Micro; fee: Micro; net: Micro; price: number }
export interface ParlayQuote { legs: { marketId: string; side: Side; price: number }[]; stake: Micro; fee: Micro; multiple: number; potentialPayout: Micro; capped: boolean }

export interface LeaderRow { rank: number; user: PublicUser | null /* null = Anonymous */; pnl: Micro; wins: number; bets: number; winRate: number }
export interface FeedItem { id: string; user: PublicUser | null; marketId: string; question: string; side: Side; stake: Micro | null; createdAt: string }
export interface Notification { id: string; kind: "COPY_BET" | "WIN" | "STREAK" | "WITHDRAWAL"; payload: Record<string, unknown>; read: boolean; createdAt: string }
export interface DepositInfo { companyWallet: string; usdc: string; chainId: number; confirmations: number; memoNonce: number; paper: boolean }
export interface Withdrawal { id: string; toAddress: string; amount: Micro; status: string; txHash?: string | null; createdAt: string }
export interface BurnRecord { id: string; usdcAmount: Micro; tokenAmount: string; swapTxHash?: string | null; burnTxHash?: string | null; paper: boolean; createdAt: string }
export interface Stats {
  totalBurnedTokens: string; burnPoolUsdc: Micro; jackpotPool: Micro; opsPool: Micro; totalVolume: Micro; totalFees: Micro;
  reserves: { companyWalletUsdc: Micro | null; hedgeVenueUsdc: Micro | null; userLiabilities: Micro; ratio: number | null };
  paper: boolean;
}
export interface AdminOverview {
  exposure: { marketId: string; question: string; yesShares: number; noShares: number; netShares: number; worstCase: Micro; hedgedShares: number; status: string }[];
  hedges: { id: string; marketId: string; side: Side; size: number; filledSize: number; avgPrice: number; status: string; createdAt: string }[];
  withdrawals: (Withdrawal & { userAddress: string })[];
  fees: { total: Micro; burn: Micro; jackpot: Micro; ops: Micro; byKind: Record<string, Micro> };
  treasury: Stats["reserves"];
  killSwitch: boolean;
}

export interface CalledClient {
  // auth — GET /v1/auth/nonce, POST /v1/auth/verify {message, signature}, POST /v1/auth/logout, GET /v1/me
  getNonce(): Promise<{ nonce: string }>;
  verify(args: { message: string; signature: string }): Promise<Me>;
  logout(): Promise<void>;
  me(): Promise<Me | null>;

  // markets — GET /v1/markets?category&q&status, GET /v1/markets/:id
  listMarkets(args?: { category?: Category; q?: string }): Promise<Market[]>;
  getMarket(id: string): Promise<Market>;

  // betting — POST /v1/quote, POST /v1/bets, POST /v1/bets/:id/cashout-quote, POST /v1/bets/:id/cashout, GET /v1/bets?status
  quote(args: { marketId: string; side: Side; stake: Micro }): Promise<Quote>;
  placeBet(args: { marketId: string; side: Side; stake: Micro; private?: boolean; maxPrice?: number; copiedFromUserId?: string; idempotencyKey: string }): Promise<Position>;
  cashoutQuote(positionId: string): Promise<CashoutQuote>;
  cashout(args: { positionId: string; minNet?: Micro; idempotencyKey: string }): Promise<Position>;
  myBets(args?: { status?: "OPEN" | "SETTLED" }): Promise<Position[]>;

  // parlays — POST /v1/parlays/quote, POST /v1/parlays, GET /v1/parlays
  quoteParlay(args: { legs: { marketId: string; side: Side }[]; stake: Micro }): Promise<ParlayQuote>;
  placeParlay(args: { legs: { marketId: string; side: Side }[]; stake: Micro; private?: boolean; idempotencyKey: string }): Promise<Parlay>;
  myParlays(): Promise<Parlay[]>;

  // social — GET /v1/leaderboard, GET /v1/feed, POST /v1/follow/:userId, DELETE /v1/follow/:userId, GET /v1/following, GET /v1/notifications, POST /v1/notifications/read
  leaderboard(args?: { limit?: number }): Promise<LeaderRow[]>;
  feed(args?: { limit?: number }): Promise<FeedItem[]>;
  follow(userId: string): Promise<void>;
  unfollow(userId: string): Promise<void>;
  following(): Promise<PublicUser[]>;
  notifications(): Promise<Notification[]>;
  markNotificationsRead(): Promise<void>;

  // wallet — GET /v1/wallet/deposit-info, GET /v1/wallet/ledger, POST /v1/wallet/withdraw, GET /v1/wallet/withdrawals
  depositInfo(): Promise<DepositInfo>;
  ledger(): Promise<LedgerEntry[]>;
  requestWithdrawal(args: { toAddress: string; amount: Micro; idempotencyKey: string }): Promise<Withdrawal>;
  withdrawals(): Promise<Withdrawal[]>;
  /** paper mode only — POST /v1/wallet/paper-faucet */
  paperFaucet(amount: Micro): Promise<Me>;

  // token & stats — GET /v1/stats, GET /v1/burns, POST /v1/token/stake {amount} (paper: off-chain record), POST /v1/token/unstake
  stats(): Promise<Stats>;
  burns(): Promise<BurnRecord[]>;
  stake(amount: number): Promise<Me>;
  unstake(amount: number): Promise<Me>;

  // admin (role ADMIN) — GET /v1/admin/overview, POST /v1/admin/markets/:id {status|curated}, POST /v1/admin/withdrawals/:id/approve|reject, POST /v1/admin/killswitch {on}
  adminOverview(): Promise<AdminOverview>;
  adminSetMarket(id: string, patch: { status?: "OPEN" | "PAUSED"; curated?: boolean }): Promise<Market>;
  adminWithdrawal(id: string, action: "approve" | "reject"): Promise<Withdrawal>;
  adminKillSwitch(on: boolean): Promise<void>;
}

/** Error shape returned by HTTP api: { error: { code, message } } with 4xx/5xx */
export class CalledError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}
