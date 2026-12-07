"use client";
import type { Stats } from "@called/core";
const MICRO = 1_000_000;
type Chain = { name: string; explorerUrl: string; rpcUrl: string; usdc: string };
import { useEffect, useState } from "react";
import { readUsdcBalance } from "./live";
import { PaperBadge } from "./PaperBadge";

type R = { wallet: number | null; liabilities: number; hedge: number | null; status: "loading" | "ok" | "error" | "unconfigured" };

const fmt = (micro: number | null) =>
  micro === null ? "—" : "$" + (micro / MICRO).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function Reserves({
  chain,
  apiUrl,
  wallet,
  initial,
  liabilitiesPaper,
}: {
  chain: Chain;
  apiUrl: string;
  wallet: string;
  initial: Stats["reserves"];
  liabilitiesPaper: boolean;
}) {
  const [r, setR] = useState<R>({
    wallet: initial.companyWalletUsdc,
    liabilities: initial.userLiabilities,
    hedge: initial.hedgeVenueUsdc,
    status: apiUrl || wallet ? "loading" : "unconfigured",
  });
  const [updated, setUpdated] = useState<Date | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        if (apiUrl) {
          const res = await fetch(`${apiUrl}/v1/stats`, { cache: "no-store" });
          const s = (await res.json()) as Stats;
          if (!alive) return;
          setR({ wallet: s.reserves.companyWalletUsdc, liabilities: s.reserves.userLiabilities, hedge: s.reserves.hedgeVenueUsdc, status: "ok" });
        } else if (wallet) {
          const bal = await readUsdcBalance(wallet, chain.rpcUrl, chain.usdc);
          if (!alive) return;
          setR((p) => ({ ...p, wallet: bal, status: "ok" }));
        } else return;
        setUpdated(new Date());
      } catch {
        if (alive) setR((p) => ({ ...p, status: "error" }));
      }
    };
    load();
    const t = window.setInterval(load, 30_000);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [apiUrl, wallet, chain.rpcUrl, chain.usdc]);

  const assets = (r.wallet ?? 0) + (r.hedge ?? 0);
  const ratio = r.wallet === null || r.liabilities <= 0 ? null : assets / r.liabilities;
  const covered = ratio !== null && ratio >= 1;
  const barPct = ratio === null ? 0 : Math.min(100, (Math.min(ratio, 2) / 2) * 100);

  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_1fr_1.2fr]">
      <div className="rounded-3xl border border-line bg-night p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-[0.14em] text-mute">Company wallet · USDC</p>
          {r.status === "ok" && <span className="h-2 w-2 animate-pulseDot rounded-full bg-lime" aria-label="live" />}
        </div>
        <p className="num mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
          {r.status === "unconfigured" ? <span className="text-2xl text-mute sm:text-3xl">Wallet not configured</span> : r.status === "loading" ? <span className="text-mute">…</span> : fmt(r.wallet)}
        </p>
        <p className="num mt-3 truncate text-xs text-mute">
          {wallet ? (
            <a href={`${chain.explorerUrl}/address/${wallet}`} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-white hover:underline">
              {wallet.slice(0, 6)}…{wallet.slice(-4)} on {chain.name} ↗
            </a>
          ) : (
            `Set NEXT_PUBLIC_COMPANY_WALLET to read balanceOf on ${chain.name}`
          )}
          {r.status === "error" && " · RPC unavailable, retrying"}
        </p>
        {r.hedge !== null && <p className="num mt-2 text-xs text-mute">+ {fmt(r.hedge)} on hedge venue</p>}
      </div>
      <div className="rounded-3xl border border-line bg-night p-6 sm:p-8">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs uppercase tracking-[0.14em] text-mute">User liabilities</p>
          {liabilitiesPaper && <PaperBadge />}
        </div>
        <p className="num mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{fmt(r.liabilities)}</p>
        <p className="mt-3 text-xs text-mute">Sum of all user balances + open positions, derived from the ledger.</p>
      </div>
      <div className="flex flex-col justify-between rounded-3xl border border-line bg-night p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-[0.14em] text-mute">Reserve ratio</p>
          {updated && <p className="num text-[10px] text-mute">updated {updated.toLocaleTimeString()}</p>}
        </div>
        <p className={`num mt-4 text-6xl font-semibold tracking-tight sm:text-7xl ${covered ? "text-lime" : "text-white"}`}>
          {ratio === null ? "—" : `${(ratio * 100).toFixed(0)}%`}
        </p>
        <div className="mt-6">
          <div className="relative h-2 overflow-hidden rounded-full bg-line">
            <div className={`h-full rounded-full transition-[width] duration-1000 ${covered ? "bg-lime" : "bg-white"}`} style={{ width: `${barPct}%` }} />
            <span className="absolute left-1/2 top-0 h-full w-px bg-white/60" />
          </div>
          <div className="num mt-2 flex justify-between text-[10px] text-mute">
            <span>0%</span>
            <span>100% covered</span>
            <span>200%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
