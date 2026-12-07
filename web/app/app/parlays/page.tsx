"use client";
import { useEffect, useState } from "react";
import { FEES, LIMITS, type Parlay } from "@called/core";
import { useMarketMap, useMarkets, useMe, useMyParlays } from "@/lib/client/hooks";
import { useSlip } from "@/lib/client/store";
import { usd, cents, timeAgo, usdCompact } from "@/lib/format";
import { PriceButton } from "@/components/app/bet-panel";
import { BetSlip } from "@/components/app/slip";
import { Chip, Countdown, Empty, PageHeader, PriceFlash, ProbBar, SectionHead, SideTag, Skeleton, cx } from "@/components/app/ui";
import { I } from "@/components/app/icons";

function Picker() {
  const markets = useMarkets();
  const [q, setQ] = useState("");
  const list = (markets.data ?? []).filter((m) => m.status === "OPEN" && (!q || m.question.toLowerCase().includes(q.toLowerCase()))).slice(0, 40);
  return (
    <section>
      <SectionHead
        title="Add legs"
        right={
          <label className="relative">
            <I.search width={13} height={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-mute" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" aria-label="Filter markets" className="mb-1 h-7 w-40 rounded-sm border border-rule bg-card pl-7 pr-2 text-[12px] placeholder:text-mute focus:border-ink focus:outline-none" />
          </label>
        }
      />
      {markets.isLoading ? (
        <div className="space-y-px pt-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : !list.length ? (
        <Empty kicker="Nothing on the wire" title="No markets match." />
      ) : (
        <ul className="bg-card">
          {list.map((m) => (
            <li key={m.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-b border-rule px-3 py-2.5 sm:grid-cols-[1fr_72px_auto]">
              <div className="min-w-0">
                <p className="caps text-[10px] text-mute">{m.category} · <Countdown to={m.closesAt} className="normal-case tracking-normal" /></p>
                <p className="line-clamp-2 text-[13.5px] font-medium leading-snug">{m.question}</p>
              </div>
              <div className="hidden sm:block">
                <PriceFlash value={m.yesPrice} className="text-[13px] font-semibold" />
                <ProbBar p={m.yesPrice} className="mt-1" />
              </div>
              <div className="col-span-2 grid grid-cols-2 gap-1.5 sm:col-span-1 sm:w-[196px]">
                <PriceButton m={m} side="YES" size="sm" />
                <PriceButton m={m} side="NO" size="sm" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LegResult({ r }: { r?: "WON" | "LOST" | "VOID" | null }) {
  if (r === "WON") return <Chip tone="yes">Won</Chip>;
  if (r === "LOST") return <Chip>Lost</Chip>;
  if (r === "VOID") return <Chip>Void</Chip>;
  return <Chip tone="outline">Pending</Chip>;
}

function MyParlays() {
  const me = useMe();
  const parlays = useMyParlays(!!me.data);
  const map = useMarketMap();
  if (!me.data) return null;
  return (
    <section className="mt-10">
      <SectionHead serif title="Your parlays" right={<span className="caps mb-1 text-[10px] text-mute">{parlays.data?.length ?? 0} on file</span>} />
      {parlays.isLoading ? <Skeleton className="mt-3 h-40" /> : !parlays.data?.length ? (
        <Empty kicker="No tickets filed" title="No parlays yet." body="Combine two to five calls for a bigger multiple." />
      ) : (
        <div className="grid gap-4 pt-4 lg:grid-cols-2">
          {parlays.data.map((p: Parlay) => (
            <article key={p.id} className={cx("border bg-card", p.status === "WON" ? "border-yes" : "border-rule-strong")}>
              <header className="flex items-center gap-2 border-b border-rule px-3 py-2">
                <Chip tone={p.status === "WON" ? "yes" : p.status === "OPEN" ? "signal" : "mute"}>{p.status.replace("_", " ")}</Chip>
                <span className="num text-[11px] text-mute">{p.legs.length} legs · {timeAgo(p.createdAt)}</span>
                {p.private && <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-mute"><I.eyeOff width={11} height={11} />anon</span>}
              </header>
              <ul>
                {p.legs.map((l) => (
                  <li key={l.marketId} className="flex items-center gap-2 border-b border-rule px-3 py-2 text-[13px]">
                    <SideTag side={l.side} />
                    <span className="min-w-0 flex-1 truncate">{map.get(l.marketId)?.question ?? l.marketId}</span>
                    <span className="num text-[12px] text-ink-2">{cents(l.price)}</span>
                    <LegResult r={l.result} />
                  </li>
                ))}
              </ul>
              <footer className="flex items-baseline justify-between px-3 py-2.5 text-[13px]">
                <span className="text-ink-2">Stake <span className="num font-semibold text-ink">{usd(p.stake)}</span></span>
                <span className="text-ink-2">{p.status === "OPEN" ? "To win" : "Paid"} <span className={cx("num font-semibold", p.status === "WON" || p.status === "OPEN" ? "text-yes" : "text-ink")}>{usd(p.status === "OPEN" ? p.potentialPayout : p.payout)}</span></span>
              </footer>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export default function ParlaysPage() {
  const setMode = useSlip((s) => s.setMode);
  // landing here means the user wants to build a parlay
  useEffect(() => setMode("parlay"), [setMode]);
  return (
    <>
      <PageHeader
        kicker="Trade"
        title="Parlays"
        sub={<>Two to five legs. Odds multiply. <span className="num">{FEES.PARLAY_FEE_BPS / 100}%</span> fee. Max payout <span className="num">{usdCompact(LIMITS.PARLAY_MAX_PAYOUT)}</span>.</>}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-1">
        <div className="order-2 min-w-0 lg:order-1"><Picker /></div>
        <div className="order-1 lg:order-2 xl:hidden"><div className="lg:sticky lg:top-[68px]"><BetSlip variant="inline" /></div></div>
      </div>
      <MyParlays />
    </>
  );
}
