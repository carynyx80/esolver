"use client";
import { useEffect, useState } from "react";
import type { Market, Side } from "@called/core";
import { useSlip, toast } from "@/lib/client/store";
import { cents } from "@/lib/format";
import { cx } from "./ui";

export const PRESETS = [5, 10, 25];

/** Add / toggle a selection on the bet slip. Opens the mobile sheet on the first pick. */
export function usePick() {
  const toggle = useSlip((s) => s.toggle);
  const setSheet = useSlip((s) => s.setSheet);
  const setMode = useSlip((s) => s.setMode);
  return (m: Market, side: Side) => {
    const before = useSlip.getState().legs.length;
    const onParlays = typeof window !== "undefined" && window.location.pathname.startsWith("/app/parlays");
    // a fresh slip starts as a Single (or Parlay when building on the Parlays page)
    if (before === 0) setMode(onParlays ? "parlay" : "single");
    const r = toggle({ marketId: m.id, side, question: m.question, price: side === "YES" ? m.yesPrice : 1 - m.yesPrice });
    if (r === "full") toast.error("Slip is full", "Five selections max. Remove one to add another.");
    if (r === "added" && before === 0 && typeof window !== "undefined" && window.innerWidth < 1280 && !onParlays) setSheet(true);
    return r;
  };
}

/** "YES 51¢" / "NO 49¢" price button. Clicking adds the selection to the bet slip. */
export function PriceButton({ m, side, size = "md", className, label }: { m: Market; side: Side; size?: "sm" | "md" | "lg" | "xl"; className?: string; label?: string }) {
  const selected = useSlip((s) => s.legs.some((l) => l.marketId === m.id && l.side === side));
  const pick = usePick();
  const price = side === "YES" ? m.yesPrice : 1 - m.yesPrice;
  const disabled = m.status !== "OPEN";
  const h = size === "sm" ? "h-8 px-2 text-[12px]" : size === "lg" ? "h-12 px-4 text-[15px]" : size === "xl" ? "h-16 px-5 text-lg" : "h-9 px-2.5 text-[13px]";
  const yes = side === "YES";
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`${side} at ${cents(price)}${selected ? ", on slip" : ", add to slip"}`}
      onClick={(e) => { e.stopPropagation(); pick(m, side); }}
      className={cx(
        "num inline-flex min-w-0 items-center justify-between gap-2 rounded-sm font-semibold transition-[background-color,color,transform] duration-150 ease-out active:translate-y-px disabled:cursor-not-allowed disabled:bg-paper-2 disabled:text-mute",
        h,
        yes
          ? selected ? "bg-yes text-white" : "bg-yes-soft text-yes-ink hover:bg-yes hover:text-white"
          : selected ? "bg-no text-white" : "bg-no-soft text-no-ink hover:bg-no hover:text-white",
        className,
      )}
    >
      <span className="font-sans tracking-wide">{label ?? side}</span>
      <PriceText v={price} />
    </button>
  );
}

function PriceText({ v }: { v: number }) {
  return <span>{cents(v)}</span>;
}

/** $5 / $10 / $25 / custom */
export function AmountPicker({ amount, setAmount, presets = PRESETS }: { amount: number; setAmount: (n: number) => void; presets?: number[] }) {
  const [custom, setCustom] = useState(!presets.includes(amount));
  useEffect(() => { if (presets.includes(amount)) setCustom(false); }, [amount, presets]);
  return (
    <div className="grid grid-cols-4 divide-x divide-rule-strong rounded-sm border border-rule-strong">
      {presets.map((p) => {
        const on = !custom && amount === p;
        return (
          <button
            key={p}
            type="button"
            onClick={() => { setCustom(false); setAmount(p); }}
            aria-pressed={on}
            className={cx("num h-9 text-[13px] font-semibold transition-colors duration-150", on ? "bg-ink text-paper" : "bg-card text-ink hover:bg-paper-2")}
          >
            ${p}
          </button>
        );
      })}
      <label className={cx("flex h-9 items-center transition-colors", custom ? "bg-paper-2" : "bg-card")}>
        <span className="num pl-2 text-[13px] text-mute">$</span>
        <input
          inputMode="decimal"
          aria-label="Custom amount"
          placeholder="Custom"
          value={custom ? String(amount || "") : ""}
          onFocus={() => setCustom(true)}
          onChange={(e) => { setCustom(true); const v = Number(e.target.value.replace(/[^0-9.]/g, "")); setAmount(Number.isFinite(v) ? v : 0); }}
          className="num w-full min-w-0 bg-transparent px-1 text-[13px] font-semibold text-ink placeholder:font-normal placeholder:text-mute focus:outline-none"
        />
      </label>
    </div>
  );
}
