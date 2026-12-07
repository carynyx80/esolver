"use client";
import { useEffect, useMemo, useState } from "react";
import { useEnterApp } from "@/components/cinematic/EnterAppProvider";
import type { BoardMarket } from "./board-types";
import { countdown, noCents, pct, yesCents } from "./format";
import s from "./marketing.module.css";

/** One clock per widget. Starts at the server snapshot time so the first client render matches the HTML. */
function useNow(initial: number) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}

function Countdown({ closesAt, now, className = "" }: { closesAt: string; now: number; className?: string }) {
  const c = countdown(closesAt, now);
  return <span className={`num whitespace-nowrap ${c.urgent ? "text-signal" : "text-ink-2"} ${className}`}>{c.label}</span>;
}

function ProbBar({ p, className = "" }: { p: number; className?: string }) {
  return (
    <span className={`block h-[5px] overflow-hidden rounded-[1px] bg-paper-3 ${className}`} aria-hidden>
      <span className="block h-full bg-yes" style={{ width: `${Math.round(p * 100)}%` }} />
    </span>
  );
}

function PriceButtons({ p, size = "md", question }: { p: number; size?: "sm" | "md"; question: string }) {
  const { enter } = useEnterApp();
  const h = size === "sm" ? "h-8 min-w-[64px] px-2 text-[12px]" : "h-9 min-w-[76px] px-2.5 text-[13px]";
  return (
    <div className="flex gap-1.5">
      <button
        type="button"
        onClick={enter}
        aria-label={`Buy YES at ${yesCents(p)} cents: ${question}`}
        className={`num inline-flex items-center justify-center gap-1 rounded-sm bg-yes-soft font-medium text-yes-ink transition-colors duration-150 hover:bg-yes hover:text-white ${h}`}
      >
        YES <span className="font-semibold">{yesCents(p)}¢</span>
      </button>
      <button
        type="button"
        onClick={enter}
        aria-label={`Buy NO at ${noCents(p)} cents: ${question}`}
        className={`num inline-flex items-center justify-center gap-1 rounded-sm bg-no-soft font-medium text-no-ink transition-colors duration-150 hover:bg-no hover:text-white ${h}`}
      >
        NO <span className="font-semibold">{noCents(p)}¢</span>
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ hero: top of the board */

export function TopBoard({ markets, snapshotAt }: { markets: BoardMarket[]; snapshotAt: number }) {
  const now = useNow(snapshotAt);
  return (
    <ol className="divide-y divide-rule">
      {markets.map((m, i) => (
        <li key={m.id} className="grid grid-cols-[18px_1fr] gap-x-3 py-3.5 first:pt-3">
          <span className="num pt-[3px] text-[11px] text-mute">{String(i + 1).padStart(2, "0")}</span>
          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
              <p className="line-clamp-2 text-[14px] font-medium leading-snug text-ink">{m.question}</p>
              <Countdown closesAt={m.closesAt} now={now} className="pt-[2px] text-[11.5px]" />
            </div>
            <div className="mt-2.5 flex items-center gap-3">
              <span className="num w-9 text-[13px] font-semibold text-ink">{pct(m.yesPrice)}</span>
              <ProbBar p={m.yesPrice} className="min-w-[40px] flex-1" />
              <PriceButtons p={m.yesPrice} size="sm" question={m.question} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------------ the board */

type Sort = "closing" | "contested" | "favourite";
const SORTS: { id: Sort; label: string }[] = [
  { id: "closing", label: "Closing soon" },
  { id: "contested", label: "Toss-ups" },
  { id: "favourite", label: "Favourites" },
];

export function Board({ markets, snapshotAt, source }: { markets: BoardMarket[]; snapshotAt: number; source: string }) {
  const now = useNow(snapshotAt);
  const cats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const m of markets) counts.set(m.category, (counts.get(m.category) ?? 0) + 1);
    return [["All", markets.length] as const, ...Array.from(counts.entries())];
  }, [markets]);
  const [cat, setCat] = useState("All");
  const [sort, setSort] = useState<Sort>("closing");

  const rows = useMemo(() => {
    const r = cat === "All" ? [...markets] : markets.filter((m) => m.category === cat);
    if (sort === "closing") r.sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt));
    if (sort === "contested") r.sort((a, b) => Math.abs(a.yesPrice - 0.5) - Math.abs(b.yesPrice - 0.5));
    if (sort === "favourite") r.sort((a, b) => Math.max(b.yesPrice, 1 - b.yesPrice) - Math.max(a.yesPrice, 1 - a.yesPrice));
    return r;
  }, [markets, cat, sort]);

  return (
    <div>
      {/* controls */}
      <div className="flex flex-col gap-3 border-b border-rule-strong md:flex-row md:items-end md:justify-between">
        <div role="tablist" aria-label="Category" className={`${s.rail} -mb-px flex overflow-x-auto`}>
          {cats.map(([c, n]) => (
            <button
              key={c}
              role="tab"
              aria-selected={cat === c}
              onClick={() => setCat(c)}
              className={`caps flex shrink-0 items-center gap-1.5 border-b-2 px-3 pb-2.5 pt-1 !text-[11.5px] transition-colors duration-150 first:pl-0 ${
                cat === c ? "border-signal text-ink" : "border-transparent text-mute hover:text-ink"
              }`}
            >
              {c}
              <span className="num text-[10.5px] font-normal text-mute">{n}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 pb-2.5" aria-label="Sort">
          <span className="caps mr-2 hidden !text-[10px] text-mute sm:inline">Sort</span>
          {SORTS.map((o) => (
            <button
              key={o.id}
              onClick={() => setSort(o.id)}
              aria-pressed={sort === o.id}
              className={`rounded-sm px-2 py-1 text-[12px] font-medium transition-colors duration-150 ${sort === o.id ? "bg-ink text-paper" : "text-ink-2 hover:bg-paper-2"}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* header row */}
      <div className="caps hidden grid-cols-[40px_minmax(0,1fr)_200px_96px_184px] items-center gap-6 border-b border-rule py-2 !text-[10px] text-mute md:grid">
        <span>No.</span>
        <span>Market</span>
        <span>Chance (YES)</span>
        <span className="text-right">Closes</span>
        <span className="text-right">Trade · mid</span>
      </div>

      <ul>
        {rows.map((m, i) => (
          <li
            key={m.id}
            className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 gap-y-3 border-b border-rule py-3.5 even:bg-paper-2/60 md:grid-cols-[40px_minmax(0,1fr)_200px_96px_184px] md:items-center md:gap-6 md:py-3"
          >
            <span className="num text-[12px] text-mute md:text-[12.5px]">{String(i + 1).padStart(2, "0")}</span>
            <div className="min-w-0">
              <p className="text-[14.5px] font-medium leading-snug text-ink">{m.question}</p>
              <p className="caps mt-1 !text-[10px] text-mute">
                {m.category}
                <span className="md:hidden">
                  {" · "}
                  <Countdown closesAt={m.closesAt} now={now} className="!tracking-normal" />
                </span>
              </p>
            </div>
            <div className="col-start-2 flex items-center gap-3 md:contents">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="num w-10 text-[14px] font-semibold">{pct(m.yesPrice)}</span>
                <ProbBar p={m.yesPrice} className="min-w-[32px] flex-1" />
              </div>
              <Countdown closesAt={m.closesAt} now={now} className="hidden text-right text-[13px] md:block" />
              <div className="md:flex md:justify-end">
                <PriceButtons p={m.yesPrice} question={m.question} />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className="caps mt-3 flex flex-wrap justify-between gap-2 !text-[10px] !font-medium text-mute">
        <span>Prices are mid probabilities · fills include a 1% half-spread and fee</span>
        <span>
          Source: <span className="text-ink-2">{source}</span> · snapshot every 30s
        </span>
      </p>
    </div>
  );
}
