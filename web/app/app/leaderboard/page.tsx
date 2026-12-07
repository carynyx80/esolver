"use client";
import { useEffect, useState } from "react";
import type { FeedItem, PublicUser } from "@called/core";
import { useFeed, useFollow, useFollowing, useLeaderboard, useMarkRead, useMe, useNotifications, usePlaceBet } from "@/lib/client/hooks";
import { useSettings, toast } from "@/lib/client/store";
import { usd, pct, shortAddr, timeAgo, toMicro } from "@/lib/format";
import { useRequireAuth } from "@/components/app/auth";
import { Button, Card, Chip, Empty, PageHeader, Segmented, Skeleton, cx } from "@/components/app/ui";
import { I } from "@/components/app/icons";

function Avatar({ u }: { u: PublicUser | null }) {
  return (
    <span className={cx("grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-bold", u ? "bg-white text-black" : "border border-line text-mute")}>
      {u ? u.displayName.slice(0, 2).toUpperCase() : <I.eyeOff width={14} height={14} />}
    </span>
  );
}

function FollowButton({ u }: { u: PublicUser }) {
  const me = useMe();
  const following = useFollowing(!!me.data);
  const follow = useFollow();
  const requireAuth = useRequireAuth();
  if (me.data?.id === u.id) return <Chip>You</Chip>;
  const isF = !!following.data?.some((f) => f.id === u.id);
  return (
    <Button size="sm" variant={isF ? "outline" : "white"} onClick={() => requireAuth(() => follow.mutate({ user: u, follow: !isF }))} aria-pressed={isF}>
      {isF ? "Following" : "Follow"}
    </Button>
  );
}

function CopyButton({ item }: { item: FeedItem }) {
  const defaultStake = useSettings((s) => s.defaultStake);
  const defaultPrivate = useSettings((s) => s.defaultPrivate);
  const place = usePlaceBet();
  const requireAuth = useRequireAuth();
  const [done, setDone] = useState(false);
  const stake = toMicro(defaultStake);
  return (
    <Button
      size="sm"
      variant={done ? "outline" : "lime"}
      loading={place.isPending}
      disabled={done}
      onClick={() =>
        requireAuth(() =>
          place.mutate(
            { marketId: item.marketId, side: item.side, stake, private: defaultPrivate, copiedFromUserId: item.user?.id },
            { onSuccess: () => { setDone(true); toast.success("Copied", `${item.side} · ${usd(stake)} on “${item.question}”`); } },
          ),
        )
      }
    >
      {done ? <><I.check width={14} height={14} /> Copied</> : <><I.copy width={14} height={14} /> Copy {usd(stake, { decimals: 0 })}</>}
    </Button>
  );
}

function Feed() {
  const me = useMe();
  const feed = useFeed();
  const following = useFollowing(!!me.data);
  const notes = useNotifications(!!me.data);
  const markRead = useMarkRead();
  const [scope, setScope] = useState<"following" | "all">("following");
  const ids = new Set(following.data?.map((u) => u.id));
  const items = (feed.data ?? []).filter((f) => scope === "all" || (f.user && ids.has(f.user.id)));
  const unreadCopy = notes.data?.filter((n) => n.kind === "COPY_BET" && !n.read).length ?? 0;
  useEffect(() => {
    if (unreadCopy > 0) {
      const id = setTimeout(() => markRead.mutate(), 1500);
      return () => clearTimeout(id);
    }
  }, [unreadCopy]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Card id="copy" className="p-4 md:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
          Copy feed {unreadCopy > 0 && <span className="num rounded-full bg-lime px-2 text-xs text-black">{unreadCopy} new</span>}
        </h2>
        <Segmented value={scope} onChange={setScope} options={[{ value: "following", label: "Following" }, { value: "all", label: "Everyone" }]} />
      </div>
      {feed.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : !items.length ? (
        <Empty title={scope === "following" ? "No calls from people you follow" : "No calls yet"} body={scope === "following" ? "Follow top callers to see their new bets here and copy them in one tap." : undefined} />
      ) : (
        <ul className="divide-y divide-line">
          {items.slice(0, 30).map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-3">
              <Avatar u={f.user} />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <span className="font-semibold">{f.user?.displayName ?? "Anonymous"}</span>{" "}
                  <span className="text-mute">called</span> <Chip tone={f.side === "YES" ? "lime" : "outline"}>{f.side}</Chip>
                  {f.stake != null && <span className="num ml-1 text-mute">{usd(f.stake)}</span>}
                </p>
                <p className="truncate text-sm text-white/80">{f.question}</p>
                <p className="text-[11px] text-mute">{timeAgo(f.createdAt)}</p>
              </div>
              {f.user && f.user.id !== me.data?.id && <CopyButton item={f} />}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function LeaderboardPage() {
  const board = useLeaderboard();
  return (
    <>
      <PageHeader title="Leaderboard" sub="Top callers by P&L. Private bettors show as Anonymous." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card className="overflow-hidden">
          <div className="grid grid-cols-[40px_1fr_auto] gap-3 border-b border-line px-4 py-2 text-[11px] uppercase tracking-widest text-mute md:grid-cols-[40px_1fr_100px_80px_80px_auto]">
            <span>#</span><span>Caller</span><span className="hidden text-right md:block">P&amp;L</span><span className="hidden text-right md:block">Win rate</span><span className="hidden text-right md:block">Bets</span><span />
          </div>
          {board.isLoading ? (
            <div className="space-y-2 p-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
          ) : !board.data?.length ? (
            <div className="p-4"><Empty title="No callers yet" body="Be the first on the board." /></div>
          ) : (
            board.data.map((r) => (
              <div key={r.rank} className="grid grid-cols-[40px_1fr_auto] items-center gap-3 border-b border-line px-4 py-3 last:border-0 md:grid-cols-[40px_1fr_100px_80px_80px_auto]">
                <span className={cx("num font-semibold", r.rank <= 3 ? "text-lime" : "text-mute")}>{r.rank}</span>
                <div className="flex min-w-0 items-center gap-2">
                  <Avatar u={r.user} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{r.user?.displayName ?? "Anonymous"}</p>
                    <p className="text-xs text-mute">
                      {r.user ? shortAddr(r.user.address) : "hidden"}
                      {r.user && r.user.streak > 0 && <span className="num ml-2">🔥 {r.user.streak}</span>}
                      <span className="num ml-2 md:hidden">{usd(r.pnl, { sign: true })}</span>
                    </p>
                  </div>
                </div>
                <span className={cx("num hidden text-right md:block", r.pnl >= 0 ? "text-lime" : "text-white/70")}>{usd(r.pnl, { sign: true })}</span>
                <span className="num hidden text-right text-sm md:block">{pct(r.winRate)}</span>
                <span className="num hidden text-right text-sm text-mute md:block">{r.bets}</span>
                <span>{r.user ? <FollowButton u={r.user} /> : <span className="block w-[72px]" />}</span>
              </div>
            ))
          )}
        </Card>
        <Feed />
      </div>
    </>
  );
}
