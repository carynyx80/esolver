"use client";
import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { Category, Market, Me, Position, PublicUser, Side, Micro, Notification } from "@called/core";
import { getClient, IS_PAPER, API_URL, newIdempotencyKey } from "./index";
import { subscribePrices } from "./http";
import { toast, errMsg } from "./store";
import { usd } from "../format";

export const qk = {
  me: ["me"] as const,
  markets: (category?: Category, q?: string) => ["markets", category ?? "all", q ?? ""] as const,
  market: (id: string) => ["market", id] as const,
  bets: (status?: "OPEN" | "SETTLED") => ["bets", status ?? "all"] as const,
  cashout: (id: string) => ["cashout", id] as const,
  parlays: ["parlays"] as const,
  leaderboard: ["leaderboard"] as const,
  feed: ["feed"] as const,
  following: ["following"] as const,
  notifications: ["notifications"] as const,
  depositInfo: ["depositInfo"] as const,
  ledger: ["ledger"] as const,
  withdrawals: ["withdrawals"] as const,
  stats: ["stats"] as const,
  burns: ["burns"] as const,
  admin: ["admin"] as const,
};

const c = () => getClient();

/** Everything that depends on the user's money/positions. */
function invalidateAccount(qc: QueryClient) {
  for (const k of ["me", "bets", "parlays", "ledger", "withdrawals", "notifications", "feed", "leaderboard", "stats", "admin", "cashout", "markets", "market"]) {
    qc.invalidateQueries({ queryKey: [k] });
  }
}

/* ---------------- queries ---------------- */
export function useMe() {
  return useQuery({ queryKey: qk.me, queryFn: () => c().me(), staleTime: 5_000 });
}
export function useMarkets(category?: Category, q?: string) {
  return useQuery({ queryKey: qk.markets(category, q), queryFn: () => c().listMarkets({ category, q: q || undefined }), placeholderData: (p) => p });
}
export function useMarket(id: string | undefined) {
  return useQuery({ queryKey: qk.market(id ?? ""), queryFn: () => c().getMarket(id!), enabled: !!id });
}
export function useQuote(marketId: string | undefined, side: Side, stake: Micro) {
  return useQuery({
    queryKey: ["quote", marketId, side, stake],
    queryFn: () => c().quote({ marketId: marketId!, side, stake }),
    enabled: !!marketId && stake > 0,
    placeholderData: (p) => p,
    retry: false,
    refetchInterval: 5_000,
  });
}
export function useMyBets(status?: "OPEN" | "SETTLED", enabled = true) {
  return useQuery({ queryKey: qk.bets(status), queryFn: () => c().myBets(status ? { status } : undefined), enabled });
}
export function useCashoutQuote(positionId: string, enabled = true) {
  return useQuery({ queryKey: qk.cashout(positionId), queryFn: () => c().cashoutQuote(positionId), enabled, refetchInterval: 5_000, retry: false });
}
export function useParlayQuote(legs: { marketId: string; side: Side }[], stake: Micro) {
  return useQuery({
    queryKey: ["parlayQuote", legs, stake],
    queryFn: () => c().quoteParlay({ legs, stake }),
    enabled: legs.length >= 2 && stake > 0,
    placeholderData: (p) => p,
    retry: false,
  });
}
export function useMyParlays(enabled = true) {
  return useQuery({ queryKey: qk.parlays, queryFn: () => c().myParlays(), enabled });
}
export function useLeaderboard() {
  return useQuery({ queryKey: qk.leaderboard, queryFn: () => c().leaderboard({ limit: 50 }) });
}
export function useFeed(enabled = true) {
  return useQuery({ queryKey: qk.feed, queryFn: () => c().feed({ limit: 50 }), enabled });
}
export function useFollowing(enabled = true) {
  return useQuery({ queryKey: qk.following, queryFn: () => c().following(), enabled });
}
export function useNotifications(enabled = true) {
  return useQuery({ queryKey: qk.notifications, queryFn: () => c().notifications(), enabled, refetchInterval: 15_000 });
}
export function useDepositInfo(enabled = true) {
  return useQuery({ queryKey: qk.depositInfo, queryFn: () => c().depositInfo(), enabled });
}
export function useLedger(enabled = true) {
  return useQuery({ queryKey: qk.ledger, queryFn: () => c().ledger(), enabled });
}
export function useWithdrawals(enabled = true) {
  return useQuery({ queryKey: qk.withdrawals, queryFn: () => c().withdrawals(), enabled });
}
export function useStats() {
  return useQuery({ queryKey: qk.stats, queryFn: () => c().stats(), refetchInterval: 15_000 });
}
export function useBurns() {
  return useQuery({ queryKey: qk.burns, queryFn: () => c().burns() });
}
export function useAdmin(enabled = true) {
  return useQuery({ queryKey: qk.admin, queryFn: () => c().adminOverview(), enabled, refetchInterval: 10_000 });
}

/** Map of marketId → Market from the full list (used to label bets/legs). */
export function useMarketMap() {
  const q = useMarkets();
  const map = new Map<string, Market>();
  q.data?.forEach((m) => map.set(m.id, m));
  return map;
}

/* ---------------- mutations ---------------- */
function patchMeAvailable(qc: QueryClient, delta: Micro) {
  const prev = qc.getQueryData<Me | null>(qk.me);
  if (prev) qc.setQueryData<Me>(qk.me, { ...prev, balances: { ...prev.balances, available: prev.balances.available + delta, locked: prev.balances.locked - delta } });
  return prev;
}

export function usePlaceBet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { marketId: string; side: Side; stake: Micro; private?: boolean; maxPrice?: number; copiedFromUserId?: string }) =>
      c().placeBet({ ...a, idempotencyKey: newIdempotencyKey() }),
    onMutate: async (a) => {
      await qc.cancelQueries({ queryKey: qk.me });
      return { prev: patchMeAvailable(qc, -a.stake) };
    },
    onError: (e, _a, ctx) => {
      if (ctx?.prev !== undefined) qc.setQueryData(qk.me, ctx.prev);
      toast.error("Bet failed", errMsg(e));
    },
    onSettled: () => invalidateAccount(qc),
  });
}

export function useCashout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { positionId: string; minNet?: Micro }) => c().cashout({ ...a, idempotencyKey: newIdempotencyKey() }),
    onSuccess: (p: Position) => toast.success("Cashed out", `${usd(p.payout)} returned to your balance`),
    onError: (e) => toast.error("Cash-out failed", errMsg(e)),
    onSettled: () => invalidateAccount(qc),
  });
}

export function usePlaceParlay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { legs: { marketId: string; side: Side }[]; stake: Micro; private?: boolean }) =>
      c().placeParlay({ ...a, idempotencyKey: newIdempotencyKey() }),
    onMutate: async (a) => ({ prev: patchMeAvailable(qc, -a.stake) }),
    onError: (e, _a, ctx) => {
      if (ctx?.prev !== undefined) qc.setQueryData(qk.me, ctx.prev);
      toast.error("Parlay failed", errMsg(e));
    },
    onSettled: () => invalidateAccount(qc),
  });
}

export function useFollow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: { user: PublicUser; follow: boolean }) => (a.follow ? c().follow(a.user.id) : c().unfollow(a.user.id)),
    onMutate: async (a) => {
      await qc.cancelQueries({ queryKey: qk.following });
      const prev = qc.getQueryData<PublicUser[]>(qk.following);
      qc.setQueryData<PublicUser[]>(qk.following, (old = []) =>
        a.follow ? [...old.filter((u) => u.id !== a.user.id), a.user] : old.filter((u) => u.id !== a.user.id));
      return { prev };
    },
    onError: (e, _a, ctx) => { qc.setQueryData(qk.following, ctx?.prev); toast.error("Couldn't update follow", errMsg(e)); },
    onSuccess: (_r, a) => toast.info(a.follow ? `Following ${a.user.displayName}` : `Unfollowed ${a.user.displayName}`),
    onSettled: () => { qc.invalidateQueries({ queryKey: qk.following }); qc.invalidateQueries({ queryKey: qk.feed }); },
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => c().markNotificationsRead(),
    onMutate: () => {
      qc.setQueryData<Notification[]>(qk.notifications, (old) => old?.map((n) => ({ ...n, read: true })));
      const me = qc.getQueryData<Me | null>(qk.me);
      if (me) qc.setQueryData<Me>(qk.me, { ...me, unreadNotifications: 0 });
    },
    onSettled: () => { qc.invalidateQueries({ queryKey: qk.notifications }); qc.invalidateQueries({ queryKey: qk.me }); },
  });
}

export function useWithdraw() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { toAddress: string; amount: Micro }) => c().requestWithdrawal({ ...a, idempotencyKey: newIdempotencyKey() }),
    onSuccess: (w) => toast.success("Withdrawal requested", `${usd(w.amount)} · ${w.status}`),
    onError: (e) => toast.error("Withdrawal failed", errMsg(e)),
    onSettled: () => invalidateAccount(qc),
  });
}

export function useFaucet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (amount: Micro) => c().paperFaucet(amount),
    onSuccess: (me, amount) => { qc.setQueryData(qk.me, me); toast.success("Paper USDC added", `+${usd(amount)} to your balance`); },
    onError: (e) => toast.error("Faucet failed", errMsg(e)),
    onSettled: () => invalidateAccount(qc),
  });
}

export function useStake() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (a: { amount: number; unstake?: boolean }) => (a.unstake ? c().unstake(a.amount) : c().stake(a.amount)),
    onSuccess: (me, a) => { qc.setQueryData(qk.me, me); toast.success(a.unstake ? "Unstaked" : "Staked", `Tier: ${me.tier}`); },
    onError: (e) => toast.error("Staking failed", errMsg(e)),
  });
}

export function useAdminActions() {
  const qc = useQueryClient();
  const done = () => { qc.invalidateQueries({ queryKey: qk.admin }); qc.invalidateQueries({ queryKey: ["markets"] }); qc.invalidateQueries({ queryKey: qk.withdrawals }); };
  const onError = (e: unknown) => toast.error("Admin action failed", errMsg(e));
  return {
    setMarket: useMutation({ mutationFn: (a: { id: string; status?: "OPEN" | "PAUSED"; curated?: boolean }) => c().adminSetMarket(a.id, { status: a.status, curated: a.curated }), onSettled: done, onError }),
    withdrawal: useMutation({ mutationFn: (a: { id: string; action: "approve" | "reject" }) => c().adminWithdrawal(a.id, a.action), onSuccess: (w) => toast.info(`Withdrawal ${w.status.toLowerCase()}`), onSettled: done, onError }),
    killSwitch: useMutation({ mutationFn: (on: boolean) => c().adminKillSwitch(on), onSuccess: (_r, on) => toast.info(on ? "Withdrawals halted" : "Withdrawals resumed"), onSettled: done, onError }),
  };
}

export function useAuthActions() {
  const qc = useQueryClient();
  const after = (me: Me | null) => { qc.setQueryData(qk.me, me); invalidateAccount(qc); };
  return {
    guest: useMutation({
      mutationFn: async () => {
        const cl = c();
        if (!cl.loginAsGuest) throw new Error("Guest mode is only available in paper mode");
        return cl.loginAsGuest();
      },
      onSuccess: (me) => { after(me); toast.success("Welcome, guest", "You're in paper mode — grab some paper USDC from the faucet."); },
      onError: (e) => toast.error("Couldn't start guest session", errMsg(e)),
    }),
    logout: useMutation({
      mutationFn: () => c().logout(),
      onSettled: () => { qc.clear(); qc.setQueryData(qk.me, null); },
    }),
    after,
  };
}

/* ---------------- live engine ---------------- */
/**
 * Paper: drive MemoryEngine.tick() every 5s (prices move, markets settle) and refresh views.
 * Live: subscribe to api/ WebSocket price stream and patch cached markets in place.
 */
export function useLiveEngine() {
  const qc = useQueryClient();
  const lastUnread = useRef<number | null>(null);
  useEffect(() => {
    if (IS_PAPER) {
      let alive = true;
      const run = async () => {
        try { await c().tick?.(); } catch {}
        if (!alive) return;
        for (const k of ["markets", "market", "me", "bets", "parlays", "cashout", "notifications", "stats", "feed", "leaderboard", "admin"]) {
          qc.invalidateQueries({ queryKey: [k] });
        }
      };
      run();
      const id = setInterval(run, 5_000);
      return () => { alive = false; clearInterval(id); };
    }
    const off = subscribePrices(API_URL, (mids) => {
      const apply = (m: Market) => (mids[m.id] !== undefined ? { ...m, yesPrice: mids[m.id] } : m);
      qc.setQueriesData<Market[]>({ queryKey: ["markets"] }, (old) => old?.map(apply));
      qc.setQueriesData<Market>({ queryKey: ["market"] }, (old) => (old ? apply(old) : old));
    });
    const id = setInterval(() => {
      qc.invalidateQueries({ queryKey: ["cashout"] });
      qc.invalidateQueries({ queryKey: qk.me });
    }, 10_000);
    return () => { off(); clearInterval(id); };
  }, [qc]);

  // toast on new notifications (wins / copy bets)
  const me = useMe();
  const notes = useNotifications(!!me.data);
  useEffect(() => {
    const unread = notes.data?.filter((n) => !n.read) ?? [];
    if (lastUnread.current !== null && unread.length > lastUnread.current) {
      const n = unread[0];
      if (n) {
        if (n.kind === "WIN") toast.win("You called it!", String(n.payload.question ?? (n.payload.legs ? `Parlay won · ${usd(Number(n.payload.payout))}` : "A bet just won.")));
        else if (n.kind === "COPY_BET") toast.info(`${String(n.payload.fromName ?? "A caller you follow")} called ${String(n.payload.side ?? "")}`, String(n.payload.question ?? ""));
        else if (n.kind === "STREAK") toast.win("Streak jackpot!", `${usd(Number(n.payload.amount ?? 0))} added to your balance`);
        else toast.info("Withdrawal update", String(n.payload.status ?? ""));
      }
    }
    if (notes.data) lastUnread.current = unread.length;
  }, [notes.data]);
}
