"use client";
import { useState } from "react";
import { LIMITS } from "@called/core";
import { useAdmin, useAdminActions, useMarkets, useMe } from "@/lib/client/hooks";
import { usd, usdCompact, shortAddr, timeAgo, explorerTx, isRealTxHash, shortHash, pct, cents, compact } from "@/lib/format";
import { AuthGate } from "@/components/app/auth";
import { Button, Card, Chip, Empty, Modal, PageHeader, Skeleton, Stat, Toggle, cx } from "@/components/app/ui";
import { I } from "@/components/app/icons";

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-3 font-display text-2xl font-bold tracking-tight">{children}</h2>;
}

function AdminInner() {
  const admin = useAdmin();
  const markets = useMarkets();
  const act = useAdminActions();
  const [killConfirm, setKillConfirm] = useState<boolean | null>(null);
  const d = admin.data;
  if (admin.isLoading) return <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-64" /></div>;
  if (admin.isError || !d) return <Empty title="Couldn't load admin data" body={(admin.error as Error | null)?.message} />;

  const ratio = d.treasury.ratio;
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total fees" value={usd(d.fees.total)} accent />
        <Stat label="User liabilities" value={usd(d.treasury.userLiabilities)} />
        <Stat label="Company wallet" value={d.treasury.companyWalletUsdc == null ? "—" : usd(d.treasury.companyWalletUsdc)} sub={`Hedge venue ${d.treasury.hedgeVenueUsdc == null ? "—" : usd(d.treasury.hedgeVenueUsdc)}`} />
        <Stat label="Reserve ratio" value={ratio == null ? "—" : `${ratio.toFixed(2)}×`} sub={ratio != null && ratio < 1 ? "UNDER-RESERVED" : "Assets / liabilities"} />
      </div>

      <Card className={cx("flex flex-wrap items-center justify-between gap-4 p-5", d.killSwitch && "border-white")}>
        <div>
          <p className="font-display text-xl font-bold tracking-tight">Withdrawal kill switch</p>
          <p className="text-sm text-mute">{d.killSwitch ? "ON — all withdrawals are halted." : "Off — withdrawals process normally."}</p>
        </div>
        <Toggle checked={d.killSwitch} onChange={(b) => setKillConfirm(b)} label="Withdrawal kill switch" />
      </Card>

      <section>
        <H>Exposure</H>
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-line text-left text-[11px] uppercase tracking-widest text-mute">
              <tr><th className="px-4 py-2 font-medium">Market</th><th className="font-medium">YES sh</th><th className="font-medium">NO sh</th><th className="font-medium">Net</th><th className="font-medium">Hedged</th><th className="font-medium">Worst case</th><th className="font-medium">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {!d.exposure.length && <tr><td colSpan={7} className="px-4 py-6 text-center text-mute">No exposure yet.</td></tr>}
              {d.exposure.map((e) => {
                const near = e.worstCase > LIMITS.MAX_EXPOSURE_PER_MARKET * 0.8;
                return (
                  <tr key={e.marketId}>
                    <td className="max-w-[280px] truncate px-4 py-2.5">{e.question}</td>
                    <td className="num">{compact(e.yesShares)}</td>
                    <td className="num">{compact(e.noShares)}</td>
                    <td className="num">{compact(e.netShares)}</td>
                    <td className="num">{compact(e.hedgedShares)}</td>
                    <td className={cx("num", near && "font-semibold text-lime")}>{usd(e.worstCase)}</td>
                    <td><Chip tone={/OK|HEDGED/i.test(e.status) ? "mute" : "outline"}>{e.status}</Chip></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="px-4 py-2 text-xs text-mute">Cap per market: {usd(LIMITS.MAX_EXPOSURE_PER_MARKET, { decimals: 0 })} · hedge batch every {LIMITS.HEDGE_BATCH_MS / 1000}s · max slippage {LIMITS.HEDGE_MAX_SLIPPAGE_BPS / 100}%</p>
        </Card>
      </section>

      <section>
        <H>Hedge status</H>
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line text-left text-[11px] uppercase tracking-widest text-mute">
              <tr><th className="px-4 py-2 font-medium">Market</th><th className="font-medium">Side</th><th className="font-medium">Size</th><th className="font-medium">Filled</th><th className="font-medium">Avg px</th><th className="font-medium">Status</th><th className="font-medium">When</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {!d.hedges.length && <tr><td colSpan={7} className="px-4 py-6 text-center text-mute">No hedges yet.</td></tr>}
              {d.hedges.slice(0, 50).map((h) => (
                <tr key={h.id}>
                  <td className="max-w-[240px] truncate px-4 py-2.5 text-mute">{h.marketId}</td>
                  <td><Chip tone={h.side === "YES" ? "lime" : "outline"}>{h.side}</Chip></td>
                  <td className="num">{compact(h.size)}</td>
                  <td className="num">{compact(h.filledSize)}</td>
                  <td className="num">{h.avgPrice ? cents(h.avgPrice) : "—"}</td>
                  <td><Chip>{h.status}</Chip></td>
                  <td className="text-xs text-mute">{timeAgo(h.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section>
        <H>Withdrawal queue</H>
        <Card>
          {!d.withdrawals.length ? <p className="p-6 text-center text-sm text-mute">Queue is empty.</p> : (
            <ul className="divide-y divide-line">
              {d.withdrawals.map((w) => {
                const pending = /PENDING|REVIEW|QUEUED|REQUESTED|NEEDS_APPROVAL/i.test(w.status);
                return (
                  <li key={w.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <span className="num font-semibold">{usd(w.amount)}</span>
                    <span className="text-mute">{shortAddr(w.userAddress)} → {shortAddr(w.toAddress)}</span>
                    <Chip tone={pending ? "outline" : "mute"}>{w.status}</Chip>
                    {w.amount > LIMITS.WITHDRAW_ADMIN_APPROVAL_ABOVE && <Chip>Above threshold</Chip>}
                    <span className="text-xs text-mute">{timeAgo(w.createdAt)}</span>
                    {w.txHash && isRealTxHash(w.txHash) && <a href={explorerTx(w.txHash)} target="_blank" rel="noreferrer" className="text-xs text-lime hover:underline">{shortHash(w.txHash)}</a>}
                    {pending && (
                      <span className="ml-auto flex gap-2">
                        <Button size="sm" loading={act.withdrawal.isPending && act.withdrawal.variables?.id === w.id && act.withdrawal.variables.action === "approve"} onClick={() => act.withdrawal.mutate({ id: w.id, action: "approve" })}>Approve</Button>
                        <Button size="sm" variant="outline" loading={act.withdrawal.isPending && act.withdrawal.variables?.id === w.id && act.withdrawal.variables.action === "reject"} onClick={() => act.withdrawal.mutate({ id: w.id, action: "reject" })}>Reject</Button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </section>

      <section>
        <H>Markets — pause &amp; curate</H>
        <Card>
          <ul className="max-h-[520px] divide-y divide-line overflow-y-auto">
            {(markets.data ?? []).map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 flex-1 truncate">{m.question}</span>
                <span className="num text-xs text-mute">{pct(m.yesPrice)} · {usdCompact(m.volume)}</span>
                <Chip tone={m.status === "OPEN" ? "outline" : "mute"}>{m.status}</Chip>
                <Button size="sm" variant="ghost" onClick={() => act.setMarket.mutate({ id: m.id, curated: true })} title="Feature this market">Curate</Button>
                {m.status === "OPEN" ? (
                  <Button size="sm" variant="outline" onClick={() => act.setMarket.mutate({ id: m.id, status: "PAUSED" })}>Pause</Button>
                ) : m.status === "PAUSED" ? (
                  <Button size="sm" onClick={() => act.setMarket.mutate({ id: m.id, status: "OPEN" })}>Resume</Button>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section>
        <H>Fee &amp; treasury report</H>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5 text-sm">
            {[["Burn (50%)", d.fees.burn], ["Jackpot & holders (30%)", d.fees.jackpot], ["Operations (20%)", d.fees.ops]].map(([k, v]) => (
              <div key={k as string} className="flex justify-between border-b border-line py-2 last:border-0"><span className="text-mute">{k}</span><span className="num">{usd(v as number)}</span></div>
            ))}
          </Card>
          <Card className="p-5 text-sm">
            {Object.entries(d.fees.byKind).length ? Object.entries(d.fees.byKind).map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-line py-2 last:border-0"><span className="text-mute">{k}</span><span className="num">{usd(v)}</span></div>
            )) : <p className="text-mute">No fees collected yet.</p>}
          </Card>
        </div>
      </section>

      <Modal open={killConfirm !== null} onClose={() => setKillConfirm(null)} title={killConfirm ? "Halt all withdrawals?" : "Resume withdrawals?"}>
        <p className="text-sm text-mute">{killConfirm ? "No withdrawal will be signed or sent until you turn this off. Requests still queue." : "Queued withdrawals will start processing again."}</p>
        <div className="mt-6 flex gap-2">
          <Button className="flex-1" loading={act.killSwitch.isPending} onClick={() => act.killSwitch.mutate(!!killConfirm, { onSettled: () => setKillConfirm(null) })}>Confirm</Button>
          <Button className="flex-1" variant="outline" onClick={() => setKillConfirm(null)}>Cancel</Button>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminPage() {
  const me = useMe();
  return (
    <AuthGate title="Admins only">
      <PageHeader title="Admin" sub="Exposure, hedges, withdrawals, markets and treasury." />
      {me.data?.role === "ADMIN" ? <AdminInner /> : <Empty icon={<I.shield width={28} height={28} />} title="Not authorized" body="This area is restricted to admin accounts." />}
    </AuthGate>
  );
}
