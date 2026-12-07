"use client";
import Link from "next/link";
import { STREAK, STAKING_TIERS } from "@called/core";
import { useMe, useStats } from "@/lib/client/hooks";
import { usd } from "@/lib/format";
import { PageHeader, SectionHead, Skeleton, Stat, StatStrip, cx, Live } from "@/components/app/ui";
import { SignInPanel } from "@/components/app/auth";

export default function JackpotPage() {
  const stats = useStats();
  const me = useMe();
  const streak = Math.min(me.data?.streak ?? 0, STREAK.LENGTH);
  const tier = STAKING_TIERS.find((t) => t.name === me.data?.tier);
  const share = stats.data ? Math.floor((stats.data.jackpotPool * STREAK.PAYOUT_BPS) / 10_000) : null;
  const boosted = share != null && tier ? Math.floor(share * (1 + tier.jackpotBoostBps / 10_000)) : share;
  const left = STREAK.LENGTH - streak;

  return (
    <>
      <PageHeader kicker={<Live label="Pool live" />} title="Jackpot" sub={`Call ${STREAK.LENGTH} in a row. Take a share of the pool.`} />

      <section className="grid border-y border-rule-strong bg-card md:grid-cols-[1.3fr_1fr] md:divide-x md:divide-rule">
        <div className="px-5 py-6 md:px-6">
          <p className="caps text-mute">Pool size</p>
          {stats.isLoading ? <Skeleton className="mt-3 h-20 w-72" /> : (
            <p key={stats.data?.jackpotPool} className="num mt-2 animate-flashUp text-[56px] font-medium leading-none tracking-tight text-ink md:text-[84px]">
              {usd(stats.data?.jackpotPool ?? 0)}
            </p>
          )}
          <p className="mt-4 max-w-lg text-[13px] text-ink-2">
            Fed by 30% of every fee. A streak winner takes {STREAK.PAYOUT_BPS / 100}% of the pool{share != null && <> — <span className="num font-semibold text-ink">{usd(share)}</span> right now</>}.
          </p>
        </div>
        <div className="border-t border-rule px-5 py-6 md:border-t-0 md:px-6">
          <div className="flex items-baseline justify-between">
            <p className="caps text-mute">Your streak</p>
            {me.data && <p className="num text-[12px] text-mute">best {me.data.bestStreak}</p>}
          </div>
          {!me.data ? (
            <div className="mt-3"><SignInPanel /></div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-5 border border-rule-strong">
                {Array.from({ length: STREAK.LENGTH }).map((_, i) => (
                  <div
                    key={i}
                    className={cx("flex aspect-square flex-col items-center justify-center border-rule-strong", i > 0 && "border-l", i < streak ? "bg-signal text-white" : i === streak ? "hatch bg-card text-ink" : "bg-card text-mute")}
                  >
                    <span className="num text-[22px] font-medium leading-none">{i + 1}</span>
                    <span className="caps mt-1 text-[9px]">{i < streak ? "Hit" : i === streak ? "Next" : "—"}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 font-serif text-[28px] leading-none tracking-display">
                {streak >= STREAK.LENGTH ? "Streak complete." : <><span className="num font-sans text-[24px] font-medium">{left}</span> more to the jackpot.</>}
              </p>
              {tier && tier.jackpotBoostBps > 0 && <p className="mt-2 text-[13px] text-ink-2"><span className="font-semibold text-ink">{tier.name}</span> tier boosts your share +{tier.jackpotBoostBps / 100}% → <span className="num font-semibold text-yes">{usd(boosted)}</span></p>}
              <Link href="/app/swipe" className="mt-4 inline-flex h-10 items-center rounded-sm bg-signal px-4 text-sm font-semibold text-white shadow-hard transition-transform duration-150 hover:translate-x-px hover:translate-y-px hover:shadow-hard-sm">Keep it going</Link>
            </>
          )}
        </div>
      </section>

      <section className="mt-8">
        <SectionHead serif title="House rules" />
        <ol className="bg-card">
          {[
            `${STREAK.LENGTH} winning single bets in a row. Parlays don't count.`,
            `Each bet must be at least ${usd(STREAK.MIN_STAKE)}. Smaller bets neither count nor break your streak.`,
            "A losing bet resets your streak to 0. Voided markets and cash-outs don't count either way.",
            `Hitting ${STREAK.LENGTH} pays ${STREAK.PAYOUT_BPS / 100}% of the pool instantly, then your streak restarts.`,
            "Stake the token to boost your share (up to +50% at Oracle tier).",
          ].map((r, i) => (
            <li key={i} className="flex gap-4 border-b border-rule px-3 py-3 text-[14px]">
              <span className="num w-6 shrink-0 text-mute">{String(i + 1).padStart(2, "0")}</span>
              <span className="text-ink-2">{r}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-8">
        <SectionHead title="Pools & volume" />
        <StatStrip className="grid-cols-2 border-t-0 md:grid-cols-4">
          <Stat label="Total volume" value={stats.data ? usd(stats.data.totalVolume, { decimals: 0 }) : "—"} />
          <Stat label="Total fees" value={stats.data ? usd(stats.data.totalFees) : "—"} />
          <Stat label="Burn pool" value={stats.data ? usd(stats.data.burnPoolUsdc) : "—"} />
          <Stat label="Ops pool" value={stats.data ? usd(stats.data.opsPool) : "—"} />
        </StatStrip>
      </section>
    </>
  );
}
