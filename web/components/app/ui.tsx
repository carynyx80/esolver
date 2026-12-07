"use client";
import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { countdown, msLeft, pct } from "@/lib/format";

/* "Trading Floor" primitives — see docs/DESIGN.md. Paper, ink, hairline rules, mono numbers. */

export function cx(...a: (string | false | null | undefined)[]) {
  return a.filter(Boolean).join(" ");
}

type Variant = "ink" | "signal" | "outline" | "ghost" | "yes" | "no" | "danger";
const variants: Record<Variant, string> = {
  ink: "bg-ink text-paper shadow-hard-sm hover:translate-x-px hover:translate-y-px hover:shadow-none disabled:bg-paper-3 disabled:text-mute disabled:shadow-none disabled:hover:translate-x-0 disabled:hover:translate-y-0",
  signal: "bg-signal text-white shadow-hard hover:translate-x-px hover:translate-y-px hover:shadow-hard-sm disabled:bg-paper-3 disabled:text-mute disabled:shadow-none disabled:hover:translate-x-0 disabled:hover:translate-y-0",
  outline: "border border-ink bg-transparent text-ink hover:bg-ink hover:text-paper disabled:border-rule disabled:text-mute disabled:hover:bg-transparent",
  ghost: "text-ink-2 hover:bg-paper-2 hover:text-ink disabled:text-mute disabled:hover:bg-transparent",
  yes: "bg-yes text-white hover:bg-yes-ink disabled:bg-paper-3 disabled:text-mute",
  no: "bg-no text-white hover:bg-no-ink disabled:bg-paper-3 disabled:text-mute",
  danger: "border border-signal-ink text-signal-ink hover:bg-signal hover:border-signal hover:text-white disabled:opacity-40",
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "xs" | "sm" | "md" | "lg"; loading?: boolean }>(
  function Button({ variant = "ink", size = "md", loading, className, children, disabled, type = "button", ...p }, ref) {
    const sz = size === "xs" ? "h-7 px-2.5 text-xs" : size === "sm" ? "h-8 px-3 text-[13px]" : size === "lg" ? "h-12 px-5 text-[15px]" : "h-10 px-4 text-sm";
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cx(
          "relative inline-flex select-none items-center justify-center gap-2 rounded-sm font-semibold transition-[transform,box-shadow,background-color,color] duration-150 ease-out disabled:cursor-not-allowed",
          sz,
          variants[variant],
          className,
        )}
        {...p}
      >
        {loading && <span className="absolute inset-0 grid place-items-center"><Spinner /></span>}
        <span className={cx("inline-flex items-center gap-2", loading && "opacity-0")}>{children}</span>
      </button>
    );
  },
);

export function Spinner({ className }: { className?: string }) {
  return <span className={cx("inline-block h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent", className)} aria-label="Loading" />;
}

/** A ruled panel. Structure comes from 1px rules, not shadows. */
export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cx("rounded-sm border border-rule bg-card", className)} {...p}>{children}</div>;
}

/** paper-2 shimmer (keyframes live in the shell's <AppStyles />) */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skel rounded-sm", className)} aria-hidden />;
}

export function Empty({ title, body, action, kicker = "No news yet" }: { title: string; body?: ReactNode; action?: ReactNode; kicker?: string; icon?: ReactNode }) {
  return (
    <div className="border-y border-rule px-6 py-12 text-center">
      <p className="caps text-mute">{kicker}</p>
      <p className="mt-2 font-serif text-3xl leading-none tracking-display text-ink">{title}</p>
      {body && <p className="mx-auto mt-3 max-w-sm text-sm text-ink-2">{body}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

/** Masthead-style page header: kicker, serif title, ink rule. */
export function PageHeader({ title, sub, right, kicker }: { title: ReactNode; sub?: ReactNode; right?: ReactNode; kicker?: ReactNode }) {
  return (
    <header className="mb-6 border-b border-rule-strong pb-4">
      {kicker && <p className="caps mb-2 flex items-center gap-2 text-mute">{kicker}</p>}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="font-serif text-[44px] leading-[0.9] tracking-display text-ink md:text-[60px]">{title}</h1>
          {sub && <p className="mt-2 text-sm text-ink-2">{sub}</p>}
        </div>
        {right}
      </div>
    </header>
  );
}

/** Section head inside a page: small caps label + optional right slot, ruled below. */
export function SectionHead({ title, right, serif, className }: { title: ReactNode; right?: ReactNode; serif?: boolean; className?: string }) {
  return (
    <div className={cx("flex items-end justify-between gap-3 border-b border-rule-strong pb-2", className)}>
      {serif ? <h2 className="font-serif text-[28px] leading-none tracking-display">{title}</h2> : <h2 className="caps text-ink">{title}</h2>}
      {right}
    </div>
  );
}

type ChipTone = "ink" | "mute" | "outline" | "yes" | "no" | "signal" | "yesSolid" | "noSolid";
export function Chip({ tone = "mute", children, className }: { tone?: ChipTone; children: ReactNode; className?: string }) {
  const t = {
    ink: "bg-ink text-paper",
    mute: "bg-paper-2 text-ink-2",
    outline: "border border-rule text-ink-2",
    yes: "bg-yes-soft text-yes-ink",
    no: "bg-no-soft text-no-ink",
    signal: "bg-signal-soft text-signal-ink",
    yesSolid: "bg-yes text-white",
    noSolid: "bg-no text-white",
  }[tone];
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-[2px] text-[10.5px] font-semibold uppercase tracking-[0.08em]", t, className)}>{children}</span>;
}

/** YES/NO side tag, square, used in tables. */
export function SideTag({ side, className }: { side: "YES" | "NO"; className?: string }) {
  return (
    <span className={cx("num inline-flex h-5 w-9 items-center justify-center rounded-sm text-[11px] font-bold", side === "YES" ? "bg-yes-soft text-yes-ink" : "bg-no-soft text-no-ink", className)}>
      {side}
    </span>
  );
}

export function LiveDot({ className }: { className?: string }) {
  return <span className={cx("inline-block h-1.5 w-1.5 shrink-0 animate-pulseDot rounded-full bg-signal", className)} aria-hidden />;
}

export function Live({ label = "Live" }: { label?: string }) {
  return <span className="caps inline-flex items-center gap-1.5 text-signal-ink"><LiveDot />{label}</span>;
}

export function Toggle({ checked, onChange, label, id }: { checked: boolean; onChange: (b: boolean) => void; label: string; id?: string }) {
  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx("relative h-5 w-9 shrink-0 rounded-full border transition-colors duration-150", checked ? "border-ink bg-ink" : "border-rule bg-paper-3")}
    >
      <span className={cx("absolute top-[2px] h-3.5 w-3.5 rounded-full transition-[left] duration-150", checked ? "left-[18px] bg-paper" : "left-[2px] bg-card shadow-[0_0_0_1px_#D8D2C3]")} />
    </button>
  );
}

/** shared 1s clock so every countdown ticks together */
let clockSubs = new Set<(n: number) => void>();
let clockTimer: ReturnType<typeof setInterval> | null = null;
export function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    clockSubs.add(setNow);
    if (!clockTimer) clockTimer = setInterval(() => { const n = Date.now(); clockSubs.forEach((f) => f(n)); }, 1000);
    return () => {
      clockSubs.delete(setNow);
      if (!clockSubs.size && clockTimer) { clearInterval(clockTimer); clockTimer = null; clockSubs = new Set(); }
    };
  }, []);
  return now;
}

/** ticking mono countdown; signal-coloured under 30 minutes */
export function Countdown({ to, className }: { to: string; className?: string }) {
  const now = useNow();
  const left = now === null ? Infinity : msLeft(to, now);
  return (
    <span className={cx("num", left < 30 * 60_000 && left > 0 && "font-semibold text-signal", className)} suppressHydrationWarning>
      {now === null ? "—" : countdown(to, now)}
    </span>
  );
}

/** flashes yes-soft (up) / no-soft (down) on change */
export function PriceFlash({ value, className, format = (v: number) => pct(v) }: { value: number; className?: string; format?: (v: number) => string }) {
  const prev = useRef(value);
  const [flash, setFlash] = useState<{ dir: "up" | "down"; n: number } | null>(null);
  useEffect(() => {
    if (value !== prev.current) {
      setFlash((f) => ({ dir: value > prev.current ? "up" : "down", n: (f?.n ?? 0) + 1 }));
      prev.current = value;
    }
  }, [value]);
  return (
    <span
      key={flash?.n ?? 0}
      className={cx("num rounded-sm px-0.5", flash?.dir === "up" && "animate-flashUp", flash?.dir === "down" && "animate-flashDown", className)}
    >
      {format(value)}
    </span>
  );
}

/** 4–6px probability track, YES share in green */
export function ProbBar({ p, className }: { p: number; className?: string }) {
  return (
    <div className={cx("relative h-1 w-full overflow-hidden rounded-full bg-paper-3", className)} aria-hidden>
      <div className="absolute inset-y-0 left-0 rounded-full bg-yes transition-[width] duration-200 ease-out" style={{ width: `${Math.max(0, Math.min(100, p * 100))}%` }} />
    </div>
  );
}

export function Stat({ label, value, sub, accent, className }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean; className?: string }) {
  return (
    <div className={cx("min-w-0 px-4 py-3", className)}>
      <p className="caps text-mute">{label}</p>
      <p className={cx("num mt-1 truncate text-[22px] font-medium leading-tight tracking-tight md:text-[26px]", accent ? "text-signal" : "text-ink")}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-mute">{sub}</p>}
    </div>
  );
}

/** A row of stats separated by vertical hairlines, ruled top & bottom. */
export function StatStrip({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("grid gap-px border-y border-rule bg-rule [&>*]:bg-card", className)}>{children}</div>;
}

/** Ledger line: label …… value */
export function Line({ label, value, strong, tone, className }: { label: ReactNode; value: ReactNode; strong?: boolean; tone?: "yes" | "signal" | "mute"; className?: string }) {
  return (
    <div className={cx("flex items-baseline justify-between gap-3 py-1.5", className)}>
      <span className="text-[13px] text-ink-2">{label}</span>
      <span className={cx("num text-[13px]", strong && "font-semibold text-ink", tone === "yes" && "font-semibold text-yes", tone === "signal" && "font-semibold text-signal", tone === "mute" && "text-mute")}>{value}</span>
    </div>
  );
}

export function Modal({ open, onClose, children, title, wide }: { open: boolean; onClose: () => void; children: ReactNode; title?: string; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/40 md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cx("max-h-[92vh] w-full overflow-y-auto border border-rule-strong bg-card p-5 shadow-hard md:rounded-sm md:p-6", wide ? "md:max-w-2xl" : "md:max-w-md")}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
          >
            {title && <h2 className="mb-4 border-b border-rule-strong pb-3 font-serif text-3xl leading-none tracking-display">{title}</h2>}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Underlined tab strip (newspaper section tabs). */
export function Tabs<T extends string>({ value, onChange, options, className, size = "md" }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string; size?: "sm" | "md" }) {
  return (
    <div className={cx("flex gap-5 overflow-x-auto", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "relative shrink-0 whitespace-nowrap border-b-2 pb-2 pt-1 font-semibold transition-colors duration-150",
            size === "sm" ? "text-[13px]" : "text-sm",
            value === o.value ? "border-signal text-ink" : "border-transparent text-mute hover:text-ink",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Boxed segmented control (for compact toggles). */
export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cx("inline-flex divide-x divide-rule-strong rounded-sm border border-rule-strong", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("inline-flex h-8 items-center justify-center gap-1 px-3 text-xs font-semibold transition-colors duration-150", value === o.value ? "bg-ink text-paper" : "bg-transparent text-ink-2 hover:bg-paper-2")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx("h-10 w-full rounded-sm border border-rule bg-card px-3 text-sm text-ink placeholder:text-mute focus:border-ink focus:outline-none", p.className)} />;
}

export function Label({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return <span className="caps mb-1.5 flex items-center justify-between text-mute">{children}{right}</span>;
}

export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  return {
    copied,
    copy: async (text: string) => {
      try { await navigator.clipboard.writeText(text); } catch {}
      setCopied(text);
      setTimeout(() => setCopied(null), 1500);
    },
  };
}

/* ---------- tables ---------- */
export function Th({ children, className, align = "left", onClick, sorted }: { children?: ReactNode; className?: string; align?: "left" | "right" | "center"; onClick?: () => void; sorted?: "asc" | "desc" | null }) {
  const inner = (
    <>
      {children}
      {sorted && <span className="ml-1 text-signal">{sorted === "asc" ? "↑" : "↓"}</span>}
    </>
  );
  return (
    <th
      scope="col"
      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
      className={cx("caps whitespace-nowrap px-3 py-2 font-semibold text-mute", align === "right" && "text-right", align === "center" && "text-center", className)}
    >
      {onClick ? <button onClick={onClick} className={cx("caps inline-flex items-center hover:text-ink", sorted && "text-ink")}>{inner}</button> : inner}
    </th>
  );
}

export function Table({ children, className, minWidth }: { children: ReactNode; className?: string; minWidth?: number }) {
  return (
    <div className={cx("overflow-x-auto border-y border-rule-strong bg-card", className)}>
      <table className="w-full border-collapse text-sm" style={minWidth ? { minWidth } : undefined}>{children}</table>
    </div>
  );
}

export const tr = "border-t border-rule transition-colors duration-150 hover:bg-paper-2/60";
export const td = "px-3 py-2.5 align-middle";
