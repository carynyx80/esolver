"use client";
import { useState } from "react";
import { motion } from "framer-motion";
import { STAKING_TIERS, FEE_SPLIT_BPS, FEES, TOKEN_SYMBOL, DEAD_ADDRESS } from "@called/core";
import { useBurns, useMe, useStake, useStats } from "@/lib/client/hooks";
import { IS_PAPER } from "@/lib/client";
import { usd, tokenAmount, explorerTx, explorerAddr, isRealTxHash, shortHash, timeAgo, shortAddr } from "@/lib/format";
import { useRequireAuth } from "@/components/app/auth";
import { Button, Card, Chip, Empty, Input, PageHeader, Segmented, Skeleton, Stat, cx } from "@/components/app/ui";
import { I } from "@/components/app/icons";

function Tiers() {
  const me = useMe();
  const staked = me.data?.stakedTokens ?? 0;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {STAKING_TIERS.map((t) => {
        const current = me.data?.tier === t.name;
        return (
          <Card key={t.name} className={cx("p-5", current && "border-lime")}>
            <div className="flex items-center justify-between">
              <p className="font-display text-2xl font-bold tracking-tight">{t.name}</p>
              {current && <Chip tone="lime">Your tier</Chip>}
            </div>
            <p className="num mt-1 text-sm text-mute">{t.minStake ? `${tokenAmount(t.minStake)}+ staked` : "No stake"}</p>
            <ul className="mt-4 space-y-1.5 text-sm">
              <li className="flex justify-between"><span className="text-mute">Fee discount</span><span className="num">{t.feeDiscountBps / 100}%</span></li>
              <li className="flex justify-between"><span className="text-mute">Bet fee</span><span className="num">{((FEES.BET_FEE_BPS * (1 - t.feeDiscountBps / 10_000)) / 100).toFixed(3).replace(/0+$/, "")}%</span></li>
              <li className="flex justify-between"><span className="text-mute">Jackpot boost</span><span className="num">+{t.jackpotBoostBps / 100}%</span></li>
              <li className="flex justify-between"><span className="text-mute">Early access</span><span>{t.earlyAccess ? <I.check width={16} height={16} className="text-lime" /> : "—"}</span></li>
            </ul>
            {!current && t.minStake > staked && me.data && <p className="num mt-3 text-xs text-mute">{tokenAmount(t.minStake - staked)} more to unlock</p>}
          </Card>
        );
      })}
    </div>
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
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-2xl font-bold tracking-tight">Stake {TOKEN_SYMBOL}</h2>
        <Segmented value={mode} onChange={setMode} options={[{ value: "stake", label: "Stake" }, { value: "unstake", label: "Unstake" }]} />
      </div>
      <p className="num mt-3 text-sm text-mute">Staked: <span className="text-white">{tokenAmount(staked)}</span> · tier <span className="text-lime">{me.data?.tier ?? "—"}</span></p>
      <div className="mt-4 flex flex-wrap gap-2">
        {STAKING_TIERS.slice(1).map((t) => (
          <button key={t.name} onClick={() => { setMode("stake"); setAmt(String(Math.max(0, t.minStake - staked))); }} className="num h-8 rounded-full border border-line px-3 text-xs hover:border-white/40">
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
      {IS_PAPER && <p className="mt-2 text-xs text-mute">Paper mode: staking is an off-chain record so you can try the tiers.</p>}
    </Card>
  );
}

function Flywheel() {
  const split = [
    { label: "Buyback & burn", bps: FEE_SPLIT_BPS.BURN, lime: true },
    { label: "Jackpot & holders", bps: FEE_SPLIT_BPS.JACKPOT_AND_HOLDERS },
    { label: "Operations", bps: FEE_SPLIT_BPS.OPS },
  ];
  return (
    <Card className="p-5">
      <h2 className="font-display text-2xl font-bold tracking-tight">Flywheel</h2>
      <p className="mt-1 text-sm text-mute">Every fee ({FEES.BET_FEE_BPS / 100}% bets &amp; cash-outs, {FEES.PARLAY_FEE_BPS / 100}% parlays) is split:</p>
      <div className="mt-5 flex h-3 overflow-hidden rounded-full">
        {split.map((s, i) => (
          <motion.div key={s.label} initial={{ width: 0 }} animate={{ width: `${s.bps / 100}%` }} transition={{ delay: i * 0.1, duration: 0.6 }} className={cx(s.lime ? "bg-lime" : i === 1 ? "bg-white" : "bg-white/30")} />
        ))}
      </div>
      <ul className="mt-4 space-y-2 text-sm">
        {split.map((s, i) => (
          <li key={s.label} className="flex items-center gap-2">
            <span className={cx("h-2.5 w-2.5 rounded-full", s.lime ? "bg-lime" : i === 1 ? "bg-white" : "bg-white/30")} />
            <span className="flex-1">{s.label}</span>
            <span className="num">{s.bps / 100}%</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-mute">The burn bucket is swapped to {TOKEN_SYMBOL} on an Elysium DEX and sent to <a className="underline-offset-2 hover:underline" href={explorerAddr(DEAD_ADDRESS)} target="_blank" rel="noreferrer">{shortAddr(DEAD_ADDRESS)}</a>.</p>
    </Card>
  );
}

function BurnTracker() {
  const burns = useBurns();
  const stats = useStats();
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight">Burn tracker</h2>
          <p className="text-sm text-mute">Every buyback-and-burn, with transaction links.</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-widest text-mute">Total burned</p>
          <p className="num text-3xl font-semibold text-lime">{stats.data ? tokenAmount(stats.data.totalBurnedTokens) : "—"}</p>
        </div>
      </div>
      {burns.isLoading ? <Skeleton className="mt-4 h-32" /> : !burns.data?.length ? (
        <div className="mt-4"><Empty title="No burns yet" body="The burn worker runs periodically once the burn bucket fills." /></div>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-[11px] uppercase tracking-widest text-mute">
              <tr><th className="py-2 font-medium">When</th><th className="font-medium">USDC in</th><th className="font-medium">{TOKEN_SYMBOL} burned</th><th className="font-medium">Swap</th><th className="font-medium">Burn</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {burns.data.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 text-mute">{timeAgo(b.createdAt)} {b.paper && <Chip className="ml-1">paper</Chip>}</td>
                  <td className="num">{usd(b.usdcAmount)}</td>
                  <td className="num">{tokenAmount(b.tokenAmount)}</td>
                  <td><TxLink h={b.swapTxHash} /></td>
                  <td><TxLink h={b.burnTxHash} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function TxLink({ h }: { h?: string | null }) {
  if (!h) return <span className="text-mute">—</span>;
  if (!isRealTxHash(h)) return <span className="num text-xs text-mute">{h.length > 16 ? shortHash(h) : h}</span>;
  return <a href={explorerTx(h)} target="_blank" rel="noreferrer" className="num inline-flex items-center gap-1 text-xs text-lime hover:underline">{shortHash(h)} <I.external width={12} height={12} /></a>;
}

export default function TokenPage() {
  const stats = useStats();
  return (
    <>
      <PageHeader title="Token" sub={`Stake ${TOKEN_SYMBOL} for lower fees, a bigger jackpot share and early market access.`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total burned" value={stats.data ? tokenAmount(stats.data.totalBurnedTokens) : "—"} accent />
        <Stat label="Burn pool" value={usd(stats.data?.burnPoolUsdc)} />
        <Stat label="Jackpot pool" value={usd(stats.data?.jackpotPool)} />
        <Stat label="Fees to date" value={usd(stats.data?.totalFees)} />
      </div>
      <div className="mt-6"><Tiers /></div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <StakeBox />
        <Flywheel />
      </div>
      <div className="mt-6"><BurnTracker /></div>
    </>
  );
}
