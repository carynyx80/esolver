"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import type { Market, Side } from "@called/core";
import { useMarkets, useMe, usePlaceBet } from "@/lib/client/hooks";
import { useSettings, toast } from "@/lib/client/store";
import { usd, toMicro, pct, usdCompact, cents, multiple } from "@/lib/format";
import { useRequireAuth } from "@/components/app/auth";
import { Countdown, cx, Empty, LiveDot, PriceFlash, Skeleton } from "@/components/app/ui";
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
    <div className="relative mx-auto flex h-[calc(100dvh-56px-64px)] max-w-lg flex-col px-3 pb-3 pt-3 md:h-[calc(100dvh-64px)] md:py-6">
      {/* progress bars */}
      <div className="flex gap-1" aria-hidden>
        {(deck.length ? deck : Array.from({ length: 8 })).map((_, k) => (
          <div key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
            {k < i && <div className="h-full w-full bg-white" />}
            {k === i && deck.length > 0 && (
              <motion.div
                key={`${i}-${paused}`}
                className="h-full bg-lime"
                initial={{ width: paused ? "100%" : "0%" }}
                animate={{ width: "100%" }}
                transition={{ duration: paused ? 0 : STORY_MS / 1000, ease: "linear" }}
              />
            )}
          </div>
        ))}
      </div>

      <div className="relative mt-3 flex-1">
        {markets.isLoading ? (
          <Skeleton className="h-full rounded-3xl" />
        ) : !m ? (
          <Empty title="No live markets" body="Check back in a minute." />
        ) : (
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.div
              key={m.id}
              custom={dir}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.6}
              onDragEnd={onDragEnd}
              onPointerDown={() => setPaused(true)}
              onPointerUp={() => setPaused(false)}
              onPointerLeave={() => setPaused(false)}
              initial={{ x: dir * 300, opacity: 0, rotate: dir * 6 }}
              animate={{ x: 0, opacity: 1, rotate: 0 }}
              exit={{ x: -dir * 300, opacity: 0, rotate: -dir * 6 }}
              transition={{ type: "spring", stiffness: 300, damping: 32 }}
              className="absolute inset-0 flex touch-pan-y select-none flex-col overflow-hidden rounded-3xl border border-line bg-gradient-to-b from-surface to-ink p-5 md:p-7"
            >
              {/* tap zones */}
              <button aria-label="Previous market" onClick={() => go(-1)} className="absolute inset-y-0 left-0 z-0 w-1/4" />
              <button aria-label="Next market" onClick={() => go(1)} className="absolute inset-y-0 right-0 z-0 w-1/4" />

              <div className="pointer-events-none relative z-10 flex items-center justify-between text-xs text-mute">
                <span className="font-semibold uppercase tracking-widest">{m.imageEmoji ? `${m.imageEmoji} ` : ""}{m.category}</span>
                <span className="flex items-center gap-1.5"><LiveDot /> <Countdown to={m.closesAt} /></span>
              </div>
              <h2 className="pointer-events-none relative z-10 mt-6 font-display text-[clamp(2rem,8vw,3.25rem)] font-black leading-[0.95] tracking-tightest">
                {m.question}
              </h2>
              <div className="pointer-events-none relative z-10 mt-auto">
                <div className="flex items-end gap-3">
                  <PriceFlash value={m.yesPrice} className="text-6xl font-semibold text-lime md:text-7xl" />
                  <span className="mb-2 text-sm text-mute">chance YES</span>
                </div>
                <div className="mt-2 flex gap-4 text-xs text-mute">
                  <span className="num">YES {cents(m.yesPrice)}</span>
                  <span className="num">NO {cents(1 - m.yesPrice)}</span>
                  <span className="num">{usdCompact(m.volume)} vol</span>
                </div>
              </div>

              <AnimatePresence>
                {confirm && (
                  <motion.div
                    className={cx("absolute inset-0 z-20 flex flex-col items-center justify-center", confirm.side === "YES" ? "bg-lime text-black" : "bg-white text-black")}
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  >
                    <motion.p initial={{ scale: 2.4, rotate: -12, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 20 }} className="rounded-2xl border-4 border-black px-6 py-2 font-display text-5xl font-black tracking-tightest">
                      CALLED {confirm.side}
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
        <div className="flex items-center justify-center gap-2">
          {PRESETS.map((p) => (
            <button key={p} onClick={() => { setAmount(p); setCustomOpen(false); }} aria-pressed={amount === p && !customOpen} className={cx("num h-9 rounded-full px-4 text-sm font-semibold", amount === p && !customOpen ? "bg-white text-black" : "border border-line text-white/80")}>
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
              className="num h-9 w-20 rounded-full border border-white bg-transparent px-3 text-sm focus:outline-none"
            />
          ) : (
            <button onClick={() => setCustomOpen(true)} className={cx("h-9 rounded-full border px-4 text-sm", !PRESETS.includes(amount) ? "border-white bg-white text-black" : "border-line text-white/80")}>
              {!PRESETS.includes(amount) ? `$${amount}` : "Custom"}
            </button>
          )}
        </div>
        <div className="grid grid-cols-[auto_1fr_1fr_auto] gap-2">
          <button onClick={() => go(-1)} disabled={i === 0} aria-label="Previous" className="grid h-16 w-12 place-items-center rounded-2xl border border-line disabled:opacity-30"><I.back /></button>
          <button disabled={!m || place.isPending} onClick={() => bet("NO")} className="h-16 rounded-2xl border-2 border-white font-display text-xl font-black tracking-tight transition active:scale-[.97] disabled:opacity-40">
            NO <span className="num ml-1 text-sm font-semibold">{m ? cents(1 - m.yesPrice) : ""}</span>
          </button>
          <button disabled={!m || place.isPending} onClick={() => bet("YES")} className="h-16 rounded-2xl bg-lime font-display text-xl font-black tracking-tight text-black transition active:scale-[.97] disabled:opacity-40">
            YES <span className="num ml-1 text-sm font-semibold">{m ? cents(m.yesPrice) : ""}</span>
          </button>
          <button onClick={() => go(1)} disabled={i >= deck.length - 1} aria-label="Next" className="grid h-16 w-12 place-items-center rounded-2xl border border-line disabled:opacity-30"><I.fwd /></button>
        </div>
        <p className="hidden text-center text-xs text-mute md:block">← → to browse · Y / N to call · {pct(m?.yesPrice ?? 0)} implied</p>
      </div>
    </div>
  );
}
