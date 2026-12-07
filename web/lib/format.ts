import { MICRO, ELYSIUM } from "@called/core";

/** micro-USDC → "$1,234.56" */
export function usd(micro: number | null | undefined, opts: { decimals?: number; sign?: boolean } = {}): string {
  if (micro == null || !Number.isFinite(micro)) return "—";
  const v = micro / MICRO;
  const d = opts.decimals ?? (Math.abs(v) >= 100_000 ? 0 : 2);
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const sign = v < 0 ? "-" : opts.sign && v > 0 ? "+" : "";
  return `${sign}$${s}`;
}

/** micro-USDC → "$1.2K" / "$3.4M" */
export function usdCompact(micro: number | null | undefined): string {
  if (micro == null || !Number.isFinite(micro)) return "—";
  const v = micro / MICRO;
  const a = Math.abs(v);
  if (a >= 1e9) return `$${(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
}

export const toMicro = (dollars: number) => Math.round(dollars * MICRO);
export const fromMicro = (micro: number) => micro / MICRO;

/** probability → "63%" */
export function pct(p: number | null | undefined, decimals = 0): string {
  if (p == null || !Number.isFinite(p)) return "—";
  return `${(p * 100).toFixed(decimals)}%`;
}

/** price → "63¢" */
export function cents(p: number): string {
  return `${(p * 100).toFixed(1).replace(/\.0$/, "")}¢`;
}

export function multiple(m: number | null | undefined): string {
  if (m == null || !Number.isFinite(m)) return "—";
  return `${m.toFixed(2)}×`;
}

export function compact(n: number): string {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function tokenAmount(s: string | number): string {
  const n = typeof s === "string" ? Number(s) : s;
  if (!Number.isFinite(n)) return String(s);
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

export function shortAddr(a?: string | null): string {
  if (!a) return "—";
  return a.length > 12 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a;
}

export function shortHash(h?: string | null): string {
  return h ? `${h.slice(0, 8)}…${h.slice(-6)}` : "—";
}

export const explorerTx = (h: string) => `${ELYSIUM.explorerUrl}/tx/${h}`;
export const explorerAddr = (a: string) => `${ELYSIUM.explorerUrl}/address/${a}`;
export const isRealTxHash = (h?: string | null): boolean => !!h && /^0x[0-9a-fA-F]{64}$/.test(h);

/** ms remaining → "2d 4h" / "3h 12m" / "04:12" (under an hour) / "Closed" */
export function countdown(closesAt: string | number, now = Date.now()): string {
  const t = typeof closesAt === "number" ? closesAt : Date.parse(closesAt);
  let ms = t - now;
  if (!Number.isFinite(ms)) return "—";
  if (ms <= 0) return "Closed";
  const d = Math.floor(ms / 86_400_000); ms -= d * 86_400_000;
  const h = Math.floor(ms / 3_600_000); ms -= h * 3_600_000;
  const m = Math.floor(ms / 60_000); ms -= m * 60_000;
  const s = Math.floor(ms / 1000);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** ms until close (negative once closed) */
export function msLeft(closesAt: string | number, now = Date.now()): number {
  const t = typeof closesAt === "number" ? closesAt : Date.parse(closesAt);
  return t - now;
}

/** signed price delta in cents → "▲1.2" / "▼0.4" / "—" */
export function delta(d: number): string {
  if (!Number.isFinite(d) || Math.abs(d) < 0.0005) return "—";
  return `${d > 0 ? "▲" : "▼"}${Math.abs(d * 100).toFixed(1)}`;
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.floor((now - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}
