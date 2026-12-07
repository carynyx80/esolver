"use client";
import Link from "next/link";
import { useMarket, useMyBets } from "@/lib/client/hooks";
import { MarketHeader } from "@/components/app/market";
import { BetPanel } from "@/components/app/bet-panel";
import { Card, Empty, Skeleton, Chip } from "@/components/app/ui";
import { I } from "@/components/app/icons";
import { usd, cents, timeAgo } from "@/lib/format";
import { useMe } from "@/lib/client/hooks";

export default function MarketPage({ params }: { params: { id: string } }) {
  const id = decodeURIComponent(params.id);
  const market = useMarket(id);
  const me = useMe();
  const bets = useMyBets(undefined, !!me.data);
  const mine = bets.data?.filter((b) => b.marketId === id) ?? [];

  return (
    <div>
      <Link href="/app" className="mb-4 inline-flex items-center gap-1 text-sm text-mute hover:text-white"><I.back width={16} height={16} /> Markets</Link>
      {market.isLoading ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]"><Skeleton className="h-64" /><Skeleton className="h-96" /></div>
      ) : market.isError || !market.data ? (
        <Empty title="Market not found" body="It may have closed or been removed." action={<Link href="/app" className="text-lime underline">Back to markets</Link>} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-6">
            <MarketHeader m={market.data} />
            <Card className="p-5">
              <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-mute">Your positions here</h3>
              {!mine.length ? (
                <p className="text-sm text-mute">No positions yet.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {mine.map((b) => (
                    <li key={b.id} className="flex items-center justify-between py-2 text-sm">
                      <span className="flex items-center gap-2"><Chip tone={b.side === "YES" ? "lime" : "outline"}>{b.side}</Chip><span className="num">{usd(b.stake)} @ {cents(b.price)}</span></span>
                      <span className="flex items-center gap-2 text-mute"><Chip>{b.status}</Chip>{timeAgo(b.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="p-5 text-sm text-mute">
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-widest">How fills work</h3>
              You&apos;re filled instantly at the quoted price from the house book. Quotes include a spread and a 1.5% fee. The house hedges net exposure on the source venue in batches. Cash out any time until 30 minutes before close.
            </Card>
          </div>
          <Card className="h-fit p-5 xl:sticky xl:top-24"><BetPanel market={market.data} /></Card>
        </div>
      )}
    </div>
  );
}
