"use client";
import { useState } from "react";
import { STAKING_TIERS, FEE_SPLIT_BPS, FEES, TOKEN_SYMBOL, DEAD_ADDRESS } from "@called/core";
import { useBurns, useMe, useStake, useStats } from "@/lib/client/hooks";
import { IS_PAPER } from "@/lib/client";
import { usd, tokenAmount, explorerTx, explorerAddr, isRealTxHash, shortHash, timeAgo, shortAddr } from "@/lib/format";
import { useRequireAuth } from "@/components/app/auth";
import { Button, Chip, Empty, Input, PageHeader, SectionHead, Segmented, Skeleton, Stat, StatStrip, Th, cx } from "@/components/app/ui";
import { I } from "@/components/app/icons";

function Tiers() {
  const me = useMe();
  const staked = me.data?.stakedTokens ?? 0;
  return (
    <section>
      <SectionHead serif title="Staking tiers" right={<span className="num mb-1 text-[12px] text-mute">You: {tokenAmount(staked)} staked</span>} />
      <div className="overflow-x-auto bg-card">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead><tr><Th className="pl-3">Tier</Th><Th align="right">Min stake</Th><Th align="right">Fee discount</Th><Th align="right">Bet fee</Th><Th align="right">Jackpot boost</Th><Th align="center">Early access</Th><Th align="right" className="pr-3" /></tr></thead>
          <tbody>
            {STAKING_TIERS.map((t) => {
              const current = me.data?.tier === t.name;
              return (
                <tr key={t.name} className={cx("border-t border-rule", current && "bg-signal-soft/50")}>
                  <td className="relative py-3 pl-3">
                    {current && <span className="absolute inset-y-0 left-0 w-[3px] bg-signal" aria-hidden />}
                    <span className="font-serif text-[22px] leading-none tracking-display">{t.name}</span>
                  </td>
                  <td className="num py-3 text-right">{t.minStake ? tokenAmount(t.minStake) : "—"}</td>
                  <td className="num py-3 text-right">{t.feeDiscountBps / 100}%</td>
                  <td className="num py-3 text-right">{((FEES.BET_FEE_BPS * (1 - t.feeDiscountBps / 10_000)) / 100).toFixed(3).replace(/\.?0+$/, "")}%</td>
                  <td className="num py-3 text-right">+{t.jackpotBoostBps / 100}%</td>
                  <td className="py-3 text-center">{t.earlyAccess ? <I.check width={15} height={15} className="inline text-yes" /> : <span className="text-mute">—</span>}</td>
                  <td className="py-3 pr-3 text-right">
                    {current ? <Chip tone="signal">Your tier</Chip> : me.data && t.minStake > staked ? <span className="num text-[11px] text-mute">{tokenAmount(t.minStake - staked)} to go</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StakeBox() {
  const me = useMe();
  const stake = useStake();
  const requireAuth = useRequireAuth();
  const [mode, setMode] = useState<"stake" | "unstake">("stake");
  const [amt, setAmt] = useState("");
  const n = Math.floor(Number(amt) || 0);
  const staked = me.data?.stakedTokens ?? 0;
  const reason = n <= 0 ? "Enter an amount" : mode === "unstake" && n > staked ? "More than staked" : null;
  return (
    <section>
      <SectionHead serif title={`Stake ${TOKEN_SYMBOL}`} right={<Segmented className="mb-1" value={mode} onChange={setMode} options={[{ value: "stake", label: "Stake" }, { value: "unstake", label: "Unstake" }]} />} />
      <div className="bg-card p-4">
        <p className="text-[13px] text-ink-2">Staked <span className="num font-semibold text-ink">{tokenAmount(staked)}</span> · tier <span className="font-semibold text-ink">{me.data?.tier ?? "—"}</span></p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {STAKING_TIERS.slice(1).map((t) => (
            <button key={t.name} onClick={() => { setMode("stake"); setAmt(String(Math.max(0, t.minStake - staked))); }} className="h-7 rounded-sm border border-rule px-2.5 text-[12px] hover:border-ink">
              → {t.name}
            </button>
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <Input inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9]/g, ""))} placeholder={`${TOKEN_SYMBOL} amount`} className="num" aria-label="Token amount" />
          <Button
            disabled={!!me.data && !!reason}
            loading={stake.isPending}
            onClick={() => requireAuth(() => !reason && stake.mutate({ amount: n, unstake: mode === "unstake" }, { onSuccess: () => setAmt("") }))}
          >
            {mode === "stake" ? "Stake" : "Unstake"}
          </Button>
        </div>
        {IS_PAPER && <p className="mt-2 text-[11px] text-mute">Paper mode: staking is an off-chain record so you can try the tiers.</p>}
      </div>
    </section>
  );
}

function Flywheel() {
  const split = [
    { label: "Buyback & burn", bps: FEE_SPLIT_BPS.BURN, cls: "bg-signal" },
    { label: "Jackpot & holders", bps: FEE_SPLIT_BPS.JACKPOT_AND_HOLDERS, cls: "bg-ink" },
    { label: "Operations", bps: FEE_SPLIT_BPS.OPS, cls: "bg-paper-3" },
  ];
  return (
    <section>
      <SectionHead serif title="Flywheel" />
      <div className="bg-card p-4">
        <p className="text-[13px] text-ink-2">Every fee (<span className="num">{FEES.BET_FEE_BPS / 100}%</span> bets &amp; cash-outs, <span className="num">{FEES.PARLAY_FEE_BPS / 100}%</span> parlays) is split:</p>
        <div className="mt-4 flex h-3 border border-rule-strong">
          {split.map((s) => <div key={s.label} className={s.cls} style={{ width: `${s.bps / 100}%` }} />)}
        </div>
        <ul className="mt-3">
          {split.map((s) => (
            <li key={s.label} className="flex items-center gap-2 border-b border-rule py-1.5 text-[13px] last:border-0">
              <span className={cx("h-2.5 w-2.5 border border-rule-strong", s.cls)} />
              <span className="flex-1">{s.label}</span>
              <span className="num">{s.bps / 100}%</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] text-mute">The burn bucket is swapped to {TOKEN_SYMBOL} on an Elysium DEX and sent to <a className="num underline-offset-2 hover:underline" href={explorerAddr(DEAD_ADDRESS)} target="_blank" rel="noreferrer">{shortAddr(DEAD_ADDRESS)}</a>.</p>
      </div>
    </section>
  );
}

function BurnTracker() {
  const burns = useBurns();
  const stats = useStats();
  return (
    <section>
      <SectionHead serif title="Burn tracker" right={<span className="mb-1 text-right"><span className="caps block text-[10px] text-mute">Total burned</span><span className="num text-[18px] font-semibold text-signal">{stats.data ? tokenAmount(stats.data.totalBurnedTokens) : "—"}</span></span>} />
      {burns.isLoading ? <Skeleton className="mt-2 h-32" /> : !burns.data?.length ? (
        <Empty kicker="Nothing burned yet" title="The furnace is cold." body="The burn worker runs once the burn bucket fills." />
      ) : (
        <div className="overflow-x-auto bg-card">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead><tr><Th className="pl-3">When</Th><Th align="right">USDC in</Th><Th align="right">{TOKEN_SYMBOL} burned</Th><Th>Swap</Th><Th className="pr-3">Burn</Th></tr></thead>
            <tbody>
              {burns.data.map((b) => (
                <tr key={b.id} className="border-t border-rule">
                  <td className="py-2.5 pl-3 text-ink-2"><span className="num">{timeAgo(b.createdAt)}</span> {b.paper && <Chip className="ml-1">paper</Chip>}</td>
                  <td className="num py-2.5 text-right">{usd(b.usdcAmount)}</td>
                  <td className="num py-2.5 text-right">{tokenAmount(b.tokenAmount)}</td>
                  <td className="py-2.5"><TxLink h={b.swapTxHash} /></td>
                  <td className="py-2.5 pr-3"><TxLink h={b.burnTxHash} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function TxLink({ h }: { h?: string | null }) {
  if (!h) return <span className="text-mute">—</span>;
  if (!isRealTxHash(h)) return <span className="num text-[11px] text-mute">{h.length > 16 ? shortHash(h) : h}</span>;
  return <a href={explorerTx(h)} target="_blank" rel="noreferrer" className="num inline-flex items-center gap-1 text-[12px] text-ink underline underline-offset-2">{shortHash(h)} <I.external width={11} height={11} /></a>;
}

export default function TokenPage() {
  const stats = useStats();
  return (
    <>
      <PageHeader kicker="Protocol" title={TOKEN_SYMBOL} sub={`Stake ${TOKEN_SYMBOL} for lower fees, a bigger jackpot share and early market access.`} />
      <StatStrip className="grid-cols-2 md:grid-cols-4">
        <Stat label="Total burned" value={stats.data ? tokenAmount(stats.data.totalBurnedTokens) : "—"} accent />
        <Stat label="Burn pool" value={usd(stats.data?.burnPoolUsdc)} />
        <Stat label="Jackpot pool" value={usd(stats.data?.jackpotPool)} />
        <Stat label="Fees to date" value={usd(stats.data?.totalFees)} />
      </StatStrip>
      <div className="mt-8"><Tiers /></div>
      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <StakeBox />
        <Flywheel />
      </div>
      <div className="mt-8"><BurnTracker /></div>
    </>
  );
}
