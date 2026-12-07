"use client";
import Link from "next/link";
import { useMemo } from "react";
import { MICRO, type Market, type MarketSourceName } from "@called/core";
import { useFeed, useMarkets, useQuote } from "@/lib/client/hooks";
import { useHistory, useSessionDelta } from "@/lib/client/tape";
import { usdCompact, pct, dateTime, cents, delta as fmtDelta, usd, timeAgo, msLeft } from "@/lib/format";
import { PriceButton } from "./bet-panel";
import { Chip, Countdown, cx, LiveDot, PriceFlash, ProbBar, SideTag, Skeleton, Th, useNow } from "./ui";

export const SOURCE_LABEL: Record<MarketSourceName, string> = { hyperliquid: "Hyperliquid", polymarket: "Polymarket", paper: "CALLED paper oracle" };
export const marketHref = (id: string) => `/app/markets/${encodeURIComponent(id)}`;

export function MarketStatusChip({ m }: { m: Market }) {
  if (m.status === "OPEN") return <span className="caps inline-flex items-center gap-1.5 text-[10px] text-signal-ink"><LiveDot />Live</span>;
  if (m.status === "RESOLVED") return <Chip tone={m.resolution === "YES" ? "yes" : "no"}>Resolved {m.resolution}</Chip>;
  return <Chip>{m.status}</Chip>;
}

export function Delta({ id, price, className }: { id: string; price: number; className?: string }) {
  const d = useSessionDelta(id, price);
  return <span className={cx("num text-[12px]", d > 0.0005 ? "text-yes" : d < -0.0005 ? "text-no" : "text-mute", className)}>{fmtDelta(d)}</span>;
}

/* ------------------------------------------------------------------ */
/* Ticker tape                                                         */
/* ------------------------------------------------------------------ */
export function Ticker() {
  const markets = useMarkets();
  const items = useMemo(() => (markets.data ?? []).filter((m) => m.status === "OPEN").sort((a, b) => b.volume - a.volume).slice(0, 14), [markets.data]);
  if (!items.length) return <div className="hidden h-8 border-b border-rule bg-card md:block" />;
  const row = (k: string) => (
    <div className="flex shrink-0 items-center" aria-hidden={k === "b"}>
      {items.map((m) => (
        <Link key={k + m.id} href={marketHref(m.id)} tabIndex={k === "b" ? -1 : undefined} className="flex h-8 items-center gap-2 border-r border-rule px-4 text-[12px] hover:bg-paper-2">
          <span className="max-w-[220px] truncate text-ink-2">{m.question}</span>
          <span className="num font-semibold text-ink">{cents(m.yesPrice)}</span>
          <Delta id={m.id} price={m.yesPrice} />
        </Link>
      ))}
    </div>
  );
  return (
    <div className="relative hidden h-8 overflow-hidden border-b border-rule bg-card md:block" aria-label="Market ticker">
      <div className="absolute inset-y-0 left-0 z-10 flex items-center gap-1.5 border-r border-rule-strong bg-ink px-3 text-paper">
        <LiveDot /><span className="caps text-[10px]">Tape</span>
      </div>
      <div className="flex w-max animate-marquee pl-[72px] hover:[animation-play-state:paused]">{row("a")}{row("b")}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Markets table (desktop) + compact rows/cards (mobile)               */
/* ------------------------------------------------------------------ */
export type SortKey = "closes" | "yes" | "volume" | "move";
export type SortDir = "asc" | "desc";

export function MarketTable({ markets, sort, dir, onSort }: { markets: Market[]; sort: SortKey; dir: SortDir; onSort: (k: SortKey) => void }) {
  const s = (k: SortKey) => (sort === k ? dir : null);
  return (
    <div className="overflow-x-auto border-y border-rule-strong bg-card">
      <table className="w-full min-w-[760px] border-collapse text-sm">
        <thead>
          <tr className="bg-paper">
            <Th className="pl-4">Market</Th>
            <Th onClick={() => onSort("yes")} sorted={s("yes")}>YES %</Th>
            <Th align="right" onClick={() => onSort("move")} sorted={s("move")}>Move</Th>
            <Th align="center">Call it</Th>
            <Th align="right" onClick={() => onSort("volume")} sorted={s("volume")}>Volume</Th>
            <Th align="right" className="pr-4" onClick={() => onSort("closes")} sorted={s("closes")}>Closes</Th>
          </tr>
        </thead>
        <tbody>
          {markets.map((m, i) => <MarketTr key={m.id} m={m} alt={i % 2 === 1} />)}
        </tbody>
      </table>
    </div>
  );
}

function MarketTr({ m, alt }: { m: Market; alt: boolean }) {
  return (
    <tr className={cx("group border-t border-rule transition-colors duration-150 hover:bg-paper-2", alt && "bg-paper/50")}>
      <td className="py-2.5 pl-4 pr-3 align-middle">
        <Link href={marketHref(m.id)} className="block min-w-0">
          <span className="caps flex items-center gap-2 text-[10px] text-mute">
            {m.category}
            {m.status !== "OPEN" && <Chip className="!py-0">{m.status}</Chip>}
          </span>
          <span className="mt-0.5 line-clamp-2 text-[14px] font-medium leading-snug text-ink group-hover:underline group-hover:decoration-rule-strong group-hover:underline-offset-2">{m.question}</span>
        </Link>
      </td>
      <td className="px-3 py-2.5 align-middle">
        <div className="w-[92px]">
          <PriceFlash value={m.yesPrice} className="text-[15px] font-semibold" />
          <ProbBar p={m.yesPrice} className="mt-1" />
        </div>
      </td>
      <td className="px-3 py-2.5 text-right align-middle"><Delta id={m.id} price={m.yesPrice} /></td>
      <td className="w-[208px] px-3 py-2.5 align-middle">
        <div className="flex gap-1.5">
          <PriceButton m={m} side="YES" className="w-[88px] shrink-0" />
          <PriceButton m={m} side="NO" className="w-[88px] shrink-0" />
        </div>
      </td>
      <td className="num px-3 py-2.5 text-right align-middle text-[13px] text-ink-2">{usdCompact(m.volume)}</td>
      <td className="px-3 py-2.5 pr-4 text-right align-middle text-[13px]"><Countdown to={m.closesAt} /></td>
    </tr>
  );
}

/** Compact list row for phones (and the "rows" view). */
export function MarketListRow({ m }: { m: Market }) {
  return (
    <div className="border-b border-rule bg-card px-3 py-3">
      <Link href={marketHref(m.id)} className="block">
        <div className="flex items-center justify-between gap-2">
          <span className="caps text-[10px] text-mute">{m.category}</span>
          <span className="flex items-center gap-2 text-[12px]"><span className="num text-mute">{usdCompact(m.volume)}</span><Countdown to={m.closesAt} /></span>
        </div>
        <p className="mt-1 text-[14.5px] font-medium leading-snug text-ink">{m.question}</p>
      </Link>
      <div className="mt-2.5 flex items-center gap-3">
        <div className="w-[64px] shrink-0">
          <PriceFlash value={m.yesPrice} className="text-[15px] font-semibold" />
          <ProbBar p={m.yesPrice} className="mt-1" />
        </div>
        <div className="grid flex-1 grid-cols-2 gap-1.5">
          <PriceButton m={m} side="YES" />
          <PriceButton m={m} side="NO" />
        </div>
      </div>
    </div>
  );
}

/** Compact paper card (card view). */
export function MarketCard({ m }: { m: Market }) {
  return (
    <article className="flex h-full flex-col border border-rule bg-card transition-colors duration-150 hover:border-rule-strong">
      <Link href={marketHref(m.id)} className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="caps text-[10px] text-mute">{m.category}</span>
          <Countdown to={m.closesAt} className="text-[12px]" />
        </div>
        <h3 className="mt-2 line-clamp-3 font-serif text-[22px] leading-[1.02] tracking-display text-ink">{m.question}</h3>
        <div className="mt-auto pt-4">
          <div className="flex items-baseline justify-between">
            <span><PriceFlash value={m.yesPrice} className="text-[26px] font-medium tracking-tight" /> <span className="caps text-[10px] text-mute">YES</span></span>
            <span className="flex items-center gap-2 text-[12px]"><Delta id={m.id} price={m.yesPrice} /><span className="num text-mute">{usdCompact(m.volume)}</span></span>
          </div>
          <ProbBar p={m.yesPrice} className="mt-2" />
        </div>
      </Link>
      <div className="grid grid-cols-2 gap-1.5 border-t border-rule p-2">
        <PriceButton m={m} side="YES" />
        <PriceButton m={m} side="NO" />
      </div>
    </article>
  );
}

export function MarketTableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="border-y border-rule-strong bg-card">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-t border-rule px-4 py-3 first:border-t-0">
          <div className="flex-1 space-y-1.5"><Skeleton className="h-2.5 w-16" /><Skeleton className="h-3.5 w-4/5" /></div>
          <Skeleton className="hidden h-6 w-20 md:block" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-24" />
          <Skeleton className="hidden h-3 w-12 md:block" />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Closing soon strip                                                  */
/* ------------------------------------------------------------------ */
export function ClosingSoon({ markets }: { markets: Market[] }) {
  const now = useNow();
  const soon = useMemo(() => {
    const t = now ?? Date.now();
    return markets.filter((m) => m.status === "OPEN" && msLeft(m.closesAt, t) > 0 && msLeft(m.closesAt, t) < 24 * 3600_000)
      .sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt)).slice(0, 8);
  }, [markets, now === null]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!soon.length) return null;
  return (
    <section className="mb-6" aria-label="Closing soon">
      <div className="flex items-end justify-between border-b border-rule-strong pb-1.5">
        <h2 className="caps flex items-center gap-2 text-ink"><span className="h-2 w-2 bg-signal" aria-hidden />Closing soon</h2>
        <span className="caps text-[10px] text-mute">Next 24 hours</span>
      </div>
      <div className="-mx-4 flex snap-x overflow-x-auto px-4 md:mx-0 md:px-0">
        {soon.map((m) => (
          <div key={m.id} className="flex w-[232px] shrink-0 snap-start flex-col border-b border-r border-rule bg-card p-3 first:border-l">
            <div className="flex items-center justify-between">
              <Countdown to={m.closesAt} className="text-[13px] font-semibold" />
              <span className="caps text-[10px] text-mute">{m.category}</span>
            </div>
            <Link href={marketHref(m.id)} className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-[13px] font-medium leading-snug text-ink hover:underline">{m.question}</Link>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <PriceButton m={m} side="YES" size="sm" />
              <PriceButton m={m} side="NO" size="sm" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Market detail pieces                                                */
/* ------------------------------------------------------------------ */
export function MarketHeader({ m }: { m: Market }) {
  return (
    <header className="border-b border-rule-strong pb-5">
      <div className="caps flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-mute">
        <span className="text-ink">{m.category}</span>
        <span aria-hidden>·</span>
        <MarketStatusChip m={m} />
        <span aria-hidden>·</span>
        <span>Source: {SOURCE_LABEL[m.source] ?? m.source}</span>
      </div>
      <h1 className="mt-3 font-serif text-[38px] leading-[0.95] tracking-display text-ink md:text-[56px]">{m.question}</h1>
      <p className="mt-3 text-[13px] text-ink-2">
        Settled by {SOURCE_LABEL[m.source] ?? m.source}&apos;s official result · closes <span className="num">{dateTime(m.closesAt)}</span> · cash-out stops 30 min before close.
      </p>
    </header>
  );
}

/** Price history sampled client-side since page load. */
export function PriceChart({ m }: { m: Market }) {
  const hist = useHistory(m.id);
  const pts = hist.length ? hist : [{ t: Date.now(), p: m.yesPrice }];
  const W = 640, H = 200, PAD = 8;
  const ps = pts.map((x) => x.p);
  let lo = Math.min(...ps), hi = Math.max(...ps);
  const span = Math.max(0.02, hi - lo);
  lo = Math.max(0, lo - span * 0.25); hi = Math.min(1, hi + span * 0.25);
  const t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, t0 + 1);
  const x = (t: number) => (pts.length < 2 ? W : PAD + ((t - t0) / (t1 - t0)) * (W - PAD * 2));
  const y = (p: number) => PAD + (1 - (p - lo) / (hi - lo)) * (H - PAD * 2);
  const d = pts.length < 2 ? `M0 ${y(pts[0].p)} H${W}` : pts.map((pt, i) => `${i ? "L" : "M"}${x(pt.t).toFixed(1)} ${y(pt.p).toFixed(1)}`).join(" ");
  const grid = [0.25, 0.5, 0.75].map((f) => lo + (hi - lo) * f);
  const first = pts[0].p, last = pts[pts.length - 1].p;
  const chg = last - first;
  return (
    <section aria-label="Price history">
      <div className="flex items-end justify-between border-b border-rule-strong pb-1.5">
        <h2 className="caps text-ink">YES price</h2>
        <span className="flex items-center gap-3 text-[12px]">
          <span className={cx("num", chg > 0 ? "text-yes" : chg < 0 ? "text-no" : "text-mute")}>{fmtDelta(chg)}{Math.abs(chg) >= 0.0005 ? "¢" : ""}</span>
          <span className="caps text-[10px] text-mute">Since you opened · {pts.length} samples</span>
        </span>
      </div>
      <div className="relative mt-2 h-[200px] border-b border-rule bg-card">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" role="img" aria-label={`YES price history, now ${cents(last)}`}>
          {grid.map((g) => <line key={g} x1={0} x2={W} y1={y(g)} y2={y(g)} stroke="#D8D2C3" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeDasharray="2 4" />)}
          <path d={d} fill="none" stroke="#121212" strokeWidth={1.75} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex flex-col justify-between py-1 pr-1.5 text-right">
          {[hi, (hi + lo) / 2, lo].map((v, i) => <span key={i} className="num text-[10px] text-mute">{cents(v)}</span>)}
        </div>
        <span className="num absolute rounded-sm bg-ink px-1.5 py-0.5 text-[11px] font-semibold text-paper" style={{ right: 36, top: `calc(${(y(last) / H) * 100}% - 10px)` }}>{cents(last)}</span>
        {pts.length < 3 && <p className="caps absolute bottom-2 left-3 text-[10px] text-mute">Sampling the tape… new points every few seconds</p>}
      </div>
    </section>
  );
}

/** Top of book from the house quote (the source's full depth isn't published to the app). */
export function TopOfBook({ m }: { m: Market }) {
  const stake = 100 * MICRO;
  const yes = useQuote(m.status === "OPEN" ? m.id : undefined, "YES", stake);
  const no = useQuote(m.status === "OPEN" ? m.id : undefined, "NO", stake);
  const yesAsk = yes.data?.price, noAsk = no.data?.price;
  const rows = [
    { side: "YES" as const, bid: noAsk != null ? 1 - noAsk : null, ask: yesAsk ?? null },
    { side: "NO" as const, bid: yesAsk != null ? 1 - yesAsk : null, ask: noAsk ?? null },
  ];
  return (
    <section aria-label="Order book snapshot">
      <div className="flex items-end justify-between border-b border-rule-strong pb-1.5">
        <h2 className="caps text-ink">Top of book</h2>
        <span className="caps text-[10px] text-mute">House quote · $100</span>
      </div>
      <table className="w-full text-[13px]">
        <thead><tr><Th className="pl-0">Side</Th><Th align="right">Bid</Th><Th align="right">Mid</Th><Th align="right">Ask</Th><Th align="right" className="pr-0">Spread</Th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const mid = r.side === "YES" ? m.yesPrice : 1 - m.yesPrice;
            return (
              <tr key={r.side} className="border-t border-rule">
                <td className="py-2"><SideTag side={r.side} /></td>
                <td className="num py-2 text-right">{r.bid != null ? cents(r.bid) : "—"}</td>
                <td className="num py-2 text-right text-ink-2">{cents(mid)}</td>
                <td className="num py-2 text-right font-semibold">{r.ask != null ? cents(r.ask) : "—"}</td>
                <td className="num py-2 text-right text-mute">{r.ask != null && r.bid != null ? cents(r.ask - r.bid) : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-mute">Fills come from the house book; net exposure is hedged on {SOURCE_LABEL[m.source] ?? m.source}. Full source depth isn&apos;t published here.</p>
    </section>
  );
}

export function RecentCalls({ marketId }: { marketId: string }) {
  const feed = useFeed();
  const items = (feed.data ?? []).filter((f) => f.marketId === marketId).slice(0, 12);
  return (
    <section aria-label="Recent calls">
      <div className="flex items-end justify-between border-b border-rule-strong pb-1.5">
        <h2 className="caps text-ink">Recent calls</h2>
        <span className="caps flex items-center gap-1.5 text-[10px] text-mute"><LiveDot />Public feed</span>
      </div>
      {feed.isLoading ? (
        <div className="space-y-2 pt-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-6" />)}</div>
      ) : !items.length ? (
        <p className="py-6 text-center text-[13px] text-mute">No public calls on this one yet. Be first on the record.</p>
      ) : (
        <ul>
          {items.map((f) => (
            <li key={f.id} className="flex items-center gap-3 border-b border-rule py-2 text-[13px]">
              <SideTag side={f.side} />
              <span className="min-w-0 flex-1 truncate">{f.user?.displayName ?? <span className="text-mute">Anonymous</span>}</span>
              <span className="num text-ink-2">{f.stake != null ? usd(f.stake) : "—"}</span>
              <span className="num w-16 text-right text-[11px] text-mute">{timeAgo(f.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ImpliedLine({ m }: { m: Market }) {
  return <span className="num text-[12px] text-mute">YES {pct(m.yesPrice)} · NO {pct(1 - m.yesPrice)}</span>;
}
