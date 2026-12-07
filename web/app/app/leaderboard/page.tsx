"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { FeedItem, PublicUser } from "@called/core";
import { useFeed, useFollow, useFollowing, useLeaderboard, useMarkRead, useMe, useNotifications, usePlaceBet } from "@/lib/client/hooks";
import { useSettings, toast } from "@/lib/client/store";
import { usd, pct, shortAddr, timeAgo, toMicro } from "@/lib/format";
import { useRequireAuth } from "@/components/app/auth";
import { marketHref } from "@/components/app/market";
import { Button, Chip, Empty, PageHeader, SectionHead, Segmented, SideTag, Skeleton, Th, cx } from "@/components/app/ui";
import { I } from "@/components/app/icons";

function Avatar({ u }: { u: PublicUser | null }) {
  return (
    <span className={cx("num grid h-7 w-7 shrink-0 place-items-center rounded-sm text-[10px] font-bold", u ? "bg-ink text-paper" : "border border-dashed border-rule-strong text-mute")}>
      {u ? u.displayName.slice(0, 2).toUpperCase() : <I.eyeOff width={12} height={12} />}
    </span>
  );
}

function FollowButton({ u }: { u: PublicUser }) {
  const me = useMe();
  const following = useFollowing(!!me.data);
  const follow = useFollow();
  const requireAuth = useRequireAuth();
  if (me.data?.id === u.id) return <Chip tone="ink">You</Chip>;
  const isF = !!following.data?.some((f) => f.id === u.id);
  return (
    <Button size="xs" variant={isF ? "ink" : "outline"} className="w-[84px]" onClick={() => requireAuth(() => follow.mutate({ user: u, follow: !isF }))} aria-pressed={isF}>
      {isF ? <><I.check width={12} height={12} /> Following</> : "Follow"}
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
      size="xs"
      variant={done ? "ghost" : item.side === "YES" ? "yes" : "no"}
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
      {done ? <><I.check width={12} height={12} /> Copied</> : <><I.copy width={12} height={12} /> Copy <span className="num">{usd(stake, { decimals: 0 })}</span></>}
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
    <section id="copy" className="scroll-mt-20">
      <SectionHead
        serif
        title={<span className="inline-flex items-baseline gap-2">Copy feed {unreadCopy > 0 && <span className="num rounded-sm bg-signal px-1.5 py-0.5 font-sans text-[11px] font-bold text-white">{unreadCopy} new</span>}</span>}
        right={<Segmented className="mb-1" value={scope} onChange={setScope} options={[{ value: "following", label: "Following" }, { value: "all", label: "Everyone" }]} />}
      />
      {feed.isLoading ? (
        <div className="space-y-px pt-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16" />)}</div>
      ) : !items.length ? (
        <Empty
          kicker="Quiet on the wire"
          title={scope === "following" ? "Nobody you follow has called yet." : "No calls yet."}
          body={scope === "following" ? "Follow callers on the board to see their new bets here and copy them in one tap." : undefined}
          action={scope === "following" ? <Button size="sm" variant="outline" onClick={() => setScope("all")}>See everyone</Button> : undefined}
        />
      ) : (
        <ul className="bg-card">
          {items.slice(0, 30).map((f) => (
            <li key={f.id} className="flex items-start gap-3 border-b border-rule px-3 py-3">
              <Avatar u={f.user} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-1.5 text-[13px]">
                  <span className="font-semibold">{f.user?.displayName ?? "Anonymous"}</span>
                  <span className="text-mute">called</span>
                  <SideTag side={f.side} />
                  {f.stake != null && <span className="num text-ink-2">{usd(f.stake)}</span>}
                  <span className="num ml-auto text-[11px] text-mute">{timeAgo(f.createdAt)}</span>
                </p>
                <Link href={marketHref(f.marketId)} className="mt-0.5 line-clamp-2 text-[13px] text-ink-2 hover:text-ink hover:underline">{f.question}</Link>
                {f.user && f.user.id !== me.data?.id && <div className="mt-2"><CopyButton item={f} /></div>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function LeaderboardPage() {
  const board = useLeaderboard();
  return (
    <>
      <PageHeader kicker="The floor" title="Top of the board" sub="Callers ranked by P&L. Private bettors are listed as Anonymous." />
      <div className="grid gap-8 2xl:grid-cols-[minmax(0,1fr)_400px]">
        <section>
          <SectionHead title="Leaderboard" right={<span className="caps mb-0.5 text-[10px] text-mute">All time</span>} />
          {board.isLoading ? (
            <div className="space-y-px pt-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
          ) : !board.data?.length ? (
            <Empty kicker="Empty floor" title="No callers yet." body="Be the first on the board." />
          ) : (
            <div className="overflow-x-auto bg-card">
              <table className="w-full min-w-[560px] border-collapse text-[13px]">
                <thead><tr className="bg-paper"><Th className="w-10 pl-3">#</Th><Th>Caller</Th><Th align="right">P&amp;L</Th><Th align="right">Win rate</Th><Th align="right">Bets</Th><Th align="right">Streak</Th><Th align="right" className="pr-3" /></tr></thead>
                <tbody>
                  {board.data.map((r) => (
                    <tr key={r.rank} className={cx("border-t border-rule transition-colors duration-150 hover:bg-paper-2/60", r.rank <= 3 && "bg-paper/60")}>
                      <td className={cx("num py-2.5 pl-3 font-semibold", r.rank === 1 ? "text-signal" : r.rank <= 3 ? "text-ink" : "text-mute")}>{String(r.rank).padStart(2, "0")}</td>
                      <td className="py-2.5 pr-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar u={r.user} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">{r.user?.displayName ?? "Anonymous"}</p>
                            <p className="num text-[11px] text-mute">{r.user ? shortAddr(r.user.address) : "hidden"}</p>
                          </div>
                        </div>
                      </td>
                      <td className={cx("num px-3 py-2.5 text-right font-semibold", r.pnl > 0 ? "text-yes" : r.pnl < 0 ? "text-no" : "text-ink-2")}>{usd(r.pnl, { sign: true })}</td>
                      <td className="num px-3 py-2.5 text-right">{pct(r.winRate)}</td>
                      <td className="num px-3 py-2.5 text-right text-ink-2">{r.bets}</td>
                      <td className="num px-3 py-2.5 text-right text-ink-2">{r.user?.streak ? r.user.streak : "—"}</td>
                      <td className="py-2.5 pl-3 pr-3 text-right">{r.user ? <FollowButton u={r.user} /> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <Feed />
      </div>
    </>
  );
}
