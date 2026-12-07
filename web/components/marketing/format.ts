/** Client-safe formatters (no @called/core import, so the core barrel stays out of client bundles). */
const MICRO = 1_000_000;

export const pct = (p: number) => `${Math.round(p * 100)}%`;
export const yesCents = (p: number) => Math.min(99, Math.max(1, Math.round(p * 100)));
export const noCents = (p: number) => 100 - yesCents(p);

export function usd(micro: number, opts: { compact?: boolean; decimals?: number } = {}) {
  const v = micro / MICRO;
  if (opts.compact && Math.abs(v) >= 10_000)
    return "$" + Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v);
  return "$" + v.toLocaleString("en-US", { minimumFractionDigits: opts.decimals ?? 0, maximumFractionDigits: opts.decimals ?? 0 });
}

export function compact(n: number) {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** DESIGN.md countdown: `3d 4h`, `2h 14m`, or `04:12` under an hour. `urgent` = under 30 minutes. */
export function countdown(closesAt: string, now: number): { label: string; urgent: boolean } {
  const ms = Date.parse(closesAt) - now;
  if (!Number.isFinite(ms) || ms <= 0) return { label: "closed", urgent: true };
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const urgent = ms < 30 * 60_000;
  if (d >= 1) return { label: `${d}d ${h}h`, urgent };
  if (h >= 1) return { label: `${h}h ${pad(m)}m`, urgent };
  return { label: `${pad(m)}:${pad(s % 60)}`, urgent };
}
