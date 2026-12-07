"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Market, Position } from "@called/core";
import { useCashout, useCashoutQuote, useMarket, useMarketMap, useMyBets } from "@/lib/client/hooks";
import { usd, cents, multiple, timeAgo } from "@/lib/format";
import { AuthGate } from "@/components/app/auth";
import { Button, Card, Chip, Countdown, Empty, PageHeader, Segmented, Skeleton, cx } from "@/components/app/ui";
import { I } from "@/components/app/icons";
import { ogImageUrl, xIntentUrl } from "@/components/app/share";

function StatusChip({ s }: { s: Position["status"] }) {
  if (s === "WON") return <Chip tone="lime">Won</Chip>;
  if (s === "LOST") return <Chip>Lost</Chip>;
  if (s === "CASHED_OUT") return <Chip tone="white">Cashed out</Chip>;
  if (s === "VOID") return <Chip>Void · refunded</Chip>;
  return <Chip tone="outline">Open</Chip>;
}

function OpenBet({ b, m: listed }: { b: Position; m?: Market }) {
  const fetched = useMarket(listed ? undefined : b.marketId);
  const m = listed ?? fetched.data;
  const cq = useCashoutQuote(b.id);
  const cash = useCashout();
  const [confirm, setConfirm] = useState(false);
  const payout = b.shares * 1_000_000;
  const pnl = cq.data ? cq.data.net - b.stake : null;
  return (
    <Card className="p-4 md:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone={b.side === "YES" ? "lime" : "outline"}>{b.side}</Chip>
            <StatusChip s={b.status} />
            {b.private && <Chip><I.eyeOff width={10} height={10} /> Anonymous</Chip>}
            {b.copiedFromUserId && <Chip>Copied</Chip>}
          </div>
          <Link href={`/app/markets/${encodeURIComponent(b.marketId)}`} className="mt-2 block font-display text-lg font-bold leading-tight tracking-tight hover:underline">
            {m?.question ?? b.marketId}
          </Link>
          <p className="mt-1 text-xs text-mute">{timeAgo(b.createdAt)}{m && <> · closes in <Countdown to={m.closesAt} /></>}</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Cell label="Stake" value={usd(b.stake)} />
        <Cell label="Entry" value={cents(b.price)} />
        <Cell label="Pays if right" value={usd(payout)} />
        <Cell label="Cash-out now" value={cq.data ? usd(cq.data.net) : "…"} sub={pnl != null ? <span className={pnl >= 0 ? "text-lime" : "text-white/70"}>{usd(pnl, { sign: true })}</span> : undefined} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {confirm ? (
          <>
            <Button size="sm" loading={cash.isPending} onClick={() => cash.mutate({ positionId: b.id, minNet: cq.data ? Math.floor(cq.data.net * 0.98) : undefined }, { onSettled: () => setConfirm(false) })}>
              Confirm cash-out {cq.data && usd(cq.data.net)}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
          </>
        ) : (
          <Button size="sm" variant="outline" disabled={!cq.data?.allowed} onClick={() => setConfirm(true)}>Cash out</Button>
        )}
        {cq.data && !cq.data.allowed && <span className="text-xs text-mute">{cq.data.reason ?? "Cash-out unavailable"}</span>}
        {cq.data?.allowed && <span className="text-xs text-mute">bid {cents(cq.data.price)} · fee {usd(cq.data.fee)}</span>}
      </div>
    </Card>
  );
}

function SettledBet({ b, m: listed }: { b: Position; m?: Market }) {
  const fetched = useMarket(listed ? undefined : b.marketId);
  const m = listed ?? fetched.data;
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const question = m?.question ?? b.marketId;
  const mult = b.stake ? b.payout / b.stake : 0;
  const card = { question, side: b.side, multiple: mult, payout: usd(b.payout) };
  return (
    <Card className={cx("p-4 md:p-5", b.status === "WON" && "border-lime/40")}>
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={b.side === "YES" ? "lime" : "outline"}>{b.side}</Chip>
        <StatusChip s={b.status} />
        {b.private && <Chip>Anonymous</Chip>}
        <span className="ml-auto text-xs text-mute">{b.settledAt ? timeAgo(b.settledAt) : timeAgo(b.createdAt)}</span>
      </div>
      <p className="mt-2 font-display text-lg font-bold leading-tight tracking-tight">{question}</p>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
        <span className="text-mute">Stake <span className="num text-white">{usd(b.stake)}</span></span>
        <span className="text-mute">Returned <span className={cx("num", b.status === "WON" ? "text-lime" : "text-white")}>{usd(b.payout)}</span></span>
        {b.status === "WON" && <span className="num font-semibold text-lime">{multiple(mult)}</span>}
      </div>
      {b.status === "WON" && origin && (
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={ogImageUrl(card)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-full bg-lime px-4 text-sm font-bold text-black">
            I called it ↗
          </a>
          <a href={xIntentUrl(origin, card)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-full border border-white/70 px-4 text-sm font-semibold hover:bg-white hover:text-black">
            <I.x width={14} height={14} /> Share to X
          </a>
        </div>
      )}
    </Card>
  );
}

function Cell({ label, value, sub }: { label: string; value: string; sub?: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-widest text-mute">{label}</p>
      <p className="num mt-0.5 font-semibold">{value}</p>
      {sub && <p className="num text-xs">{sub}</p>}
    </div>
  );
}

function BetsInner() {
  const params = useSearchParams();
  const [tab, setTab] = useState<"open" | "settled">(params.get("tab") === "settled" ? "settled" : "open");
  const open = useMyBets("OPEN");
  const settled = useMyBets("SETTLED");
  const map = useMarketMap();
  const list = tab === "open" ? open : settled;
  return (
    <>
      <PageHeader
        title="My Bets"
        sub="Live cash-out values update every few seconds."
        right={<Segmented value={tab} onChange={setTab} options={[{ value: "open", label: `Open${open.data ? ` · ${open.data.length}` : ""}` }, { value: "settled", label: `Settled${settled.data ? ` · ${settled.data.length}` : ""}` }]} />}
      />
      {list.isLoading ? (
        <div className="space-y-3"><Skeleton className="h-40" /><Skeleton className="h-40" /></div>
      ) : !list.data?.length ? (
        <Empty
          icon={<I.bets width={28} height={28} />}
          title={tab === "open" ? "No open bets" : "Nothing settled yet"}
          body={tab === "open" ? "Pick a market and make your first call." : "Settled bets and wins show up here."}
          action={<Link href="/app" className="inline-flex h-11 items-center rounded-full bg-lime px-5 text-sm font-semibold text-black">Browse markets</Link>}
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {list.data.map((b) => (tab === "open" ? <OpenBet key={b.id} b={b} m={map.get(b.marketId)} /> : <SettledBet key={b.id} b={b} m={map.get(b.marketId)} />))}
        </div>
      )}
    </>
  );
}

export default function BetsPage() {
  return (
    <AuthGate title="Sign in to see your bets">
      <Suspense fallback={null}><BetsInner /></Suspense>
    </AuthGate>
  );
}
