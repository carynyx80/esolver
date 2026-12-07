"use client";
import { useEffect, useRef } from "react";

/**
 * Counts up to `value` when scrolled into view, then (optionally) keeps drifting upward by `drift` units/sec
 * so paper-demo counters feel live. Writes to the DOM directly (no re-renders).
 */
export function CountUp({
  value,
  format = "number",
  drift = 0,
  decimals = 0,
  className,
}: {
  value: number;
  format?: "number" | "usd" | "compact";
  drift?: number;
  decimals?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const fmt = (v: number) => {
    if (format === "compact") return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(v);
    const s = v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return format === "usd" ? `$${s}` : s;
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let int = 0;
    let current = value;
    const startDrift = () => {
      if (!drift) return;
      int = window.setInterval(() => {
        current += drift * (0.6 + Math.random() * 0.8) * 2;
        el.textContent = fmt(current);
      }, 2000);
    };
    if (reduce) {
      el.textContent = fmt(value);
      startDrift();
      return () => window.clearInterval(int);
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const t0 = performance.now();
        const D = 1600;
        const tick = (now: number) => {
          const k = Math.min(1, (now - t0) / D);
          const eased = 1 - Math.pow(1 - k, 4);
          el.textContent = fmt(value * eased);
          if (k < 1) raf = requestAnimationFrame(tick);
          else startDrift();
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      window.clearInterval(int);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, drift]);
  return (
    <span ref={ref} className={className}>
      {fmt(value)}
    </span>
  );
}
