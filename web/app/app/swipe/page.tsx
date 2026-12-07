"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { APP_NAME, type Market, type Side } from "@called/core";
import { useMarkets, useMe, usePlaceBet } from "@/lib/client/hooks";
import { useSettings, toast } from "@/lib/client/store";
import { usd, toMicro, pct, usdCompact, cents, multiple } from "@/lib/format";
import { useRequireAuth } from "@/components/app/auth";
import { Countdown, cx, Empty, LiveDot, PriceFlash, ProbBar, Skeleton } from "@/components/app/ui";
import { I } from "@/components/app/icons";
import { PRESETS } from "@/components/app/bet-panel";

const STORY_MS = 12_000;

export default function SwipePage() {
  const markets = useMarkets();
  // freeze the deck order on first load so cards don't reshuffle under the user; prices stay live
  const [deckIds, setDeckIds] = useState<string[] | null>(null);
  useEffect(() => {
    if (!deckIds && markets.data?.length) {
      setDeckIds(markets.data.filter((m) => m.status === "OPEN").sort((a, b) => b.volume - a.volume).slice(0, 25).map((m) => m.id));
    }
  }, [markets.data, deckIds]);
  const deck = useMemo(() => {
    const byId = new Map((markets.data ?? []).map((m) => [m.id, m]));
    return (deckIds ?? []).map((id) => byId.get(id)).filter((m): m is Market => !!m);
  }, [markets.data, deckIds]);
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [paused, setPaused] = useState(false);
  const defaultStake = useSettings((s) => s.defaultStake);
  const defaultPrivate = useSettings((s) => s.defaultPrivate);
  const [amount, setAmount] = useState<number>(PRESETS.includes(defaultStake) ? defaultStake : 10);
  const [customOpen, setCustomOpen] = useState(false);
  const [confirm, setConfirm] = useState<{ side: Side; payout: number; mult: number } | null>(null);
  const place = usePlaceBet();
  const me = useMe();
  const requireAuth = useRequireAuth();

  const m: Market | undefined = deck[i];
  const go = useCallback((d: number) => {
    setDir(d);
    setI((x) => Math.max(0, Math.min(deck.length - 1, x + d)));
  }, [deck.length]);

  const bet = useCallback((side: Side) => {
    if (!m) return;
    requireAuth(() => {
      const stake = toMicro(amount);
      if (me.data && stake > me.data.balances.available) { toast.error("Insufficient balance", "Top up in Wallet."); return; }
      place.mutate(
        { marketId: m.id, side, stake, private: defaultPrivate },
        {
          onSuccess: (p) => {
            const payout = p.shares * 1_000_000;
            setConfirm({ side, payout, mult: payout / p.stake });
            setTimeout(() => { setConfirm(null); go(1); }, 1100);
          },
        },
      );
    });
  }, [m, amount, defaultPrivate, place, requireAuth, me.data, go]);

  // keyboard
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key.toLowerCase() === "y") bet("YES");
      else if (e.key.toLowerCase() === "n") bet("NO");
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [go, bet]);

  // story auto-advance
  useEffect(() => {
    if (paused || confirm || customOpen || !deck.length || i >= deck.length - 1) return;
    const id = setTimeout(() => go(1), STORY_MS);
    return () => clearTimeout(id);
  }, [i, paused, confirm, customOpen, deck.length, go]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -80 || info.velocity.x < -400) go(1);
    else if (info.offset.x > 80 || info.velocity.x > 400) go(-1);
  };

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-52px-56px)] max-w-[460px] flex-col px-3 pb-3 pt-3 md:h-[calc(100dvh-52px)] md:py-5">
      {/* progress */}
      <div className="flex gap-[3px]" aria-hidden>
        {(deck.length ? deck : Array.from({ length: 8 })).map((_, k) => (
          <div key={k} className="h-[3px] flex-1 overflow-hidden bg-paper-3">
            {k < i && <div className="h-full w-full bg-ink" />}
            {k === i && deck.length > 0 && (
              <motion.div
                key={`${i}-${paused}`}
                className="h-full bg-signal"
                initial={{ width: paused ? "100%" : "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: paused ? 0 : STORY_MS / 1000, ease: "linear" }}
              />
            )}
          </div>
        ))}
      </div>
      <div className="caps mt-2 flex items-center justify-between text-[10px] text-mute">
        <span>Ticket <span className="num">{deck.length ? i + 1 : 0}</span> of <span className="num">{deck.length}</span></span>
        <span>Top of the board by volume</span>
      </div>

      <div className="relative mt-2 flex-1">
        {markets.isLoading ? (
          <Skeleton className="h-full" />
        ) : !m ? (
          <Empty kicker="Quiet floor" title="No live markets." body="Check back in a minute." />
        ) : (
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.div
              key={m.id}
              custom={dir}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.5}
              onDragEnd={onDragEnd}
              onPointerDown={() => setPaused(true)}
              onPointerUp={() => setPaused(false)}
              onPointerLeave={() => setPaused(false)}
              initial={{ x: dir * 240, opacity: 0, rotate: dir * 3 }}
              animate={{ x: 0, opacity: 1, rotate: 0 }}
              exit={{ x: -dir * 240, opacity: 0, rotate: -dir * 3 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              className="absolute inset-0 flex touch-pan-y select-none flex-col overflow-hidden border border-rule-strong bg-card shadow-hard"
            >
              {/* tap zones */}
              <button aria-label="Previous market" onClick={() => go(-1)} className="absolute inset-y-0 left-0 z-0 w-1/5" />
              <button aria-label="Next market" onClick={() => go(1)} className="absolute inset-y-0 right-0 z-0 w-1/5" />

              <div className="pointer-events-none relative z-10 flex items-center justify-between border-b border-rule-strong px-5 py-2.5">
                <span className="font-serif text-xl leading-none tracking-display">{APP_NAME}<span className="text-signal">.</span></span>
                <span className="caps text-[10px] text-mute">Admit one call</span>
              </div>

              <div className="pointer-events-none relative z-10 flex flex-1 flex-col px-5 pb-4 pt-4">
                <div className="caps flex items-center justify-between text-[10px] text-mute">
                  <span className="text-ink">{m.category}</span>
                  <span className="flex items-center gap-1.5"><LiveDot /> Closes <Countdown to={m.closesAt} /></span>
                </div>
                <h2 className="mt-4 font-serif text-[clamp(2.1rem,8.5vw,3.1rem)] leading-[0.95] tracking-display text-ink">
                  {m.question}
                </h2>
                <div className="mt-auto flex items-end justify-between gap-3 pt-4">
                  <div>
                    <p className="caps text-[10px] text-mute">Chance YES</p>
                    <PriceFlash value={m.yesPrice} className="text-[56px] font-medium leading-none tracking-tight" />
                  </div>
                  <div className="text-right">
                    <p className="caps text-[10px] text-mute">Volume</p>
                    <p className="num text-[15px] font-semibold">{usdCompact(m.volume)}</p>
                  </div>
                </div>
                <ProbBar p={m.yesPrice} className="mt-3 h-1.5" />
              </div>

              {/* perforated stub */}
              <div className="pointer-events-none relative z-10">
                <div className="relative border-t border-dashed border-rule-strong">
                  <span className="absolute -left-[9px] -top-[9px] h-[18px] w-[18px] rounded-full border border-rule-strong bg-paper" aria-hidden />
                  <span className="absolute -right-[9px] -top-[9px] h-[18px] w-[18px] rounded-full border border-rule-strong bg-paper" aria-hidden />
                </div>
                <div className="grid grid-cols-3 divide-x divide-rule bg-paper-2/50 text-center">
                  <div className="py-2.5"><p className="caps text-[10px] text-mute">YES</p><p className="num text-[15px] font-semibold text-yes-ink">{cents(m.yesPrice)}</p></div>
                  <div className="py-2.5"><p className="caps text-[10px] text-mute">NO</p><p className="num text-[15px] font-semibold text-no-ink">{cents(1 - m.yesPrice)}</p></div>
                  <div className="py-2.5"><p className="caps text-[10px] text-mute">Stake</p><p className="num text-[15px] font-semibold">{usd(toMicro(amount), { decimals: 0 })}</p></div>
                </div>
              </div>

              <AnimatePresence>
                {confirm && (
                  <motion.div
                    className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-card/95"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
                  >
                    <motion.p
                      initial={{ scale: 1.8, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: -7, opacity: 1 }} transition={{ duration: 0.2, ease: "easeOut" }}
                      className={cx("border-4 px-5 py-1 font-serif text-6xl leading-none tracking-display", confirm.side === "YES" ? "border-yes text-yes" : "border-no text-no")}
                    >
                      Called {confirm.side}
                    </motion.p>
                    <p className="num mt-4 text-sm font-semibold">Pays {usd(confirm.payout)} · {multiple(confirm.mult)}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* controls */}
      <div className="mt-3 space-y-2">
        <div className="grid grid-cols-4 divide-x divide-rule-strong border border-rule-strong">
          {PRESETS.map((p) => (
            <button key={p} onClick={() => { setAmount(p); setCustomOpen(false); }} aria-pressed={amount === p && !customOpen} className={cx("num h-9 text-[13px] font-semibold", amount === p && !customOpen ? "bg-ink text-paper" : "bg-card text-ink hover:bg-paper-2")}>
              ${p}
            </button>
          ))}
          {customOpen ? (
            <input
              autoFocus
              inputMode="decimal"
              aria-label="Custom amount"
              value={amount || ""}
              onChange={(e) => setAmount(Number(e.target.value.replace(/[^0-9.]/g, "")) || 0)}
              onBlur={() => !amount && setCustomOpen(false)}
              className="num h-9 w-full min-w-0 bg-paper-2 px-2 text-center text-[13px] font-semibold focus:outline-none"
            />
          ) : (
            <button onClick={() => setCustomOpen(true)} className={cx("h-9 text-[13px] font-semibold", !PRESETS.includes(amount) ? "bg-ink text-paper" : "bg-card text-ink-2 hover:bg-paper-2")}>
              {!PRESETS.includes(amount) ? <span className="num">${amount}</span> : "Custom"}
            </button>
          )}
        </div>
        <div className="grid grid-cols-[auto_1fr_1fr_auto] gap-2">
          <button onClick={() => go(-1)} disabled={i === 0} aria-label="Previous" className="grid h-16 w-11 place-items-center border border-rule-strong bg-card disabled:opacity-30"><I.back /></button>
          <button disabled={!m || place.isPending} onClick={() => bet("NO")} className="flex h-16 flex-col items-center justify-center rounded-sm bg-no text-white transition-transform duration-150 active:translate-y-px disabled:opacity-40">
            <span className="text-lg font-bold tracking-wide">NO</span>
            <span className="num text-[13px] opacity-90">{m ? cents(1 - m.yesPrice) : ""}</span>
          </button>
          <button disabled={!m || place.isPending} onClick={() => bet("YES")} className="flex h-16 flex-col items-center justify-center rounded-sm bg-yes text-white transition-transform duration-150 active:translate-y-px disabled:opacity-40">
            <span className="text-lg font-bold tracking-wide">YES</span>
            <span className="num text-[13px] opacity-90">{m ? cents(m.yesPrice) : ""}</span>
          </button>
          <button onClick={() => go(1)} disabled={i >= deck.length - 1} aria-label="Next" className="grid h-16 w-11 place-items-center border border-rule-strong bg-card disabled:opacity-30"><I.fwd /></button>
        </div>
        <p className="caps hidden text-center text-[10px] text-mute md:block">← → browse · Y / N to call · {pct(m?.yesPrice ?? 0)} implied</p>
      </div>
    </div>
  );
}
