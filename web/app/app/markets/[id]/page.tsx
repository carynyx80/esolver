"use client";
import Link from "next/link";
import { FEES } from "@called/core";
import { useMarket, useMe, useMyBets } from "@/lib/client/hooks";
import { useRecordPrices } from "@/lib/client/tape";
import { MarketHeader, PriceChart, RecentCalls, TopOfBook, Delta } from "@/components/app/market";
import { PriceButton } from "@/components/app/bet-panel";
import { Countdown, Empty, PriceFlash, ProbBar, SideTag, Skeleton, Stat, StatStrip, Chip, cx } from "@/components/app/ui";
import { I } from "@/components/app/icons";
import { usd, cents, timeAgo, usdCompact } from "@/lib/format";

export default function MarketPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const market = useMarket(id);
  const me = useMe();
  const bets = useMyBets(undefined, !!me.data);
  const mine = bets.data?.filter((b) => b.marketId === id) ?? [];
  useRecordPrices(market.data ? [market.data] : undefined);
  const m = market.data;

  return (
    <div>
      <Link href="/app" className="caps mb-4 inline-flex items-center gap-1 text-[10px] text-mute hover:text-ink"><I.back width={13} height={13} /> The Board</Link>
      {market.isLoading ? (
        <div className="space-y-4"><Skeleton className="h-4 w-48" /><Skeleton className="h-16 w-4/5" /><Skeleton className="h-[200px]" /></div>
      ) : market.isError || !m ? (
        <Empty kicker="Off the board" title="Market not found." body="It may have closed or been removed." action={<Link href="/app" className="font-semibold underline underline-offset-4">Back to the board</Link>} />
      ) : (
        <div className="space-y-6">
          <MarketHeader m={m} />

          <div className="grid gap-px border border-rule-strong bg-rule-strong sm:grid-cols-2">
            <div className="bg-card p-4">
              <p className="caps text-[10px] text-mute">Call it</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <PriceButton m={m} side="YES" size="xl" />
                <PriceButton m={m} side="NO" size="xl" />
              </div>
              <p className="mt-2 text-[12px] text-mute">Adds to your bet slip. Quote includes spread; {FEES.BET_FEE_BPS / 100}% fee.</p>
            </div>
            <div className="flex flex-col justify-between bg-card p-4">
              <div className="flex items-baseline justify-between">
                <p className="caps text-[10px] text-mute">Chance YES</p>
                <Delta id={m.id} price={m.yesPrice} />
              </div>
              <PriceFlash value={m.yesPrice} className="mt-1 text-[48px] font-medium leading-none tracking-tight" />
              <ProbBar p={m.yesPrice} className="mt-3 h-1.5" />
            </div>
          </div>

          <StatStrip className="grid-cols-2 md:grid-cols-4">
            <Stat label="YES" value={cents(m.yesPrice)} />
            <Stat label="NO" value={cents(1 - m.yesPrice)} />
            <Stat label="Volume" value={usdCompact(m.volume)} />
            <Stat label="Closes in" value={<Countdown to={m.closesAt} />} />
          </StatStrip>

          <PriceChart m={m} />

          <div className="grid gap-6 lg:grid-cols-2">
            <TopOfBook m={m} />
            <RecentCalls marketId={m.id} />
          </div>

          <section aria-label="Your positions">
            <div className="flex items-end justify-between border-b border-rule-strong pb-1.5">
              <h2 className="caps text-ink">Your positions</h2>
              {mine.length > 0 && <Link href="/app/bets" className="caps text-[10px] text-mute hover:text-ink">All bets →</Link>}
            </div>
            {!me.data ? (
              <p className="py-5 text-[13px] text-mute">Sign in to see your positions here.</p>
            ) : !mine.length ? (
              <p className="py-5 text-[13px] text-mute">No positions yet. Your calls on this market will be filed here.</p>
            ) : (
              <table className="w-full text-[13px]">
                <tbody>
                  {mine.map((b) => (
                    <tr key={b.id} className="border-b border-rule">
                      <td className="py-2"><SideTag side={b.side} /></td>
                      <td className="num py-2">{usd(b.stake)}</td>
                      <td className="num py-2 text-ink-2">@ {cents(b.price)}</td>
                      <td className="py-2"><Chip tone={b.status === "WON" ? "yes" : b.status === "OPEN" ? "outline" : "mute"}>{b.status.replace("_", " ")}</Chip></td>
                      <td className={cx("num py-2 text-right text-[11px] text-mute")}>{timeAgo(b.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="border-t border-rule-strong pt-3 text-[13px] leading-relaxed text-ink-2">
            <h2 className="caps mb-1 text-ink">How fills work</h2>
            You&apos;re filled instantly at the quoted price from the house book. Quotes include a spread and a {FEES.BET_FEE_BPS / 100}% fee. The house hedges net exposure on the source venue in batches. Cash out any time until 30 minutes before close.
          </section>
        </div>
      )}
    </div>
  );
}
