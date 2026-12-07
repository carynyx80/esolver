"use client";
import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { countdown, pct } from "@/lib/format";

export function cx(...a: (string | false | null | undefined)[]) {
  return a.filter(Boolean).join(" ");
}

type Variant = "lime" | "white" | "outline" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  lime: "bg-lime text-black hover:brightness-110 disabled:bg-lime/30 disabled:text-black/60",
  white: "bg-white text-black hover:bg-white/90 disabled:bg-white/30",
  outline: "border border-white/80 text-white hover:bg-white hover:text-black disabled:border-white/20 disabled:text-white/40 disabled:hover:bg-transparent",
  ghost: "text-white/80 hover:text-white hover:bg-white/5 disabled:text-white/30",
  danger: "border border-white/30 text-white hover:border-white disabled:opacity-40",
};
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean }>(
  function Button({ variant = "lime", size = "md", loading, className, children, disabled, ...p }, ref) {
    const sz = size === "sm" ? "h-8 px-3 text-xs" : size === "lg" ? "h-14 px-6 text-base" : "h-11 px-4 text-sm";
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cx(
          "relative inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold tracking-tight transition-all duration-150 active:scale-[.97] disabled:cursor-not-allowed disabled:active:scale-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime",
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
  return <span className={cx("inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent", className)} aria-label="Loading" />;
}

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cx("rounded-2xl border border-line bg-night", className)} {...p}>{children}</div>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-lg bg-white/[.06]", className)} />;
}

export function Empty({ title, body, action, icon }: { title: string; body?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line px-6 py-14 text-center">
      {icon && <div className="mb-4 text-mute">{icon}</div>}
      <p className="font-display text-xl font-bold tracking-tight">{title}</p>
      {body && <p className="mt-2 max-w-sm text-sm text-mute">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
      <div>
        <h1 className="font-display text-4xl font-extrabold leading-none tracking-tightest md:text-6xl">{title}</h1>
        {sub && <p className="mt-2 text-sm text-mute md:text-base">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

type ChipTone = "lime" | "white" | "mute" | "outline";
export function Chip({ tone = "mute", children, className }: { tone?: ChipTone; children: ReactNode; className?: string }) {
  const t = {
    lime: "bg-lime text-black",
    white: "bg-white text-black",
    mute: "bg-white/[.06] text-white/70",
    outline: "border border-white/60 text-white",
  }[tone];
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide", t, className)}>{children}</span>;
}

export function LiveDot({ className }: { className?: string }) {
  return <span className={cx("inline-block h-1.5 w-1.5 animate-pulseDot rounded-full bg-lime", className)} />;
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
      className={cx("relative h-6 w-11 shrink-0 rounded-full border transition-colors", checked ? "border-lime bg-lime" : "border-line bg-surface")}
    >
      <motion.span layout transition={{ type: "spring", stiffness: 600, damping: 35 }} className={cx("absolute top-0.5 h-4 w-4 rounded-full", checked ? "right-0.5 bg-black" : "left-0.5 bg-white/70")} />
    </button>
  );
}

/** ticking countdown to an ISO timestamp */
export function Countdown({ to, className }: { to: string; className?: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return <span className={cx("num", className)} suppressHydrationWarning>{now === null ? "—" : countdown(to, now)}</span>;
}

/** flashes lime (up) or white (down) when the value changes */
export function PriceFlash({ value, className, format = (v: number) => pct(v) }: { value: number; className?: string; format?: (v: number) => string }) {
  const prev = useRef(value);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    if (value !== prev.current) {
      setFlash(value > prev.current ? "up" : "down");
      prev.current = value;
      const id = setTimeout(() => setFlash(null), 700);
      return () => clearTimeout(id);
    }
  }, [value]);
  return (
    <span
      className={cx(
        "num rounded px-0.5 transition-colors duration-500",
        flash === "up" && "bg-lime/25 text-lime",
        flash === "down" && "bg-white/20",
        className,
      )}
    >
      {format(value)}
    </span>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className="rounded-2xl border border-line bg-night p-4 md:p-5">
      <p className="text-[11px] font-semibold uppercase tracking-widest text-mute">{label}</p>
      <p className={cx("num mt-2 text-2xl font-semibold tracking-tight md:text-3xl", accent && "text-lime")}>{value}</p>
      {sub && <p className="mt-1 text-xs text-mute">{sub}</p>}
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
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={cx("max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-night p-5 md:rounded-3xl md:p-6", wide ? "md:max-w-2xl" : "md:max-w-md")}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 400, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
          >
            {title && <h2 className="mb-4 font-display text-2xl font-bold tracking-tight">{title}</h2>}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cx("inline-flex rounded-full border border-line bg-night p-1", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("relative rounded-full px-3 py-1.5 text-xs font-semibold transition-colors", value === o.value ? "text-black" : "text-white/70 hover:text-white")}
        >
          {value === o.value && <motion.span layoutId={`seg-${options.map((x) => x.value).join("")}`} className="absolute inset-0 rounded-full bg-white" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx("h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-white placeholder:text-mute focus:border-white/40 focus:outline-none", p.className)} />;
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
