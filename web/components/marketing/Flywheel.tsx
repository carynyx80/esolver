import { FEE_SPLIT_BPS, FEES, MICRO, TOKEN_SYMBOL, type Stats } from "@called/core";
import { CountUp } from "./CountUp";
import { usd } from "./format";
import { LiveDot, PaperBadge, SectionHead, WRAP } from "./ui";

const SPLITS = [
  { key: "burn", label: "Buyback & burn", note: `Swapped to ${TOKEN_SYMBOL}, sent to 0x…dEaD`, bps: FEE_SPLIT_BPS.BURN, bar: "bg-ink text-paper" },
  { key: "jackpot", label: "Jackpot & holders", note: "Streak jackpot + staker rewards", bps: FEE_SPLIT_BPS.JACKPOT_AND_HOLDERS, bar: "bg-signal text-white" },
  { key: "ops", label: "Operations", note: "Infra, hedging, team", bps: FEE_SPLIT_BPS.OPS, bar: "hatch bg-paper-3 text-ink" },
];

function Box({ k, v, dark }: { k: string; v: string; dark?: boolean }) {
  return (
    <div className={`rounded-sm border border-ink px-3 py-2 ${dark ? "bg-ink text-paper" : "bg-card"}`}>
      <p className={`caps !text-[9.5px] ${dark ? "text-paper/70" : "text-mute"}`}>{k}</p>
      <p className="num mt-0.5 whitespace-nowrap text-[12px] font-medium sm:text-[13px]">{v}</p>
    </div>
  );
}

const Arrow = () => (
  <svg aria-hidden viewBox="0 0 32 10" className="h-2.5 w-6 shrink-0 text-ink sm:w-8" fill="none" preserveAspectRatio="none">
    <path d="M0 5h29M25 1l4 4-4 4" stroke="currentColor" strokeWidth="1.3" />
  </svg>
);

export function Flywheel({ stats, paper }: { stats: Stats; paper: boolean }) {
  const burned = Number(stats.totalBurnedTokens) || 0;
  const ledger = [
    { k: "Burn bucket (awaiting buyback)", v: usd(stats.burnPoolUsdc, { decimals: 2 }) },
    { k: "Operations bucket", v: usd(stats.opsPool, { decimals: 2 }) },
    { k: "Total fees collected", v: usd(stats.totalFees) },
    { k: "Total volume", v: usd(stats.totalVolume) },
  ];
  return (
    <section id="token" aria-labelledby="token-title" className={`${WRAP} scroll-mt-16 pt-20 sm:pt-28`}>
      <SectionHead
        id="token-title"
        folio="04"
        kicker={`Token · ${TOKEN_SYMBOL}`}
        title={
          <>
            The fee <em className="italic">flywheel.</em>
          </>
        }
        deck={`Every fee is split on the ledger the moment it's booked. Half buys back and burns ${TOKEN_SYMBOL}; the rest feeds the jackpot, holders and the lights.`}
      />

      <div className="mt-12 grid border-t border-rule lg:grid-cols-12">
        {/* diagram */}
        <figure className="py-10 lg:col-span-7 lg:border-r lg:border-rule lg:pr-10">
          <div className="relative pl-8 sm:pl-10">
            {/* loop: from the split back to the callers */}
            <div aria-hidden className="absolute bottom-[13px] left-0 top-[24px] w-5 rounded-l-[3px] border-y border-l border-ink sm:w-7">
              <svg viewBox="0 0 8 8" className="absolute -right-[6px] -top-[4.5px] h-2 w-2 text-ink" fill="currentColor">
                <path d="M0 0l8 4-8 4z" />
              </svg>
            </div>

            <div className="flex items-center">
              <Box k="Callers" v="bet & cash out" />
              <Arrow />
              <Box k="Fees" v={`${FEES.BET_FEE_BPS / 100}% · parlays ${FEES.PARLAY_FEE_BPS / 100}%`} dark />
              <span className="hidden items-center sm:flex">
                <Arrow />
                <span className="caps whitespace-nowrap !text-[10px] text-mute">split on-ledger ↓</span>
              </span>
            </div>

            {/* 100% stacked bar */}
            <div className="mt-6 flex h-14 overflow-hidden rounded-sm border border-ink" role="img" aria-label="Fee split: 50% buyback and burn, 30% jackpot and holders, 20% operations">
              {SPLITS.map((s, i) => (
                <div key={s.key} className={`flex items-end px-2.5 pb-2 ${s.bar} ${i > 0 ? "border-l border-ink" : ""}`} style={{ width: `${s.bps / 100}%` }}>
                  <span className="num text-[18px] font-semibold leading-none sm:text-[22px]">{s.bps / 100}%</span>
                </div>
              ))}
            </div>
            {/* scale */}
            <div className="num relative mt-1 h-3 text-[10px] text-mute" aria-hidden>
              <span className="absolute left-0">0</span>
              <span className="absolute left-1/2 -translate-x-1/2">50</span>
              <span className="absolute left-[80%] -translate-x-1/2">80</span>
              <span className="absolute right-0">100</span>
            </div>

            {/* labels aligned to segments */}
            <div className="mt-3 grid gap-3 sm:grid-cols-[5fr_3fr_2fr] sm:gap-0">
              {SPLITS.map((s, i) => (
                <div key={s.key} className={`flex gap-2 sm:block ${i > 0 ? "sm:border-l sm:border-rule sm:pl-2.5" : "sm:pr-3"}`}>
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-[1px] border border-ink sm:hidden ${s.bar}`} />
                  <div>
                    <p className="text-[13.5px] font-semibold leading-tight">{s.label}</p>
                    <p className="mt-1 text-[12px] leading-snug text-mute">{s.note}</p>
                  </div>
                </div>
              ))}
            </div>

            <figcaption className="mt-8 flex items-center gap-2 bg-paper text-[13px] text-ink-2">
              <span className="caps !text-[10px] text-ink">Loop</span>
              Burn shrinks supply, the jackpot pulls in callers, more volume, more fees.
            </figcaption>
          </div>
        </figure>

        {/* live counters */}
        <div className="border-t border-rule py-10 lg:col-span-5 lg:border-t-0 lg:pl-10">
          <div className="flex items-center justify-between">
            <LiveDot label="Live counters" />
            {paper && <PaperBadge />}
          </div>
          <div className="mt-6 grid grid-cols-2 border-y border-rule-strong">
            <div className="py-5 pr-4">
              <p className="caps !text-[10px] text-mute">Total burned</p>
              <p className="num mt-2 text-[34px] font-medium leading-none tracking-tight sm:text-[44px]">
                <CountUp value={burned} format="compact" drift={paper ? 120 : 0} />
              </p>
              <p className="num mt-2 text-[12px] text-mute">{TOKEN_SYMBOL}</p>
            </div>
            <div className="border-l border-rule py-5 pl-4">
              <p className="caps !text-[10px] text-mute">Jackpot pool</p>
              <p className="num mt-2 text-[34px] font-medium leading-none tracking-tight text-signal sm:text-[44px]">
                <CountUp value={stats.jackpotPool / MICRO} format="usd" drift={paper ? 0.9 : 0} />
              </p>
              <p className="num mt-2 text-[12px] text-mute">USDC</p>
            </div>
          </div>
          <dl className="mt-2">
            {ledger.map((r) => (
              <div key={r.k} className="flex items-baseline justify-between gap-4 border-b border-rule py-2.5">
                <dt className="text-[13.5px] text-ink-2">{r.k}</dt>
                <dd className="num text-[13.5px] font-medium">{r.v}</dd>
              </div>
            ))}
          </dl>
          {paper && <p className="mt-3 text-[12px] text-mute">Paper demo values until the ledger API is connected. Counters drift to simulate activity.</p>}
        </div>
      </div>
    </section>
  );
}
