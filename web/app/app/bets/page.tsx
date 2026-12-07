"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LIMITS, MICRO, type Market, type Position } from "@called/core";
import { useCashout, useCashoutQuote, useMarket, useMarketMap, useMe, useMyBets } from "@/lib/client/hooks";
import { usd, cents, multiple, timeAgo, msLeft, dateTime } from "@/lib/format";
import { AuthGate } from "@/components/app/auth";
import { Button, Chip, Countdown, Empty, PageHeader, SideTag, Skeleton, Stat, StatStrip, Tabs, Th, cx, useNow } from "@/components/app/ui";
import { I } from "@/components/app/icons";
import { marketHref } from "@/components/app/market";
import { sharePageUrl, xIntentUrl } from "@/components/app/share";

function StatusChip({ s }: { s: Position["status"] }) {
  if (s === "WON") return <Chip tone="yes">Won</Chip>;
  if (s === "LOST") return <Chip>Lost</Chip>;
  if (s === "CASHED_OUT") return <Chip tone="outline">Cashed out</Chip>;
  if (s === "VOID") return <Chip>Void · refunded</Chip>;
  return <Chip tone="signal">Open</Chip>;
}

/* ------------------------------------------------------------------ */
/* Open                                                                */
/* ------------------------------------------------------------------ */
function OpenRow({ b, m: listed }: { b: Position; m?: Market }) {
  const fetched = useMarket(listed ? undefined : b.marketId);
  const m = listed ?? fetched.data;
  const cq = useCashoutQuote(b.id);
  const cash = useCashout();
  const now = useNow();
  const [confirm, setConfirm] = useState(false);
  const payout = b.shares * MICRO;
  const pnl = cq.data ? cq.data.net - b.stake : null;
  const mark = m ? (b.side === "YES" ? m.yesPrice : 1 - m.yesPrice) : null;
  const nearClose = !!m && now !== null && msLeft(m.closesAt, now) < LIMITS.CASHOUT_CUTOFF_MS;
  const blocked = nearClose ? "Locked · under 30 min to close" : cq.data && !cq.data.allowed ? cq.data.reason ?? "Cash-out unavailable" : null;

  return (
    <tr className="border-t border-rule align-top transition-colors duration-150 hover:bg-paper-2/60">
      <td className="py-3 pl-4 pr-3">
        <div className="flex items-start gap-2.5">
          <SideTag side={b.side} className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <Link href={marketHref(b.marketId)} className="line-clamp-2 text-[14px] font-medium leading-snug text-ink hover:underline">{m?.question ?? b.marketId}</Link>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-mute">
              <span className="num">{timeAgo(b.createdAt)}</span>
              {m && <span>closes <Countdown to={m.closesAt} /></span>}
              {b.private && <span className="inline-flex items-center gap-1"><I.eyeOff width={11} height={11} />anon</span>}
              {b.copiedFromUserId && <span>copied</span>}
            </p>
          </div>
        </div>
      </td>
      <td className="num px-3 py-3 text-right">{usd(b.stake)}</td>
      <td className="num px-3 py-3 text-right text-ink-2">{cents(b.price)}</td>
      <td className="num px-3 py-3 text-right">{mark != null ? cents(mark) : "—"}</td>
      <td className="num px-3 py-3 text-right">{usd(payout)}</td>
      <td className="px-3 py-3 text-right">
        <span className="num block font-semibold">{cq.data ? usd(cq.data.net) : <Skeleton className="ml-auto h-4 w-14" />}</span>
        {pnl != null && <span className={cx("num block text-[11px]", pnl >= 0 ? "text-yes" : "text-no")}>{usd(pnl, { sign: true })}</span>}
      </td>
      <td className="w-[150px] py-3 pl-3 pr-4 text-right">
        {confirm ? (
          <div className="flex flex-wrap justify-end gap-1">
            <Button size="xs" variant="signal" loading={cash.isPending} onClick={() => cash.mutate({ positionId: b.id, minNet: cq.data ? Math.floor(cq.data.net * 0.98) : undefined }, { onSettled: () => setConfirm(false) })}>
              Confirm {cq.data && usd(cq.data.net)}
            </Button>
            <Button size="xs" variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
          </div>
        ) : (
          <Button size="xs" variant="outline" disabled={!!blocked || !cq.data} onClick={() => setConfirm(true)} title={blocked ?? undefined}>Cash out</Button>
        )}
        {blocked ? <p className="mt-1 text-[11px] leading-tight text-signal-ink">{blocked}</p> : cq.data && <p className="num mt-1 text-[11px] text-mute">bid {cents(cq.data.price)} · fee {usd(cq.data.fee)}</p>}
      </td>
    </tr>
  );
}

function OpenCard({ b, m: listed }: { b: Position; m?: Market }) {
  // mobile ledger entry
  const fetched = useMarket(listed ? undefined : b.marketId);
  const m = listed ?? fetched.data;
  const cq = useCashoutQuote(b.id);
  const cash = useCashout();
  const now = useNow();
  const [confirm, setConfirm] = useState(false);
  const pnl = cq.data ? cq.data.net - b.stake : null;
  const nearClose = !!m && now !== null && msLeft(m.closesAt, now) < LIMITS.CASHOUT_CUTOFF_MS;
  const blocked = nearClose ? "Locked · under 30 min to close" : cq.data && !cq.data.allowed ? cq.data.reason ?? "Cash-out unavailable" : null;
  return (
    <div className="border-b border-rule bg-card px-3 py-3">
      <div className="flex items-start gap-2.5">
        <SideTag side={b.side} className="mt-0.5 shrink-0" />
        <Link href={marketHref(b.marketId)} className="min-w-0 flex-1 text-[14px] font-medium leading-snug">{m?.question ?? b.marketId}</Link>
      </div>
      <dl className="mt-2.5 grid grid-cols-4 gap-2 text-[12px]">
        <div><dt className="caps text-[9px] text-mute">Stake</dt><dd className="num">{usd(b.stake)}</dd></div>
        <div><dt className="caps text-[9px] text-mute">Entry</dt><dd className="num">{cents(b.price)}</dd></div>
        <div><dt className="caps text-[9px] text-mute">Pays</dt><dd className="num">{usd(b.shares * MICRO)}</dd></div>
        <div className="text-right"><dt className="caps text-[9px] text-mute">Cash-out</dt><dd className="num font-semibold">{cq.data ? usd(cq.data.net) : "…"}</dd>{pnl != null && <dd className={cx("num text-[11px]", pnl >= 0 ? "text-yes" : "text-no")}>{usd(pnl, { sign: true })}</dd>}</div>
      </dl>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[11px] text-mute">{blocked ? <span className="text-signal-ink">{blocked}</span> : m ? <>Closes <Countdown to={m.closesAt} /></> : null}</span>
        {confirm ? (
          <span className="flex gap-1">
            <Button size="xs" variant="signal" loading={cash.isPending} onClick={() => cash.mutate({ positionId: b.id, minNet: cq.data ? Math.floor(cq.data.net * 0.98) : undefined }, { onSettled: () => setConfirm(false) })}>Confirm</Button>
            <Button size="xs" variant="ghost" onClick={() => setConfirm(false)}>Cancel</Button>
          </span>
        ) : (
          <Button size="xs" variant="outline" disabled={!!blocked || !cq.data} onClick={() => setConfirm(true)}>Cash out</Button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Settled                                                             */
/* ------------------------------------------------------------------ */
function ShareLinks({ b, question }: { b: Position; question: string }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  if (b.status !== "WON" || !origin) return null;
  const card = { question, side: b.side, multiple: b.stake ? b.payout / b.stake : 0, payout: usd(b.payout) };
  return (
    <span className="inline-flex gap-1">
      <a href={sharePageUrl(origin, card)} target="_blank" rel="noreferrer" className="inline-flex h-7 items-center gap-1 rounded-sm bg-ink px-2.5 text-[12px] font-semibold text-paper hover:bg-ink-2">I called it ↗</a>
      <a href={xIntentUrl(origin, card)} target="_blank" rel="noreferrer" aria-label="Share to X (opens composer)" className="inline-flex h-7 items-center gap-1 rounded-sm border border-ink px-2 text-[12px] font-semibold hover:bg-ink hover:text-paper"><I.x width={12} height={12} /> Post</a>
    </span>
  );
}

function SettledRow({ b, m: listed }: { b: Position; m?: Market }) {
  const fetched = useMarket(listed ? undefined : b.marketId);
  const m = listed ?? fetched.data;
  const question = m?.question ?? b.marketId;
  const mult = b.stake ? b.payout / b.stake : 0;
  const net = b.payout - b.stake;
  return (
    <tr className={cx("border-t border-rule transition-colors duration-150 hover:bg-paper-2/60", b.status === "WON" && "bg-yes-soft/40")}>
      <td className="py-3 pl-4 pr-3">
        <div className="flex items-start gap-2.5">
          <SideTag side={b.side} className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="line-clamp-2 text-[14px] font-medium leading-snug">{question}</p>
            <p className="num mt-0.5 text-[11px] text-mute">{b.settledAt ? dateTime(b.settledAt) : timeAgo(b.createdAt)}{b.private && " · anon"}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-3"><StatusChip s={b.status} /></td>
      <td className="num px-3 py-3 text-right">{usd(b.stake)}</td>
      <td className={cx("num px-3 py-3 text-right", b.status === "WON" && "font-semibold text-yes")}>{usd(b.payout)}</td>
      <td className={cx("num px-3 py-3 text-right", net > 0 ? "text-yes" : net < 0 ? "text-no" : "text-mute")}>{usd(net, { sign: true })}</td>
      <td className="num px-3 py-3 text-right text-ink-2">{b.status === "WON" ? multiple(mult) : "—"}</td>
      <td className="py-3 pl-3 pr-4 text-right"><ShareLinks b={b} question={question} /></td>
    </tr>
  );
}

function SettledCard({ b, m }: { b: Position; m?: Market }) {
  const question = m?.question ?? b.marketId;
  const net = b.payout - b.stake;
  return (
    <div className={cx("border-b border-rule px-3 py-3", b.status === "WON" ? "bg-yes-soft/40" : "bg-card")}>
      <div className="flex items-start gap-2.5">
        <SideTag side={b.side} className="mt-0.5 shrink-0" />
        <p className="min-w-0 flex-1 text-[14px] font-medium leading-snug">{question}</p>
        <StatusChip s={b.status} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[12px]">
        <span className="num text-ink-2">{usd(b.stake)} → <span className={b.status === "WON" ? "font-semibold text-yes" : ""}>{usd(b.payout)}</span> <span className={net > 0 ? "text-yes" : net < 0 ? "text-no" : "text-mute"}>({usd(net, { sign: true })})</span></span>
        <ShareLinks b={b} question={question} />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function BetsInner() {
  const params = useSearchParams();
  const [tab, setTab] = useState<"open" | "settled">(params.get("tab") === "settled" ? "settled" : "open");
  const me = useMe();
  const open = useMyBets("OPEN");
  const settled = useMyBets("SETTLED");
  const map = useMarketMap();
  const list = tab === "open" ? open : settled;
  const atRisk = open.data?.reduce((s, b) => s + b.stake, 0) ?? 0;
  const toWin = open.data?.reduce((s, b) => s + b.shares * MICRO, 0) ?? 0;
  const realized = settled.data?.reduce((s, b) => s + b.payout - b.stake, 0) ?? 0;
  const won = settled.data?.filter((b) => b.status === "WON").length ?? 0;
  const decided = settled.data?.filter((b) => b.status === "WON" || b.status === "LOST").length ?? 0;

  return (
    <>
      <PageHeader kicker="Portfolio" title="My Bets" sub="Your ledger of calls. Cash-out values refresh every few seconds." />
      <StatStrip className="mb-6 grid-cols-2 md:grid-cols-4">
        <Stat label="In play" value={usd(atRisk)} sub={`${open.data?.length ?? 0} open`} />
        <Stat label="To win" value={usd(toWin)} />
        <Stat label="Realized P&L" value={<span className={realized > 0 ? "text-yes" : realized < 0 ? "text-no" : ""}>{usd(realized, { sign: true })}</span>} />
        <Stat label="Hit rate" value={decided ? `${Math.round((won / decided) * 100)}%` : "—"} sub={`${won} of ${decided} decided`} />
      </StatStrip>

      <Tabs
        className="mb-0 border-b border-rule"
        value={tab}
        onChange={setTab}
        options={[
          { value: "open", label: <>Open <span className="num font-normal text-mute">{open.data?.length ?? ""}</span></> },
          { value: "settled", label: <>Settled <span className="num font-normal text-mute">{settled.data?.length ?? ""}</span></> },
        ]}
      />

      {list.isLoading ? (
        <div className="space-y-px pt-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : !list.data?.length ? (
        <Empty
          kicker={tab === "open" ? "Nothing in play" : "No results filed"}
          title={tab === "open" ? "No open bets." : "Nothing settled yet."}
          body={tab === "open" ? "Pick a price on the board and make your first call." : "Settled bets, wins and cash-outs are filed here."}
          action={<Link href="/app" className="inline-flex h-10 items-center rounded-sm bg-ink px-4 text-sm font-semibold text-paper shadow-hard-sm">Go to the board</Link>}
        />
      ) : tab === "open" ? (
        <>
          <div className="hidden overflow-x-auto border-b border-rule-strong bg-card md:block">
            <table className="w-full min-w-[720px] border-collapse text-[13px]">
              <thead><tr className="bg-paper"><Th className="pl-4">Market</Th><Th align="right">Stake</Th><Th align="right">Entry</Th><Th align="right">Mark</Th><Th align="right">Pays</Th><Th align="right">Cash-out</Th><Th align="right" className="pr-4">Action</Th></tr></thead>
              <tbody>{list.data.map((b) => <OpenRow key={b.id} b={b} m={map.get(b.marketId)} />)}</tbody>
            </table>
          </div>
          <div className="-mx-4 md:hidden">{list.data.map((b) => <OpenCard key={b.id} b={b} m={map.get(b.marketId)} />)}</div>
          <p className="mt-2 text-[11px] text-mute">Cash-out locks {LIMITS.CASHOUT_CUTOFF_MS / 60_000} minutes before a market closes. Value shown is net of the cash-out fee.</p>
        </>
      ) : (
        <>
          <div className="hidden overflow-x-auto border-b border-rule-strong bg-card md:block">
            <table className="w-full min-w-[720px] border-collapse text-[13px]">
              <thead><tr className="bg-paper"><Th className="pl-4">Market</Th><Th>Result</Th><Th align="right">Stake</Th><Th align="right">Returned</Th><Th align="right">P&amp;L</Th><Th align="right">Multiple</Th><Th align="right" className="pr-4">Share</Th></tr></thead>
              <tbody>{list.data.map((b) => <SettledRow key={b.id} b={b} m={map.get(b.marketId)} />)}</tbody>
            </table>
          </div>
          <div className="-mx-4 md:hidden">{list.data.map((b) => <SettledCard key={b.id} b={b} m={map.get(b.marketId)} />)}</div>
          {me.data && <p className="mt-2 text-[11px] text-mute">Sharing opens a card and an X composer. Nothing is posted for you.</p>}
        </>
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
