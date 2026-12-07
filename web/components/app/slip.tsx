"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { FEES, LIMITS, MICRO, type Market } from "@called/core";
import { useMarket, useMarketMap, useMe, useParlayQuote, usePlaceBet, usePlaceParlay, useQuote } from "@/lib/client/hooks";
import { useSettings, useSlip, toast, type SlipLeg } from "@/lib/client/store";
import { usd, toMicro, multiple, cents } from "@/lib/format";
import { useRequireAuth } from "./auth";
import { AmountPicker } from "./bet-panel";
import { Button, Countdown, Line, SideTag, Tabs, Toggle, cx } from "./ui";
import { I } from "./icons";

/* ------------------------------------------------------------------ */
/* Shared slip state helpers                                           */
/* ------------------------------------------------------------------ */
function useSlipAmounts() {
  const defaults = useSettings();
  const s = useSlip();
  return {
    single: s.singleAmount || defaults.defaultStake,
    parlay: s.parlayAmount || defaults.defaultStake,
    anon: s.anon ?? defaults.defaultPrivate,
  };
}

function livePrice(l: SlipLeg, m?: Market) {
  return m ? (l.side === "YES" ? m.yesPrice : 1 - m.yesPrice) : l.price;
}

/* ------------------------------------------------------------------ */
/* The slip                                                            */
/* ------------------------------------------------------------------ */
export function BetSlip({ variant = "dock", onClose }: { variant?: "dock" | "sheet" | "inline"; onClose?: () => void }) {
  const { legs, mode, setMode, clear } = useSlip();
  const tooMany = legs.length > LIMITS.PARLAY_MAX_LEGS;
  return (
    <section aria-label="Bet slip" className={cx("flex min-h-0 flex-col bg-card", variant === "dock" && "h-full", variant === "inline" && "border border-rule-strong")}>
      <div className="flex items-center justify-between border-b border-rule-strong px-4 pb-0 pt-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2">
            <span className="font-serif text-[26px] leading-none tracking-display">Bet slip</span>
            {legs.length > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-sm bg-signal px-1 text-[11px] font-bold text-white">{legs.length}</span>}
          </p>
          <Tabs
            className="mt-2"
            size="sm"
            value={mode}
            onChange={setMode}
            options={[
              { value: "single", label: `Single${legs.length > 1 ? ` · ${legs.length}` : ""}` },
              { value: "parlay", label: "Parlay" },
            ]}
          />
        </div>
        <div className="flex items-center gap-1 self-start">
          {legs.length > 0 && <button onClick={clear} className="caps h-7 px-2 text-mute hover:text-ink">Clear</button>}
          {onClose && (
            <button onClick={onClose} className="grid h-8 w-8 place-items-center text-ink-2 hover:text-ink" aria-label="Close slip"><I.close width={16} height={16} /></button>
          )}
        </div>
      </div>
      <div className={cx("min-h-0 flex-1", variant !== "inline" && "overflow-y-auto overscroll-contain")}>
        {!legs.length ? <SlipEmpty /> : mode === "single" ? <SingleTab /> : <ParlayTab />}
        {tooMany && <p className="px-4 pb-3 text-xs text-signal-ink">Max {LIMITS.PARLAY_MAX_LEGS} selections.</p>}
      </div>
    </section>
  );
}

function SlipEmpty() {
  return (
    <div className="px-5 py-10 text-center">
      <div className="mx-auto mb-4 grid h-12 w-10 place-items-center border border-dashed border-rule-strong text-mute"><I.slip width={18} height={18} /></div>
      <p className="font-serif text-2xl leading-none tracking-display">Nothing on the slip.</p>
      <p className="mx-auto mt-2 max-w-[240px] text-[13px] text-ink-2">Tap any YES or NO price on the board. It lands here, ready to call.</p>
      <p className="caps mt-5 text-mute">Single · or combine 2–5 into a parlay</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Single                                                              */
/* ------------------------------------------------------------------ */
function SingleTab() {
  const { legs, active, setActive } = useSlip();
  const map = useMarketMap();
  const current = legs.find((l) => l.marketId === active) ?? legs[legs.length - 1];
  return (
    <div>
      {legs.map((l) => {
        const isActive = current?.marketId === l.marketId;
        return isActive ? (
          <SingleTicket key={l.marketId} leg={l} listed={map.get(l.marketId)} />
        ) : (
          <LegRow key={l.marketId} leg={l} m={map.get(l.marketId)} onClick={() => setActive(l.marketId)} />
        );
      })}
    </div>
  );
}

function LegRow({ leg, m, onClick, compact }: { leg: SlipLeg; m?: Market; onClick?: () => void; compact?: boolean }) {
  const remove = useSlip((s) => s.remove);
  return (
    <div className={cx("group flex items-start gap-2.5 border-b border-rule px-4", compact ? "py-2.5" : "py-3", onClick && "cursor-pointer hover:bg-paper-2/60")} onClick={onClick}>
      <SideTag side={leg.side} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[13px] leading-snug text-ink">{leg.question}</p>
        {m && <p className="mt-0.5 text-[11px] text-mute">{m.category} · <Countdown to={m.closesAt} /></p>}
      </div>
      <span className="num shrink-0 text-[13px] font-semibold">{cents(livePrice(leg, m))}</span>
      <button
        onClick={(e) => { e.stopPropagation(); remove(leg.marketId); }}
        aria-label={`Remove ${leg.side} on ${leg.question}`}
        className="-mr-1 grid h-6 w-6 shrink-0 place-items-center text-mute hover:text-ink"
      >
        <I.close width={14} height={14} />
      </button>
    </div>
  );
}

function SingleTicket({ leg, listed }: { leg: SlipLeg; listed?: Market }) {
  const fetched = useMarket(listed ? undefined : leg.marketId);
  const m = listed ?? fetched.data;
  const amounts = useSlipAmounts();
  const setAmount = useSlip((s) => s.setSingleAmount);
  const setAnon = useSlip((s) => s.setAnon);
  const remove = useSlip((s) => s.remove);
  const [stamp, setStamp] = useState<{ payout: number; mult: number } | null>(null);

  const me = useMe();
  const stake = toMicro(amounts.single);
  const quote = useQuote(leg.marketId, leg.side, stake);
  const place = usePlaceBet();
  const requireAuth = useRequireAuth();

  const open = !m || m.status === "OPEN";
  const reason = !open ? `Market ${m?.status.toLowerCase()}`
    : stake < LIMITS.MIN_STAKE ? `Min stake ${usd(LIMITS.MIN_STAKE)}`
    : stake > LIMITS.MAX_STAKE ? `Max stake ${usd(LIMITS.MAX_STAKE, { decimals: 0 })}`
    : me.data && stake > me.data.balances.available ? "Insufficient balance"
    : quote.isError ? (quote.error as Error).message : null;

  const submit = () =>
    requireAuth(() => {
      if (reason) return;
      const q = quote.data;
      place.mutate(
        { marketId: leg.marketId, side: leg.side, stake, private: amounts.anon, maxPrice: q ? Math.min(0.99, q.price + 0.02) : undefined },
        {
          onSuccess: (p) => {
            const payout = p.shares * MICRO;
            setStamp({ payout, mult: payout / p.stake });
            toast.success(`Called ${leg.side}. Filled.`, `${usd(p.stake)} @ ${cents(p.price)} · pays ${usd(payout)}`);
            setTimeout(() => { setStamp(null); remove(leg.marketId); }, 1300);
          },
        },
      );
    });

  return (
    <div className="relative border-b border-rule-strong bg-card">
      <div className="flex items-start gap-2.5 px-4 pt-3">
        <SideTag side={leg.side} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <Link href={`/app/markets/${encodeURIComponent(leg.marketId)}`} className="line-clamp-3 text-[14px] font-medium leading-snug text-ink hover:underline">{leg.question}</Link>
          {m && <p className="mt-1 text-[11px] text-mute">{m.category} · closes <Countdown to={m.closesAt} /></p>}
        </div>
        <button onClick={() => remove(leg.marketId)} aria-label="Remove selection" className="-mr-1 grid h-6 w-6 shrink-0 place-items-center text-mute hover:text-ink"><I.close width={14} height={14} /></button>
      </div>

      <div className="space-y-3 px-4 pb-4 pt-3">
        <AmountPicker amount={amounts.single} setAmount={setAmount} />
        <div className="border-y border-rule py-1">
          <Line label="Price incl. spread" value={quote.data ? cents(quote.data.price) : cents(livePrice(leg, m))} />
          <Line label={`Fee (${FEES.BET_FEE_BPS / 100}%)`} value={quote.data ? usd(quote.data.fee) : "—"} />
          <Line label="Payout if right" value={quote.data ? usd(quote.data.payout) : "—"} strong />
          <Line label="Multiple" value={quote.data ? multiple(quote.data.multiple) : "—"} tone="yes" />
        </div>
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[13px] text-ink-2"><I.eyeOff width={15} height={15} /> Anonymous <span className="text-[11px] text-mute">hide wallet &amp; size</span></span>
          <Toggle checked={amounts.anon} onChange={setAnon} label="Anonymous bet" />
        </label>
        <Button variant="signal" size="lg" className="w-full" onClick={submit} loading={place.isPending} disabled={!!me.data && !!reason}>
          {!me.data ? "Sign in to call it" : reason ?? <>Call {leg.side} <span className="num">— {usd(stake, { decimals: stake % MICRO ? 2 : 0 })}</span></>}
        </Button>
      </div>

      <AnimatePresence>
        {stamp && (
          <motion.div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-card/95" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
            <motion.p
              initial={{ scale: 1.6, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }} transition={{ duration: 0.2, ease: "easeOut" }}
              className={cx("border-[3px] px-4 py-1 font-serif text-5xl leading-none tracking-display", leg.side === "YES" ? "border-yes text-yes" : "border-no text-no")}
            >
              Called.
            </motion.p>
            <p className="num mt-3 text-sm text-ink">Pays {usd(stamp.payout)} · {multiple(stamp.mult)}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Parlay                                                              */
/* ------------------------------------------------------------------ */
function ParlayTab() {
  const { legs, clear, setParlayAmount, setAnon } = useSlip();
  const map = useMarketMap();
  const amounts = useSlipAmounts();
  const stake = toMicro(amounts.parlay);
  const apiLegs = useMemo(() => legs.slice(0, LIMITS.PARLAY_MAX_LEGS).map((l) => ({ marketId: l.marketId, side: l.side })), [legs]);
  const quote = useParlayQuote(apiLegs, stake);
  const place = usePlaceParlay();
  const me = useMe();
  const requireAuth = useRequireAuth();

  const naive = legs.reduce((acc, l) => acc / Math.max(0.01, livePrice(l, map.get(l.marketId))), 1);
  const tooFew = legs.length < LIMITS.PARLAY_MIN_LEGS;
  const need = LIMITS.PARLAY_MIN_LEGS - legs.length;
  const reason = tooFew ? `Add ${need} more leg${need === 1 ? "" : "s"}`
    : stake < LIMITS.MIN_STAKE ? `Min stake ${usd(LIMITS.MIN_STAKE)}`
    : me.data && stake > me.data.balances.available ? "Insufficient balance"
    : quote.isError ? (quote.error as Error).message : null;

  return (
    <div>
      <div className="flex items-center justify-between border-b border-rule px-4 py-2">
        <span className="caps text-mute">Legs</span>
        <span className="num text-[12px] text-ink-2">{Math.min(legs.length, LIMITS.PARLAY_MAX_LEGS)}/{LIMITS.PARLAY_MAX_LEGS}</span>
      </div>
      {legs.map((l) => <LegRow key={l.marketId} leg={l} m={map.get(l.marketId)} compact />)}
      {tooFew && (
        <p className="border-b border-rule bg-paper-2/60 px-4 py-2.5 text-[12px] text-ink-2">
          Parlays need {LIMITS.PARLAY_MIN_LEGS}–{LIMITS.PARLAY_MAX_LEGS} legs. <Link href="/app" className="font-semibold underline underline-offset-2">Add from the board</Link>.
        </p>
      )}
      <div className="space-y-3 px-4 pb-4 pt-3">
        <AmountPicker amount={amounts.parlay} setAmount={setParlayAmount} />
        <div className="border-y border-rule py-1">
          <Line label="Combined odds" value={quote.data ? multiple(quote.data.multiple) : tooFew ? "—" : `~${multiple(naive)}`} tone="yes" />
          <Line label={`Fee (${FEES.PARLAY_FEE_BPS / 100}%)`} value={quote.data ? usd(quote.data.fee) : "—"} />
          <Line label="Potential payout" value={quote.data ? usd(quote.data.potentialPayout) : "—"} strong />
          <Line label="Payout cap" value={usd(LIMITS.PARLAY_MAX_PAYOUT, { decimals: 0 })} tone="mute" />
        </div>
        {quote.data?.capped && <p className="border-l-2 border-signal bg-signal-soft px-3 py-2 text-[12px] text-signal-ink">Payout hits the cap. Lower the stake for the same return.</p>}
        <p className="text-[11px] leading-relaxed text-mute">Every leg must win. A voided leg voids the parlay and refunds the stake.</p>
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-[13px] text-ink-2"><I.eyeOff width={15} height={15} /> Anonymous</span>
          <Toggle checked={amounts.anon} onChange={setAnon} label="Anonymous parlay" />
        </label>
        <Button
          variant="signal"
          size="lg"
          className="w-full"
          disabled={!!me.data && !!reason}
          loading={place.isPending}
          onClick={() =>
            requireAuth(() => {
              if (reason) return;
              place.mutate(
                { legs: apiLegs, stake, private: amounts.anon },
                { onSuccess: (p) => { toast.success("Parlay placed", `${p.legs.length} legs · pays ${usd(p.potentialPayout)}`); clear(); } },
              );
            })
          }
        >
          {!me.data ? "Sign in to place" : reason ?? <>Place parlay <span className="num">— {usd(stake, { decimals: stake % MICRO ? 2 : 0 })}</span></>}
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Mobile: collapsed bar + bottom sheet (below xl)                     */
/* ------------------------------------------------------------------ */
export function SlipSheet() {
  const { legs, sheet, setSheet, mode } = useSlip();
  const path = usePathname();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!sheet) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [sheet, setSheet]);
  if (!mounted) return null;
  const hideBar = path.startsWith("/app/swipe") || path.startsWith("/app/parlays");
  return (
    <div className="xl:hidden">
      {legs.length > 0 && !sheet && !hideBar && (
        <button
          onClick={() => setSheet(true)}
          className="fixed inset-x-3 bottom-[calc(60px+env(safe-area-inset-bottom))] z-30 flex h-12 items-center justify-between gap-3 rounded-sm bg-ink px-4 text-paper shadow-hard-sm md:inset-x-auto md:bottom-6 md:right-6 md:w-80"
          aria-label={`Open bet slip, ${legs.length} selection${legs.length === 1 ? "" : "s"}`}
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <span className="num grid h-5 min-w-5 place-items-center rounded-sm bg-signal px-1 text-[11px] font-bold text-white">{legs.length}</span>
            Bet slip
            <span className="caps text-paper/60">{mode === "parlay" && legs.length > 1 ? "Parlay" : "Single"}</span>
          </span>
          <span className="flex items-center gap-1 text-[13px] text-paper/80">Review <I.up width={14} height={14} /></span>
        </button>
      )}
      <AnimatePresence>
        {sheet && (
          <motion.div className="fixed inset-0 z-50 bg-ink/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={() => setSheet(false)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Bet slip"
              className="absolute inset-x-0 bottom-0 flex max-h-[88dvh] flex-col border-t-2 border-ink bg-card pb-[env(safe-area-inset-bottom)] md:inset-x-auto md:right-0 md:top-0 md:max-h-none md:w-[380px] md:border-l md:border-t-0"
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ duration: 0.2, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-paper-3 md:hidden" aria-hidden />
              <BetSlip variant="sheet" onClose={() => setSheet(false)} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
