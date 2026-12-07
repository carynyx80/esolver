import type { CATEGORIES } from "./config";

export type Category = (typeof CATEGORIES)[number];
export type Side = "YES" | "NO";
export type Micro = number; // integer micro-USDC

export type MarketStatus = "OPEN" | "PAUSED" | "CLOSED" | "RESOLVED" | "VOID";
export type MarketSourceName = "hyperliquid" | "polymarket" | "paper";

export interface Market {
  id: string;               // our id, e.g. "hl:<sourceId>"
  source: MarketSourceName;
  sourceId: string;         // id/asset in the source
  question: string;
  category: Category;
  closesAt: string;         // ISO
  status: MarketStatus;
  yesPrice: number;         // mid probability 0..1
  volume: Micro;            // our volume
  resolution?: Side | null; // when RESOLVED
  imageEmoji?: string;
  curated?: boolean;        // admin curation flag (optional)
}

export interface Quote {
  marketId: string;
  side: Side;
  stake: Micro;             // what the user pays incl. fee
  fee: Micro;
  price: number;            // execution price incl. spread (prob of chosen side)
  shares: number;           // payout units: each pays 1 USDC (=MICRO) if win; shares * MICRO = gross payout
  payout: Micro;            // gross payout if win
  multiple: number;         // payout / stake
  expiresAt: number;        // epoch ms
}

export interface OrderBookLevel { price: number; size: number }
export interface OrderBook { bids: OrderBookLevel[]; asks: OrderBookLevel[]; mid: number }

/** Adapter around a liquidity / data source. */
export interface MarketSource {
  name: MarketSourceName;
  listMarkets(): Promise<Market[]>;
  getOrderBook(sourceId: string): Promise<OrderBook>;
  getMids(sourceIds: string[]): Promise<Record<string, number>>;
  /** place an IOC hedge; side = which outcome to buy; size in shares; limitPrice max acceptable */
  placeHedge(args: { sourceId: string; side: Side; size: number; limitPrice: number; clientOrderId: string }): Promise<{ filledSize: number; avgPrice: number; txRef: string }>;
  /** null if unresolved */
  getResolution(sourceId: string): Promise<Side | "VOID" | null>;
}

/** Double-entry ledger accounts. User accounts are "user:<id>:available" etc. */
export type AccountName =
  | `user:${string}:available`
  | `user:${string}:locked`
  | `user:${string}:withdrawing`
  | "house:book"          // house bankroll / counterparty for bets
  | "house:hedge"         // capital placed on hedge venue
  | "house:fees"          // unsplit fees
  | "pool:burn"
  | "pool:jackpot"
  | "pool:ops"
  | "external:deposits"   // chain inflow (negative balance mirrors company wallet inflows)
  | "external:withdrawals"
  | "external:burned"
  | "external:hedge_pnl"; // venue P&L on settled hedges

export type LedgerKind =
  | "DEPOSIT" | "BET" | "PARLAY" | "CASHOUT" | "PAYOUT" | "REFUND" | "FEE" | "FEE_SPLIT"
  | "HEDGE" | "BURN" | "JACKPOT" | "WITHDRAW_REQUEST" | "WITHDRAW_SENT" | "WITHDRAW_REJECT";

export interface LedgerLine { account: AccountName; amount: Micro } // +debit / -credit; lines of one entry sum to 0
export interface LedgerEntry { id: string; kind: LedgerKind; ref: string; lines: LedgerLine[]; createdAt: string; memo?: string }

export type PositionStatus = "OPEN" | "WON" | "LOST" | "CASHED_OUT" | "VOID";

export interface Position {
  id: string;
  userId: string;
  marketId: string;
  side: Side;
  stake: Micro;
  fee: Micro;
  shares: number;
  price: number;
  status: PositionStatus;
  private: boolean;
  payout: Micro;          // realized payout (0 until settled/cashout)
  createdAt: string;
  settledAt?: string | null;
  copiedFromUserId?: string | null;
}

export interface ParlayLeg { marketId: string; side: Side; price: number; result?: "WON" | "LOST" | "VOID" | null }
export interface Parlay {
  id: string;
  userId: string;
  legs: ParlayLeg[];
  stake: Micro;
  fee: Micro;
  potentialPayout: Micro;
  status: PositionStatus;
  private: boolean;
  payout: Micro;
  createdAt: string;
}

export interface FeeSplit { burn: Micro; jackpotAndHolders: Micro; ops: Micro }

export interface PublicUser { id: string; address: string; displayName: string; streak: number; bestStreak: number }
