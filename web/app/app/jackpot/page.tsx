"use client";
import Link from "next/link";
import { motion } from "framer-motion";
import { STREAK, STAKING_TIERS } from "@called/core";
import { useMe, useStats } from "@/lib/client/hooks";
import { usd } from "@/lib/format";
import { Card, PageHeader, Skeleton, Stat, cx, LiveDot } from "@/components/app/ui";
import { SignInPanel } from "@/components/app/auth";

export default function JackpotPage() {
  const stats = useStats();
  const me = useMe();
  const streak = Math.min(me.data?.streak ?? 0, STREAK.LENGTH);
  const tier = STAKING_TIERS.find((t) => t.name === me.data?.tier);
  const share = stats.data ? Math.floor((stats.data.jackpotPool * STREAK.PAYOUT_BPS) / 10_000) : null;
  const boosted = share != null && tier ? Math.floor(share * (1 + tier.jackpotBoostBps / 10_000)) : share;

  return (
    <>
      <PageHeader title="Jackpot" sub={<span className="inline-flex items-center gap-2"><LiveDot /> Hit {STREAK.LENGTH} correct calls in a row to win a share of the pool.</span>} />

      <Card className="relative overflow-hidden p-6 md:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-lime/10 blur-3xl" />
        <p className="text-[11px] font-semibold uppercase tracking-widest text-mute">Pool size</p>
        {stats.isLoading ? <Skeleton className="mt-3 h-20 w-72" /> : (
          <motion.p key={stats.data?.jackpotPool} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className="num mt-2 font-display text-6xl font-semibold tracking-tightest text-lime md:text-8xl">
            {usd(stats.data?.jackpotPool ?? 0)}
          </motion.p>
        )}
        <p className="mt-3 max-w-xl text-sm text-mute">Fed by 30% of every fee (jackpot &amp; holders bucket). A streak winner takes {STREAK.PAYOUT_BPS / 100}% of the pool{share != null && <> — <span className="num text-white">{usd(share)}</span> right now</>}.</p>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-display text-2xl font-bold tracking-tight">Your streak</h2>
          {!me.data ? (
            <div className="mt-4"><SignInPanel /></div>
          ) : (
            <>
              <div className="mt-6 grid grid-cols-5 gap-2">
                {Array.from({ length: STREAK.LENGTH }).map((_, i) => (
                  <motion.div
                    key={i}
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ delay: i * 0.06 }}
                    className={cx("grid aspect-square place-items-center rounded-2xl border text-2xl", i < streak ? "border-lime bg-lime text-black" : "border-line bg-surface text-white/20")}
                  >
                    {i < streak ? "🔥" : i + 1}
                  </motion.div>
                ))}
              </div>
              <p className="num mt-4 text-lg">{streak}/{STREAK.LENGTH} <span className="text-sm text-mute">· best {me.data.bestStreak}</span></p>
              <p className="mt-1 text-sm text-mute">{streak >= STREAK.LENGTH ? "Streak complete — jackpot share incoming." : `${STREAK.LENGTH - streak} more correct call${STREAK.LENGTH - streak === 1 ? "" : "s"} to hit the jackpot.`}</p>
              {tier && tier.jackpotBoostBps > 0 && <p className="mt-3 text-sm">Your <span className="text-lime">{tier.name}</span> tier boosts your share by {tier.jackpotBoostBps / 100}% → <span className="num text-lime">{usd(boosted)}</span></p>}
              <Link href="/app/swipe" className="mt-6 inline-flex h-11 items-center rounded-full bg-lime px-5 text-sm font-semibold text-black">Keep the streak going</Link>
            </>
          )}
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-2xl font-bold tracking-tight">Rules</h2>
          <ol className="mt-4 space-y-3 text-sm">
            {[
              `${STREAK.LENGTH} winning single bets in a row. Parlays don't count.`,
              `Each bet must be at least ${usd(STREAK.MIN_STAKE)}. Smaller bets neither count nor break your streak.`,
              "A losing bet resets your streak to 0. Voided markets and cash-outs don't count either way.",
              `Hitting ${STREAK.LENGTH} pays ${STREAK.PAYOUT_BPS / 100}% of the pool instantly, then your streak restarts.`,
              "Stake the token to boost your share (up to +50% at Oracle tier).",
            ].map((r, i) => (
              <li key={i} className="flex gap-3"><span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full border border-line text-xs">{i + 1}</span><span className="text-white/80">{r}</span></li>
            ))}
          </ol>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total volume" value={stats.data ? usd(stats.data.totalVolume, { decimals: 0 }) : "—"} />
        <Stat label="Total fees" value={stats.data ? usd(stats.data.totalFees) : "—"} />
        <Stat label="Burn pool" value={stats.data ? usd(stats.data.burnPoolUsdc) : "—"} />
        <Stat label="Ops pool" value={stats.data ? usd(stats.data.opsPool) : "—"} />
      </div>
    </>
  );
}
