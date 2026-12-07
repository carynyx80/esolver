"use client";
import type { Stats } from "@called/core";
import { useEffect, useState } from "react";
import { readUsdcBalance } from "./live";
import { LiveDot, PaperBadge } from "./ui";

const MICRO = 1_000_000;
type Chain = { name: string; explorerUrl: string; rpcUrl: string; usdc: string };
type R = { wallet: number | null; liabilities: number; hedge: number | null; status: "loading" | "ok" | "error" | "unconfigured" };

const fmt = (micro: number | null) =>
  micro === null ? "—" : "$" + (micro / MICRO).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Line({ k, sub, v, tag }: { k: string; sub?: React.ReactNode; v: React.ReactNode; tag?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-dashed border-rule py-3">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-[14px] text-ink">
          {k} {tag}
        </p>
        {sub && <p className="num mt-0.5 truncate text-[11.5px] text-mute">{sub}</p>}
      </div>
      <p className="num shrink-0 text-[15px] font-medium">{v}</p>
    </div>
  );
}

/** Proof of reserves as a ledger: live Elysium balanceOf(company wallet) vs user liabilities. */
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
  const [updated, setUpdated] = useState<string | null>(null);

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
        setUpdated(new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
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
  // comparing a live balance with paper-demo liabilities is meaningless, so the ratio waits for real ledger data
  const ratio = liabilitiesPaper || r.wallet === null || r.liabilities <= 0 ? null : assets / r.liabilities;
  const covered = ratio !== null && ratio >= 1;
  const barPct = ratio === null ? 0 : Math.min(100, (Math.min(ratio, 2) / 2) * 100);
  const short = wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : "";

  const walletValue =
    r.status === "unconfigured" ? <span className="text-mute">not set</span> : r.status === "loading" && r.wallet === null ? <span className="text-mute">reading…</span> : fmt(r.wallet);

  return (
    <div className="rounded-sm border border-ink bg-card shadow-hard">
      <div className="flex items-center justify-between border-b border-ink px-4 py-2.5 sm:px-5">
        <p className="caps text-ink">Reserve ledger</p>
        <p className="num flex items-center gap-2 text-[11px] text-mute">
          {r.status === "error" ? "RPC unavailable, retrying" : updated ? `read ${updated}` : "reading chain…"}
          {r.status === "ok" && <LiveDot label={null} />}
        </p>
      </div>
      <div className="px-4 sm:px-5">
        <p className="caps pt-4 !text-[10px] text-mute">Assets</p>
        <Line
          k="Company wallet"
          sub={wallet ? `${short} · USDC on ${chain.name}` : `Set NEXT_PUBLIC_COMPANY_WALLET to read ${chain.name}`}
          v={walletValue}
          tag={r.status === "ok" ? <span className="caps !text-[9.5px] text-signal">Live</span> : undefined}
        />
        {r.hedge !== null && <Line k="Hedge venue" sub="Hyperliquid margin" v={fmt(r.hedge)} />}
        <p className="caps pt-5 !text-[10px] text-mute">Liabilities</p>
        <Line k="User balances + positions" sub="from the double-entry ledger" v={fmt(r.liabilities)} tag={liabilitiesPaper ? <PaperBadge /> : undefined} />

        <div className="flex items-end justify-between gap-4 pb-2 pt-5">
          <div>
            <p className="caps !text-[10px] text-mute">Reserve ratio</p>
            <p className="mt-1 text-[12px] text-mute">{liabilitiesPaper ? "Shown once live ledger liabilities are connected" : "assets ÷ liabilities"}</p>
          </div>
          <p className={`num text-[44px] font-medium leading-none tracking-tight ${covered ? "text-yes" : "text-ink"}`}>
            {ratio === null ? "—" : `${(ratio * 100).toFixed(0)}%`}
          </p>
        </div>
        <div className="relative mb-1 h-[6px] bg-paper-3">
          <div className={`h-full transition-[width] duration-700 ${covered ? "bg-yes" : "bg-ink"}`} style={{ width: `${barPct}%` }} />
          <span className="absolute -top-1 left-1/2 h-[14px] w-px bg-ink" aria-hidden />
        </div>
        <div className="num flex justify-between pb-4 text-[10px] text-mute">
          <span>0%</span>
          <span>100% covered</span>
          <span>200%</span>
        </div>
      </div>
      {wallet && (
        <a
          href={`${chain.explorerUrl}/address/${wallet}`}
          target="_blank"
          rel="noreferrer"
          className="caps flex items-center justify-between border-t border-ink px-4 py-3 text-ink transition-colors hover:bg-ink hover:text-paper sm:px-5"
        >
          Verify on the {chain.name} explorer
          <span aria-hidden>↗</span>
        </a>
      )}
    </div>
  );
}
