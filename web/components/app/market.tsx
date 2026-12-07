"use client";
import Link from "next/link";
import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Market, Side } from "@called/core";
import { usdCompact, pct, dateTime } from "@/lib/format";
import { BetPanel } from "./bet-panel";
import { Chip, Countdown, cx, LiveDot, PriceFlash, Skeleton } from "./ui";
import { I } from "./icons";

export function MarketStatusChip({ m }: { m: Market }) {
  if (m.status === "OPEN") return <Chip tone="outline" className="border-lime/50 text-lime"><LiveDot /> Live</Chip>;
  if (m.status === "RESOLVED") return <Chip tone={m.resolution === "YES" ? "lime" : "white"}>Resolved {m.resolution}</Chip>;
  return <Chip>{m.status}</Chip>;
}

function ProbBar({ p }: { p: number }) {
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-white/15" aria-hidden>
      <motion.div className="absolute inset-y-0 left-0 rounded-full bg-lime" animate={{ width: `${Math.round(p * 100)}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
    </div>
  );
}

export function MarketCard({ m, onOpen }: { m: Market; onOpen: (m: Market, side?: Side) => void }) {
  return (
    <motion.article
      layout
      whileHover={{ y: -2 }}
      className="group flex h-full flex-col rounded-2xl border border-line bg-night p-4 transition-colors hover:border-white/25"
    >
      <button className="flex-1 text-left" onClick={() => onOpen(m)} aria-label={`Open market: ${m.question}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-widest text-mute">{m.imageEmoji ? `${m.imageEmoji} ` : ""}{m.category}</span>
          <MarketStatusChip m={m} />
        </div>
        <h3 className="mt-3 line-clamp-3 min-h-[3.75rem] font-display text-lg font-bold leading-tight tracking-tight">{m.question}</h3>
        <div className="mt-4 flex items-end justify-between">
          <div>
            <PriceFlash value={m.yesPrice} className="text-3xl font-semibold text-lime" />
            <span className="ml-1 text-xs text-mute">YES</span>
          </div>
          <div className="text-right text-xs text-mute">
            <p className="num">{usdCompact(m.volume)} vol</p>
            <p><Countdown to={m.closesAt} /></p>
          </div>
        </div>
        <div className="mt-3"><ProbBar p={m.yesPrice} /></div>
      </button>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button disabled={m.status !== "OPEN"} onClick={() => onOpen(m, "YES")} className="h-10 rounded-xl bg-lime text-sm font-bold text-black transition active:scale-[.97] disabled:opacity-30">YES</button>
        <button disabled={m.status !== "OPEN"} onClick={() => onOpen(m, "NO")} className="h-10 rounded-xl border border-white/70 text-sm font-bold transition hover:bg-white/10 active:scale-[.97] disabled:opacity-30">NO</button>
      </div>
    </motion.article>
  );
}

export function MarketRow({ m, onOpen }: { m: Market; onOpen: (m: Market, side?: Side) => void }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-line px-1 py-3 md:grid-cols-[1fr_90px_90px_100px_auto]">
      <button onClick={() => onOpen(m)} className="min-w-0 text-left">
        <p className="text-[11px] uppercase tracking-widest text-mute">{m.category}</p>
        <p className="truncate font-medium">{m.question}</p>
        <p className="mt-0.5 text-xs text-mute md:hidden"><span className="num text-lime">{pct(m.yesPrice)}</span> · {usdCompact(m.volume)} · <Countdown to={m.closesAt} /></p>
      </button>
      <PriceFlash value={m.yesPrice} className="hidden text-right text-lg font-semibold text-lime md:block" />
      <span className="num hidden text-right text-sm text-mute md:block">{usdCompact(m.volume)}</span>
      <span className="hidden text-right text-sm text-mute md:block"><Countdown to={m.closesAt} /></span>
      <div className="flex gap-1.5">
        <button disabled={m.status !== "OPEN"} onClick={() => onOpen(m, "YES")} className="h-9 rounded-lg bg-lime px-3 text-xs font-bold text-black disabled:opacity-30">YES</button>
        <button disabled={m.status !== "OPEN"} onClick={() => onOpen(m, "NO")} className="h-9 rounded-lg border border-white/70 px-3 text-xs font-bold disabled:opacity-30">NO</button>
      </div>
    </div>
  );
}

export function MarketCardSkeleton() {
  return (
    <div className="rounded-2xl border border-line bg-night p-4">
      <Skeleton className="h-3 w-20" />
      <Skeleton className="mt-4 h-5 w-full" />
      <Skeleton className="mt-2 h-5 w-2/3" />
      <Skeleton className="mt-6 h-8 w-24" />
      <Skeleton className="mt-4 h-1.5 w-full" />
      <div className="mt-4 grid grid-cols-2 gap-2"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
    </div>
  );
}

export function MarketHeader({ m }: { m: Market }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-widest text-mute">{m.imageEmoji ? `${m.imageEmoji} ` : ""}{m.category}</span>
        <MarketStatusChip m={m} />
        <span className="text-[11px] uppercase tracking-widest text-mute">via {m.source}</span>
      </div>
      <h2 className="mt-3 font-display text-2xl font-extrabold leading-[1.05] tracking-tight md:text-3xl">{m.question}</h2>
      <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
        <div className="rounded-xl border border-line p-3"><p className="text-[11px] uppercase tracking-widest text-mute">Yes</p><PriceFlash value={m.yesPrice} className="text-xl font-semibold text-lime" /></div>
        <div className="rounded-xl border border-line p-3"><p className="text-[11px] uppercase tracking-widest text-mute">Volume</p><p className="num text-xl font-semibold">{usdCompact(m.volume)}</p></div>
        <div className="rounded-xl border border-line p-3"><p className="text-[11px] uppercase tracking-widest text-mute">Closes</p><p className="text-xl font-semibold"><Countdown to={m.closesAt} /></p></div>
      </div>
      <p className="mt-2 text-xs text-mute">Closes {dateTime(m.closesAt)} · settles from the source&apos;s official result</p>
    </div>
  );
}

/** Slide-over market detail with bet ticket. */
export function MarketDrawer({ market, side, onClose }: { market: Market | null; side?: Side; onClose: () => void }) {
  useEffect(() => {
    if (!market) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [market, onClose]);
  return (
    <AnimatePresence>
      {market && (
        <motion.div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={market.question}
            onClick={(e) => e.stopPropagation()}
            className={cx(
              "absolute overflow-y-auto border-line bg-night p-5",
              "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-3xl border-t",
              "md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[440px] md:rounded-none md:border-l md:border-t-0 md:p-6",
            )}
            initial={{ y: "100%", x: 0 }} animate={{ y: 0 }} exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 380, damping: 38 }}
          >
            <div className="mb-4 flex items-center justify-between">
              <Link href={`/app/markets/${encodeURIComponent(market.id)}`} className="text-xs text-mute underline-offset-4 hover:text-white hover:underline">Open full page</Link>
              <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border border-line" aria-label="Close"><I.close width={16} height={16} /></button>
            </div>
            <MarketHeader m={market} />
            <div className="mt-6"><BetPanel market={market} initialSide={side ?? null} onPlaced={onClose} /></div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
