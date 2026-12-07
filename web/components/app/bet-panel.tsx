"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LIMITS, type Market, type Side } from "@called/core";
import { useMe, usePlaceBet, useQuote } from "@/lib/client/hooks";
import { useSettings, useSlip, toast } from "@/lib/client/store";
import { usd, toMicro, multiple, cents, pct } from "@/lib/format";
import { useRequireAuth } from "./auth";
import { Button, cx, Toggle } from "./ui";
import { I } from "./icons";

export const PRESETS = [5, 10, 25];

export function SideButtons({ side, onSide, market, size = "md" }: { side: Side | null; onSide: (s: Side) => void; market: Market; size?: "md" | "lg" }) {
  const h = size === "lg" ? "h-16 text-lg" : "h-12 text-sm";
  return (
    <div className="grid grid-cols-2 gap-2">
      <button
        onClick={() => onSide("YES")}
        aria-pressed={side === "YES"}
        className={cx("flex items-center justify-between rounded-2xl px-4 font-bold transition-all active:scale-[.97]", h, side === "YES" ? "bg-lime text-black" : "border border-lime/50 text-lime hover:bg-lime/10")}
      >
        <span>YES</span><span className="num">{cents(market.yesPrice)}</span>
      </button>
      <button
        onClick={() => onSide("NO")}
        aria-pressed={side === "NO"}
        className={cx("flex items-center justify-between rounded-2xl px-4 font-bold transition-all active:scale-[.97]", h, side === "NO" ? "bg-white text-black" : "border border-white/70 text-white hover:bg-white/10")}
      >
        <span>NO</span><span className="num">{cents(1 - market.yesPrice)}</span>
      </button>
    </div>
  );
}

export function AmountPicker({ amount, setAmount }: { amount: number; setAmount: (n: number) => void }) {
  const [custom, setCustom] = useState(!PRESETS.includes(amount));
  return (
    <div className="grid grid-cols-4 gap-2">
      {PRESETS.map((p) => (
        <button
          key={p}
          onClick={() => { setCustom(false); setAmount(p); }}
          aria-pressed={!custom && amount === p}
          className={cx("num h-10 rounded-xl border text-sm font-semibold transition-colors", !custom && amount === p ? "border-white bg-white text-black" : "border-line bg-surface hover:border-white/40")}
        >
          ${p}
        </button>
      ))}
      <label className={cx("relative flex h-10 items-center rounded-xl border bg-surface", custom ? "border-white" : "border-line")}>
        <span className="pl-2 text-sm text-mute">$</span>
        <input
          inputMode="decimal"
          aria-label="Custom amount"
          placeholder="Custom"
          value={custom ? String(amount || "") : ""}
          onFocus={() => setCustom(true)}
          onChange={(e) => { setCustom(true); const v = Number(e.target.value.replace(/[^0-9.]/g, "")); setAmount(Number.isFinite(v) ? v : 0); }}
          className="num w-full bg-transparent px-1 text-sm placeholder:text-mute focus:outline-none"
        />
      </label>
    </div>
  );
}

/** Full bet ticket: side, amount, live quote, anonymous toggle, add-to-parlay, place. */
export function BetPanel({ market, initialSide = null, onPlaced }: { market: Market; initialSide?: Side | null; onPlaced?: () => void }) {
  const defaults = useSettings();
  const [side, setSide] = useState<Side | null>(initialSide);
  const [amount, setAmount] = useState<number>(defaults.defaultStake);
  const [anon, setAnon] = useState(defaults.defaultPrivate);
  const [placed, setPlaced] = useState<{ payout: number; multiple: number } | null>(null);
  useEffect(() => setSide(initialSide), [initialSide, market.id]);

  const me = useMe();
  const stake = toMicro(amount);
  const quote = useQuote(side ? market.id : undefined, side ?? "YES", stake);
  const place = usePlaceBet();
  const addLeg = useSlip((s) => s.add);
  const requireAuth = useRequireAuth();

  const open = market.status === "OPEN";
  const tooSmall = stake < LIMITS.MIN_STAKE;
  const tooBig = stake > LIMITS.MAX_STAKE;
  const insufficient = !!me.data && stake > me.data.balances.available;
  const disabledReason = !open ? `Market is ${market.status.toLowerCase()}` : !side ? "Pick YES or NO" : tooSmall ? `Min ${usd(LIMITS.MIN_STAKE)}` : tooBig ? `Max ${usd(LIMITS.MAX_STAKE)}` : insufficient ? "Insufficient balance" : quote.isError ? (quote.error as Error).message : null;

  const submit = () =>
    requireAuth(() => {
      if (!side || disabledReason) return;
      const q = quote.data;
      place.mutate(
        { marketId: market.id, side, stake, private: anon, maxPrice: q ? Math.min(0.99, q.price + 0.02) : undefined },
        {
          onSuccess: (p) => {
            setPlaced({ payout: p.shares * 1_000_000, multiple: (p.shares * 1_000_000) / p.stake });
            toast.success(`Called ${side} — filled`, `${usd(p.stake)} @ ${cents(p.price)} · pays ${usd(p.shares * 1_000_000)}`);
            setTimeout(() => { setPlaced(null); onPlaced?.(); }, 1400);
          },
        },
      );
    });

  return (
    <div className="relative space-y-4">
      <SideButtons side={side} onSide={setSide} market={market} />
      <AmountPicker amount={amount} setAmount={setAmount} />

      <div className="rounded-2xl border border-line bg-surface p-4 text-sm">
        <Row label="Price (incl. spread)" value={quote.data ? cents(quote.data.price) : "—"} />
        <Row label="Fee" value={quote.data ? usd(quote.data.fee) : "—"} />
        <Row label="Payout if right" value={quote.data ? usd(quote.data.payout) : "—"} strong />
        <Row label="Multiple" value={quote.data ? multiple(quote.data.multiple) : "—"} lime />
        {!side && <p className="mt-2 text-xs text-mute">Implied: YES {pct(market.yesPrice)} · NO {pct(1 - market.yesPrice)}</p>}
      </div>

      <div className="flex items-center justify-between gap-3">
        <label htmlFor={`anon-${market.id}`} className="flex items-center gap-2 text-sm text-white/80">
          <I.eyeOff width={16} height={16} /> Anonymous
          <span className="text-xs text-mute">hide wallet &amp; size</span>
        </label>
        <Toggle id={`anon-${market.id}`} checked={anon} onChange={setAnon} label="Anonymous bet" />
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Button size="lg" onClick={submit} loading={place.isPending} disabled={!!me.data && !!disabledReason}>
          {me.data ? (disabledReason ?? `Call ${side} · ${usd(stake)}`) : "Sign in to bet"}
        </Button>
        <Button
          size="lg"
          variant="outline"
          aria-label="Add to parlay"
          title="Add to parlay"
          disabled={!side || !open}
          onClick={() => {
            if (!side) return;
            const r = addLeg({ marketId: market.id, side, question: market.question, price: side === "YES" ? market.yesPrice : 1 - market.yesPrice });
            if (r === "full") toast.error("Parlay slip is full", "Max 5 legs");
            else toast.info(r === "added" ? "Added to parlay slip" : "Leg updated in slip");
          }}
        >
          <I.plus width={18} height={18} /><span className="hidden sm:inline">Parlay</span>
        </Button>
      </div>

      <AnimatePresence>
        {placed && (
          <motion.div
            className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl bg-lime text-black"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          >
            <motion.div initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 18 }} className="grid h-16 w-16 place-items-center rounded-full bg-black text-lime">
              <I.check width={32} height={32} />
            </motion.div>
            <p className="mt-4 font-display text-3xl font-black tracking-tightest">CALLED.</p>
            <p className="num mt-1 text-sm">Pays {usd(placed.payout)} · {multiple(placed.multiple)}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Row({ label, value, strong, lime }: { label: string; value: string; strong?: boolean; lime?: boolean }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-mute">{label}</span>
      <span className={cx("num", strong && "font-semibold text-white", lime && "font-semibold text-lime")}>{value}</span>
    </div>
  );
}
