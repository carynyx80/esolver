"use client";
import { useState, type ReactNode } from "react";
import { LIMITS } from "@called/core";
import { useAdmin, useAdminActions, useMarkets, useMe } from "@/lib/client/hooks";
import { usd, usdCompact, shortAddr, timeAgo, explorerTx, isRealTxHash, shortHash, pct, cents, compact } from "@/lib/format";
import { AuthGate } from "@/components/app/auth";
import { Button, Chip, Empty, Modal, PageHeader, SectionHead, SideTag, Skeleton, Stat, StatStrip, Toggle, Th, cx } from "@/components/app/ui";

function Block({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <SectionHead title={title} right={right} />
      {children}
    </section>
  );
}
const td = "px-3 py-2";

function AdminInner() {
  const admin = useAdmin();
  const markets = useMarkets();
  const act = useAdminActions();
  const [killConfirm, setKillConfirm] = useState<boolean | null>(null);
  const [mq, setMq] = useState("");
  const d = admin.data;
  if (admin.isLoading) return <div className="space-y-3"><Skeleton className="h-20" /><Skeleton className="h-64" /></div>;
  if (admin.isError || !d) return <Empty kicker="Desk offline" title="Couldn't load admin data." body={(admin.error as Error | null)?.message} />;

  const ratio = d.treasury.ratio;
  const pendingCount = d.withdrawals.filter((w) => /PENDING|REVIEW|QUEUED|REQUESTED|NEEDS_APPROVAL/i.test(w.status)).length;
  const mlist = (markets.data ?? []).filter((m) => !mq || m.question.toLowerCase().includes(mq.toLowerCase()));

  return (
    <div className="space-y-8">
      <StatStrip className="grid-cols-2 md:grid-cols-4">
        <Stat label="Total fees" value={usd(d.fees.total)} accent />
        <Stat label="User liabilities" value={usd(d.treasury.userLiabilities)} />
        <Stat label="Company wallet" value={d.treasury.companyWalletUsdc == null ? "—" : usd(d.treasury.companyWalletUsdc)} sub={<>Hedge venue <span className="num">{d.treasury.hedgeVenueUsdc == null ? "—" : usd(d.treasury.hedgeVenueUsdc)}</span></>} />
        <Stat label="Reserve ratio" value={<span className={cx(ratio != null && ratio < 1 && "text-signal")}>{ratio == null ? "—" : `${ratio.toFixed(2)}×`}</span>} sub={ratio != null && ratio < 1 ? "UNDER-RESERVED" : "Assets / liabilities"} />
      </StatStrip>

      <section className={cx("flex flex-wrap items-center justify-between gap-4 border px-4 py-3", d.killSwitch ? "border-signal bg-signal-soft" : "border-rule-strong bg-card")}>
        <div>
          <p className="caps flex items-center gap-2 text-ink">{d.killSwitch && <span className="h-2 w-2 animate-pulseDot bg-signal" />}Withdrawal kill switch</p>
          <p className={cx("mt-0.5 text-[13px]", d.killSwitch ? "font-semibold text-signal-ink" : "text-ink-2")}>{d.killSwitch ? "ON. All withdrawals are halted." : "Off. Withdrawals process normally."}</p>
        </div>
        <Toggle checked={d.killSwitch} onChange={(b) => setKillConfirm(b)} label="Withdrawal kill switch" />
      </section>

      <Block title="Exposure" right={<span className="num mb-0.5 text-[11px] text-mute">cap {usdCompact(LIMITS.MAX_EXPOSURE_PER_MARKET)} / market</span>}>
        <div className="overflow-x-auto bg-card">
          <table className="w-full min-w-[760px] text-[13px]">
            <thead><tr><Th className="pl-3">Market</Th><Th align="right">YES sh</Th><Th align="right">NO sh</Th><Th align="right">Net</Th><Th align="right">Hedged</Th><Th align="right">Worst case</Th><Th className="pr-3">Status</Th></tr></thead>
            <tbody>
              {!d.exposure.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-mute">No exposure on the book.</td></tr>}
              {d.exposure.map((e) => {
                const near = e.worstCase > LIMITS.MAX_EXPOSURE_PER_MARKET * 0.8;
                return (
                  <tr key={e.marketId} className={cx("border-t border-rule", near && "bg-signal-soft/50")}>
                    <td className={cx(td, "max-w-[300px] truncate pl-3")}>{e.question}</td>
                    <td className={cx(td, "num text-right")}>{compact(e.yesShares)}</td>
                    <td className={cx(td, "num text-right")}>{compact(e.noShares)}</td>
                    <td className={cx(td, "num text-right font-semibold")}>{compact(e.netShares)}</td>
                    <td className={cx(td, "num text-right text-ink-2")}>{compact(e.hedgedShares)}</td>
                    <td className={cx(td, "num text-right", near && "font-semibold text-signal-ink")}>{usd(e.worstCase)}</td>
                    <td className={cx(td, "pr-3")}><Chip tone={/OK|HEDGED|OPEN/i.test(e.status) ? "mute" : "signal"}>{e.status}</Chip></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="num mt-1 text-[11px] text-mute">Hedge batch every {LIMITS.HEDGE_BATCH_MS / 1000}s · max slippage {LIMITS.HEDGE_MAX_SLIPPAGE_BPS / 100}%</p>
      </Block>

      <Block title="Hedges" right={<span className="num mb-0.5 text-[11px] text-mute">{d.hedges.length} total</span>}>
        <div className="overflow-x-auto bg-card">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead><tr><Th className="pl-3">Market</Th><Th>Side</Th><Th align="right">Size</Th><Th align="right">Filled</Th><Th align="right">Avg px</Th><Th>Status</Th><Th align="right" className="pr-3">When</Th></tr></thead>
            <tbody>
              {!d.hedges.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-mute">No hedges sent yet.</td></tr>}
              {d.hedges.slice(0, 50).map((h) => (
                <tr key={h.id} className="border-t border-rule">
                  <td className={cx(td, "num max-w-[240px] truncate pl-3 text-[12px] text-ink-2")}>{h.marketId}</td>
                  <td className={td}><SideTag side={h.side} /></td>
                  <td className={cx(td, "num text-right")}>{compact(h.size)}</td>
                  <td className={cx(td, "num text-right")}>{compact(h.filledSize)}</td>
                  <td className={cx(td, "num text-right")}>{h.avgPrice ? cents(h.avgPrice) : "—"}</td>
                  <td className={td}><Chip>{h.status}</Chip></td>
                  <td className={cx(td, "num pr-3 text-right text-[11px] text-mute")}>{timeAgo(h.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>

      <Block title="Withdrawal queue" right={<span className="num mb-0.5 text-[11px] text-mute">{pendingCount} pending</span>}>
        <div className="overflow-x-auto bg-card">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead><tr><Th className="pl-3">Amount</Th><Th>User → To</Th><Th>Status</Th><Th>Tx</Th><Th align="right">When</Th><Th align="right" className="pr-3">Action</Th></tr></thead>
            <tbody>
              {!d.withdrawals.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-mute">Queue is empty.</td></tr>}
              {d.withdrawals.map((w) => {
                const pending = /PENDING|REVIEW|QUEUED|REQUESTED|NEEDS_APPROVAL/i.test(w.status);
                const busy = (a: "approve" | "reject") => act.withdrawal.isPending && act.withdrawal.variables?.id === w.id && act.withdrawal.variables.action === a;
                return (
                  <tr key={w.id} className="border-t border-rule">
                    <td className={cx(td, "pl-3")}>
                      <span className="num font-semibold">{usd(w.amount)}</span>
                      {w.amount > LIMITS.WITHDRAW_ADMIN_APPROVAL_ABOVE && <span className="caps ml-2 text-[9px] text-signal-ink">Above threshold</span>}
                    </td>
                    <td className={cx(td, "num text-[12px] text-ink-2")}>{shortAddr(w.userAddress)} → {shortAddr(w.toAddress)}</td>
                    <td className={td}><Chip tone={pending ? "signal" : /SENT|CONFIRMED/i.test(w.status) ? "yes" : "mute"}>{w.status.replace(/_/g, " ")}</Chip></td>
                    <td className={td}>{w.txHash && isRealTxHash(w.txHash) ? <a href={explorerTx(w.txHash)} target="_blank" rel="noreferrer" className="num text-[12px] underline underline-offset-2">{shortHash(w.txHash)}</a> : <span className="text-mute">—</span>}</td>
                    <td className={cx(td, "num text-right text-[11px] text-mute")}>{timeAgo(w.createdAt)}</td>
                    <td className={cx(td, "pr-3 text-right")}>
                      {pending && (
                        <span className="inline-flex gap-1">
                          <Button size="xs" loading={busy("approve")} onClick={() => act.withdrawal.mutate({ id: w.id, action: "approve" })}>Approve</Button>
                          <Button size="xs" variant="outline" loading={busy("reject")} onClick={() => act.withdrawal.mutate({ id: w.id, action: "reject" })}>Reject</Button>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Block>

      <Block
        title="Markets · pause & curate"
        right={<input value={mq} onChange={(e) => setMq(e.target.value)} placeholder="Filter" aria-label="Filter markets" className="mb-1 h-7 w-40 rounded-sm border border-rule bg-card px-2 text-[12px] placeholder:text-mute focus:border-ink focus:outline-none" />}
      >
        <div className="max-h-[520px] overflow-auto bg-card">
          <table className="w-full min-w-[680px] text-[13px]">
            <thead className="sticky top-0 bg-card"><tr><Th className="pl-3">Market</Th><Th align="right">YES</Th><Th align="right">Volume</Th><Th>Status</Th><Th align="right" className="pr-3">Action</Th></tr></thead>
            <tbody>
              {mlist.map((m) => (
                <tr key={m.id} className="border-t border-rule">
                  <td className={cx(td, "max-w-[340px] truncate pl-3")}>{m.curated && <span className="caps mr-2 text-[9px] text-signal-ink">Curated</span>}{m.question}</td>
                  <td className={cx(td, "num text-right")}>{pct(m.yesPrice)}</td>
                  <td className={cx(td, "num text-right text-ink-2")}>{usdCompact(m.volume)}</td>
                  <td className={td}><Chip tone={m.status === "OPEN" ? "yes" : "mute"}>{m.status}</Chip></td>
                  <td className={cx(td, "pr-3 text-right")}>
                    <span className="inline-flex gap-1">
                      <Button size="xs" variant="ghost" onClick={() => act.setMarket.mutate({ id: m.id, curated: true })} title="Feature this market">Curate</Button>
                      {m.status === "OPEN" ? (
                        <Button size="xs" variant="outline" onClick={() => act.setMarket.mutate({ id: m.id, status: "PAUSED" })}>Pause</Button>
                      ) : m.status === "PAUSED" ? (
                        <Button size="xs" onClick={() => act.setMarket.mutate({ id: m.id, status: "OPEN" })}>Resume</Button>
                      ) : null}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Block>

      <Block title="Fee & treasury report">
        <div className="grid gap-px bg-rule md:grid-cols-2">
          <table className="w-full bg-card text-[13px]">
            <tbody>
              {([["Burn (50%)", d.fees.burn], ["Jackpot & holders (30%)", d.fees.jackpot], ["Operations (20%)", d.fees.ops]] as const).map(([k, v]) => (
                <tr key={k} className="border-b border-rule"><td className="px-3 py-2 text-ink-2">{k}</td><td className="num px-3 py-2 text-right">{usd(v)}</td></tr>
              ))}
              <tr><td className="caps px-3 py-2 text-ink">Total</td><td className="num px-3 py-2 text-right font-semibold">{usd(d.fees.total)}</td></tr>
            </tbody>
          </table>
          <table className="w-full bg-card text-[13px]">
            <tbody>
              {Object.entries(d.fees.byKind).length ? Object.entries(d.fees.byKind).map(([k, v]) => (
                <tr key={k} className="border-b border-rule"><td className="px-3 py-2 text-ink-2">{k}</td><td className="num px-3 py-2 text-right">{usd(v)}</td></tr>
              )) : <tr><td className="px-3 py-4 text-mute">No fees collected yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Block>

      <Modal open={killConfirm !== null} onClose={() => setKillConfirm(null)} title={killConfirm ? "Halt all withdrawals?" : "Resume withdrawals?"}>
        <p className="text-sm text-ink-2">{killConfirm ? "No withdrawal will be signed or sent until you turn this off. Requests still queue." : "Queued withdrawals will start processing again."}</p>
        <div className="mt-6 flex gap-2">
          <Button className="flex-1" variant={killConfirm ? "signal" : "ink"} loading={act.killSwitch.isPending} onClick={() => act.killSwitch.mutate(!!killConfirm, { onSettled: () => setKillConfirm(null) })}>Confirm</Button>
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
      <PageHeader kicker="Desk" title="Admin" sub="Exposure, hedges, withdrawals, markets and treasury." />
      {me.data?.role === "ADMIN" ? <AdminInner /> : <Empty kicker="Restricted" title="Not authorized." body="This desk is restricted to admin accounts." />}
    </AuthGate>
  );
}
