/**
 * Double-entry ledger builders. Each builder returns the lines of ONE entry; they always sum to 0.
 * Sign convention: amount > 0 = debit, < 0 = credit. Account balance = sum of its lines.
 * User accounts (and pools / house:fees) carry a positive balance when they hold money.
 * Zero-amount lines are dropped.
 */
import { splitFee } from "./pricing";
import type { AccountName, LedgerLine, Micro } from "./types";

export const acct = {
  available: (userId: string) => `user:${userId}:available` as const,
  locked: (userId: string) => `user:${userId}:locked` as const,
  withdrawing: (userId: string) => `user:${userId}:withdrawing` as const,
};

function lines(...ls: [AccountName, Micro][]): LedgerLine[] {
  const out = ls.filter(([, a]) => a !== 0).map(([account, amount]) => ({ account, amount }));
  assertBalanced(out);
  return out;
}

export const L = {
  deposit: (userId: string, amount: Micro) => lines([acct.available(userId), amount], ["external:deposits", -amount]),
  bet: (userId: string, stake: Micro, fee: Micro) =>
    lines([acct.available(userId), -stake], [acct.locked(userId), stake - fee], ["house:fees", fee]),
  feeSplit: (fee: Micro) => {
    const s = splitFee(fee);
    return lines(["house:fees", -fee], ["pool:burn", s.burn], ["pool:jackpot", s.jackpotAndHolders], ["pool:ops", s.ops]);
  },
  /** net = stake - fee (what sits in locked) */
  settleWin: (userId: string, net: Micro, payout: Micro) =>
    lines([acct.locked(userId), -net], ["house:book", -(payout - net)], [acct.available(userId), payout]),
  settleLoss: (userId: string, net: Micro) => lines([acct.locked(userId), -net], ["house:book", net]),
  /** full refund of the stake incl. fee (house:book absorbs the already-collected fee) */
  refund: (userId: string, stake: Micro, fee: Micro) =>
    lines([acct.locked(userId), -(stake - fee)], ["house:book", -fee], [acct.available(userId), stake]),
  cashout: (userId: string, net: Micro, value: Micro, fee: Micro) =>
    lines([acct.locked(userId), -net], ["house:book", -(value - net)], [acct.available(userId), value - fee], ["house:fees", fee]),
  withdrawRequest: (userId: string, amount: Micro) => lines([acct.available(userId), -amount], [acct.withdrawing(userId), amount]),
  withdrawSent: (userId: string, amount: Micro) => lines([acct.withdrawing(userId), -amount], ["external:withdrawals", amount]),
  withdrawReject: (userId: string, amount: Micro) => lines([acct.withdrawing(userId), -amount], [acct.available(userId), amount]),
  jackpotPayout: (userId: string, amount: Micro) => lines(["pool:jackpot", -amount], [acct.available(userId), amount]),
  burn: (amount: Micro) => lines(["pool:burn", -amount], ["external:burned", amount]),
  /** positive = move bankroll to the hedge venue, negative = unwind */
  hedge: (amount: Micro) => lines(["house:book", -amount], ["house:hedge", amount]),
  /** settle a hedge after its market resolves: capital `notional` leaves house:hedge, `value` (what the venue paid) returns to house:book, the difference is venue P&L */
  hedgeSettle: (notional: Micro, value: Micro) => lines(["house:hedge", -notional], ["house:book", value], ["external:hedge_pnl", notional - value]),
};

export function assertBalanced(ls: LedgerLine[]): void {
  let sum = 0;
  for (const l of ls) {
    if (!Number.isInteger(l.amount)) throw new Error(`Ledger line for ${l.account} is not an integer: ${l.amount}`);
    sum += l.amount;
  }
  if (sum !== 0) throw new Error(`Unbalanced ledger entry: sum=${sum}`);
}

export function balancesOf(ls: LedgerLine[]): Record<string, Micro> {
  const b: Record<string, Micro> = {};
  for (const l of ls) b[l.account] = (b[l.account] ?? 0) + l.amount;
  return b;
}

/** Mutating helper: add lines into an existing balances map. */
export function applyLines(balances: Record<string, Micro>, ls: LedgerLine[]): Record<string, Micro> {
  for (const l of ls) balances[l.account] = (balances[l.account] ?? 0) + l.amount;
  return balances;
}

export function userBalances(balances: Record<string, Micro>, userId: string): { available: Micro; locked: Micro; withdrawing: Micro } {
  return {
    available: balances[acct.available(userId)] ?? 0,
    locked: balances[acct.locked(userId)] ?? 0,
    withdrawing: balances[acct.withdrawing(userId)] ?? 0,
  };
}

/** Total owed to users (available + locked + withdrawing across all user:* accounts). */
export function userLiabilities(balances: Record<string, Micro>): Micro {
  let s = 0;
  for (const [k, v] of Object.entries(balances)) if (k.startsWith("user:")) s += v;
  return s;
}
