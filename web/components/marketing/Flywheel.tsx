import { FEE_SPLIT_BPS, FEES, MICRO, TOKEN_SYMBOL, type Stats } from "@called/core";
import { CountUp } from "./CountUp";
import { PaperBadge } from "./PaperBadge";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

const SPLITS = [
  { key: "BURN", label: "Buyback & burn", bps: FEE_SPLIT_BPS.BURN, color: "#D4FF3A" },
  { key: "JACKPOT", label: "Jackpot & holders", bps: FEE_SPLIT_BPS.JACKPOT_AND_HOLDERS, color: "#FFFFFF" },
  { key: "OPS", label: "Operations", bps: FEE_SPLIT_BPS.OPS, color: "#8A8A8A" },
];

const NODES = [
  { label: "Callers bet", sub: "every bet & cash-out", pos: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2" },
  { label: "Fees", sub: `${FEES.BET_FEE_BPS / 100}% · parlays ${FEES.PARLAY_FEE_BPS / 100}%`, pos: "right-0 top-1/2 translate-x-[40%] -translate-y-1/2" },
  { label: "Burn + jackpot", sub: "supply ↓ · prizes ↑", pos: "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2" },
  { label: "More callers", sub: "bigger pots, lower fees", pos: "left-0 top-1/2 -translate-x-[40%] -translate-y-1/2" },
];

export function Flywheel({ stats, paper }: { stats: Stats; paper: boolean }) {
  const R = 70;
  const C = 2 * Math.PI * R;
  let acc = 0;
  const burned = Number(stats.totalBurnedTokens) || 0;
  return (
    <section id="token" className="relative scroll-mt-20 overflow-hidden border-y border-line bg-night">
      <div className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-36">
        <SectionHeading
          index="04"
          eyebrow={`Token · ${TOKEN_SYMBOL}`}
          title={
            <>
              The fee
              <br />
              flywheel.
            </>
          }
          sub={`Every fee is split on-ledger. Half buys back and burns ${TOKEN_SYMBOL} on an Elysium DEX; the rest feeds the jackpot, holders and the lights.`}
        />

        <div className="mt-16 grid items-center gap-16 lg:grid-cols-2">
          {/* diagram */}
          <Reveal className="mx-auto w-full max-w-[520px]">
            <div className="relative mx-auto aspect-square w-[78%]">
              <svg viewBox="0 0 400 400" className="absolute inset-0 h-full w-full" aria-hidden>
                <circle cx="200" cy="200" r="196" fill="none" stroke="#1F1F1F" strokeWidth="1.5" />
                <circle cx="200" cy="200" r="196" fill="none" stroke="#D4FF3A" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="4 16" className="flywheel-dash" />
                <g className="flywheel-spin">
                  {[0, 120, 240].map((a) => (
                    <circle key={a} cx={200 + 196 * Math.cos((a * Math.PI) / 180)} cy={200 + 196 * Math.sin((a * Math.PI) / 180)} r="5" fill="#D4FF3A" />
                  ))}
                </g>
                {/* split donut */}
                <g transform="rotate(-90 200 200)">
                  {SPLITS.map((s) => {
                    const len = (s.bps / 10000) * C;
                    const el = (
                      <circle
                        key={s.key}
                        cx="200"
                        cy="200"
                        r={R}
                        fill="none"
                        stroke={s.color}
                        strokeWidth="22"
                        strokeDasharray={`${len - 3} ${C - len + 3}`}
                        strokeDashoffset={-acc}
                      />
                    );
                    acc += len;
                    return el;
                  })}
                </g>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] uppercase tracking-[0.2em] text-mute">Fee split</span>
                <span className="num text-lg font-semibold sm:text-xl">50/30/20</span>
              </div>
              {NODES.map((n) => (
                <div key={n.label} className={`absolute ${n.pos} whitespace-nowrap rounded-2xl border border-line bg-ink px-3 py-2 text-center sm:px-4`}>
                  <div className="text-xs font-semibold sm:text-sm">{n.label}</div>
                  <div className="num hidden text-[11px] text-mute sm:block">{n.sub}</div>
                </div>
              ))}
            </div>
          </Reveal>

          {/* counters */}
          <div>
            <div className="mb-6 flex items-center gap-3">
              <span className="h-2 w-2 animate-pulseDot rounded-full bg-lime" />
              <span className="text-sm text-mute">Live counters</span>
              {paper && <PaperBadge />}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Reveal className="rounded-3xl border border-line bg-ink p-6">
                <p className="text-xs uppercase tracking-[0.14em] text-mute">Total burned</p>
                <p className="num mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
                  <CountUp value={burned} format="compact" drift={paper ? 120 : 0} />
                </p>
                <p className="num mt-1 text-sm text-mute">{TOKEN_SYMBOL}</p>
              </Reveal>
              <Reveal delay={0.06} className="rounded-3xl border border-line bg-ink p-6">
                <p className="text-xs uppercase tracking-[0.14em] text-mute">Jackpot pool</p>
                <p className="num mt-3 text-4xl font-semibold tracking-tight text-lime sm:text-5xl">
                  <CountUp value={stats.jackpotPool / MICRO} format="usd" drift={paper ? 0.9 : 0} />
                </p>
                <p className="num mt-1 text-sm text-mute">USDC · streak winners & holders</p>
              </Reveal>
            </div>
            <ul className="mt-8 flex flex-col">
              {SPLITS.map((s) => (
                <li key={s.key} className="flex items-center gap-4 border-t border-line py-4">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: s.color }} />
                  <span className="flex-1 text-base">{s.label}</span>
                  <span className="hidden h-1 w-32 overflow-hidden rounded-full bg-line sm:block">
                    <span className="block h-full rounded-full" style={{ width: `${s.bps / 100}%`, background: s.color }} />
                  </span>
                  <span className="num w-14 text-right text-lg font-semibold">{s.bps / 100}%</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
