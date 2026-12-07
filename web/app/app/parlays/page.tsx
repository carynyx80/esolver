"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FEES, LIMITS, type Parlay } from "@called/core";
import { useMarketMap, useMarkets, useMe, useMyParlays, useParlayQuote, usePlaceParlay } from "@/lib/client/hooks";
import { useSettings, useSlip, toast } from "@/lib/client/store";
import { usd, cents, multiple, toMicro, timeAgo, pct } from "@/lib/format";
import { useRequireAuth } from "@/components/app/auth";
import { AmountPicker } from "@/components/app/bet-panel";
import { Button, Card, Chip, Empty, PageHeader, Skeleton, Toggle, cx } from "@/components/app/ui";
import { I } from "@/components/app/icons";

function Slip() {
  const { legs, remove, clear } = useSlip();
  const map = useMarketMap();
  const defaults = useSettings();
  const [amount, setAmount] = useState(defaults.defaultStake);
  const [anon, setAnon] = useState(defaults.defaultPrivate);
  const stake = toMicro(amount);
  const apiLegs = useMemo(() => legs.map((l) => ({ marketId: l.marketId, side: l.side })), [legs]);
  const quote = useParlayQuote(apiLegs, stake);
  const place = usePlaceParlay();
  const me = useMe();
  const requireAuth = useRequireAuth();

  const livePrice = (id: string, side: "YES" | "NO", fallback: number) => {
    const m = map.get(id);
    return m ? (side === "YES" ? m.yesPrice : 1 - m.yesPrice) : fallback;
  };
  const tooFew = legs.length < LIMITS.PARLAY_MIN_LEGS;
  const insufficient = !!me.data && stake > me.data.balances.available;
  const reason = tooFew ? `Add ${LIMITS.PARLAY_MIN_LEGS - legs.length} more leg${legs.length === 1 ? "" : "s"}` : stake < LIMITS.MIN_STAKE ? `Min ${usd(LIMITS.MIN_STAKE)}` : insufficient ? "Insufficient balance" : quote.isError ? (quote.error as Error).message : null;

  return (
    <Card className="p-5 xl:sticky xl:top-24">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold tracking-tight">Slip</h2>
        <span className="num text-sm text-mute">{legs.length}/{LIMITS.PARLAY_MAX_LEGS} legs</span>
      </div>
      <div className="mt-4 space-y-2">
        <AnimatePresence initial={false}>
          {legs.map((l) => (
            <motion.div key={l.marketId} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="flex items-start gap-3 rounded-xl border border-line bg-surface p-3">
              <Chip tone={l.side === "YES" ? "lime" : "outline"}>{l.side}</Chip>
              <p className="min-w-0 flex-1 text-sm leading-snug">{l.question}</p>
              <span className="num text-sm">{cents(livePrice(l.marketId, l.side, l.price))}</span>
              <button onClick={() => remove(l.marketId)} aria-label="Remove leg" className="text-mute hover:text-white"><I.close width={16} height={16} /></button>
            </motion.div>
          ))}
        </AnimatePresence>
        {!legs.length && <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-mute">Add 2–5 legs from the list or any market&apos;s ticket.</p>}
      </div>

      <div className="mt-4"><AmountPicker amount={amount} setAmount={setAmount} /></div>

      <div className="mt-4 rounded-2xl border border-line bg-surface p-4 text-sm">
        <Line label="Combined odds" value={quote.data ? multiple(quote.data.multiple) : "—"} lime />
        <Line label={`Fee (${FEES.PARLAY_FEE_BPS / 100}%)`} value={quote.data ? usd(quote.data.fee) : "—"} />
        <Line label="Potential payout" value={quote.data ? usd(quote.data.potentialPayout) : "—"} strong />
        <Line label="Max payout cap" value={usd(LIMITS.PARLAY_MAX_PAYOUT, { decimals: 0 })} />
        {quote.data?.capped && <p className="mt-2 text-xs text-lime">Payout capped at the max. Lower your stake for the same return.</p>}
        <p className="mt-2 text-xs text-mute">All legs must win. Any voided leg voids the parlay and refunds the stake.</p>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm text-white/80"><I.eyeOff width={16} height={16} /> Anonymous</span>
        <Toggle checked={anon} onChange={setAnon} label="Anonymous parlay" />
      </div>

      <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
        <Button
          size="lg"
          disabled={!!me.data && !!reason}
          loading={place.isPending}
          onClick={() =>
            requireAuth(() => {
              if (reason) return;
              place.mutate(
                { legs: apiLegs, stake, private: anon },
                { onSuccess: (p) => { toast.success("Parlay placed", `${legs.length} legs · pays ${usd(p.potentialPayout)}`); clear(); } },
              );
            })
          }
        >
          {me.data ? reason ?? `Place parlay · ${usd(stake)}` : "Sign in to place"}
        </Button>
        <Button size="lg" variant="ghost" onClick={clear} disabled={!legs.length}>Clear</Button>
      </div>
    </Card>
  );
}

function Line({ label, value, strong, lime }: { label: string; value: string; strong?: boolean; lime?: boolean }) {
  return (
    <div className="flex justify-between py-1"><span className="text-mute">{label}</span><span className={cx("num", strong && "font-semibold", lime && "font-semibold text-lime")}>{value}</span></div>
  );
}

function Picker() {
  const markets = useMarkets();
  const { legs, add, remove } = useSlip();
  const [q, setQ] = useState("");
  const list = (markets.data ?? []).filter((m) => m.status === "OPEN" && (!q || m.question.toLowerCase().includes(q.toLowerCase()))).slice(0, 30);
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold tracking-tight">Add legs</h2>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" aria-label="Filter markets" className="h-9 w-40 rounded-full border border-line bg-surface px-3 text-sm placeholder:text-mute focus:outline-none" />
      </div>
      {markets.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((m) => {
            const inSlip = legs.find((l) => l.marketId === m.id);
            const pick = (side: "YES" | "NO") => {
              if (inSlip?.side === side) { remove(m.id); return; }
              const r = add({ marketId: m.id, side, question: m.question, price: side === "YES" ? m.yesPrice : 1 - m.yesPrice });
              if (r === "full") toast.error("Slip is full", `Max ${LIMITS.PARLAY_MAX_LEGS} legs`);
            };
            return (
              <li key={m.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.question}</p>
                  <p className="text-xs text-mute">{m.category} · <span className="num">{pct(m.yesPrice)}</span> YES</p>
                </div>
                <button onClick={() => pick("YES")} aria-pressed={inSlip?.side === "YES"} className={cx("num h-9 rounded-lg px-3 text-xs font-bold", inSlip?.side === "YES" ? "bg-lime text-black" : "border border-lime/50 text-lime")}>YES {cents(m.yesPrice)}</button>
                <button onClick={() => pick("NO")} aria-pressed={inSlip?.side === "NO"} className={cx("num h-9 rounded-lg px-3 text-xs font-bold", inSlip?.side === "NO" ? "bg-white text-black" : "border border-white/60")}>NO {cents(1 - m.yesPrice)}</button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function LegResult({ r }: { r?: "WON" | "LOST" | "VOID" | null }) {
  if (r === "WON") return <Chip tone="lime">Won</Chip>;
  if (r === "LOST") return <Chip>Lost</Chip>;
  if (r === "VOID") return <Chip>Void</Chip>;
  return <Chip tone="outline">Pending</Chip>;
}

function MyParlays() {
  const me = useMe();
  const parlays = useMyParlays(!!me.data);
  const map = useMarketMap();
  if (!me.data) return null;
  return (
    <section className="mt-10">
      <h2 className="mb-4 font-display text-3xl font-extrabold tracking-tight">Your parlays</h2>
      {parlays.isLoading ? <Skeleton className="h-40" /> : !parlays.data?.length ? (
        <Empty title="No parlays yet" body="Combine 2–5 calls for a bigger multiple." />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {parlays.data.map((p: Parlay) => (
            <Card key={p.id} className={cx("p-4", p.status === "WON" && "border-lime/40")}>
              <div className="flex items-center gap-2">
                <Chip tone={p.status === "WON" ? "lime" : p.status === "OPEN" ? "outline" : "mute"}>{p.status}</Chip>
                <span className="text-xs text-mute">{p.legs.length} legs · {timeAgo(p.createdAt)}</span>
                {p.private && <Chip>Anonymous</Chip>}
              </div>
              <ul className="mt-3 space-y-1.5">
                {p.legs.map((l) => (
                  <li key={l.marketId} className="flex items-center gap-2 text-sm">
                    <Chip tone={l.side === "YES" ? "lime" : "outline"}>{l.side}</Chip>
                    <span className="min-w-0 flex-1 truncate">{map.get(l.marketId)?.question ?? l.marketId}</span>
                    <span className="num text-xs text-mute">{cents(l.price)}</span>
                    <LegResult r={l.result} />
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-6 text-sm">
                <span className="text-mute">Stake <span className="num text-white">{usd(p.stake)}</span></span>
                <span className="text-mute">{p.status === "OPEN" ? "To win" : "Paid"} <span className={cx("num", p.status !== "LOST" && "text-lime")}>{usd(p.status === "OPEN" ? p.potentialPayout : p.payout)}</span></span>
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

export default function ParlaysPage() {
  return (
    <>
      <PageHeader title="Parlays" sub={`2–5 legs. Odds multiply. ${FEES.PARLAY_FEE_BPS / 100}% fee. Max payout ${usd(LIMITS.PARLAY_MAX_PAYOUT, { decimals: 0 })}.`} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="order-2 min-w-0 xl:order-1"><Picker /></div>
        <div className="order-1 xl:order-2"><Slip /></div>
      </div>
      <MyParlays />
    </>
  );
}
