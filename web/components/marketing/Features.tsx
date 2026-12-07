import { FEES, LIMITS, STREAK, MICRO } from "@called/core";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

const FEATURES: { title: string; body: string; visual: React.ReactNode; wide?: boolean; full?: boolean }[] = [
  {
    title: "Instant Fills",
    body: "No order book to fight. You get the quoted price, filled on tap. We hedge net exposure on Hyperliquid in the background.",
    wide: true,
    visual: (
      <div className="flex items-end gap-3">
        <span className="num text-6xl font-semibold tracking-tight sm:text-7xl">&lt;1s</span>
        <span className="mb-3 h-1 flex-1 overflow-hidden rounded-full bg-line">
          <span className="feat-fill block h-full w-full origin-left rounded-full bg-lime" />
        </span>
      </div>
    ),
  },
  {
    title: "Parlays",
    body: `Combine ${LIMITS.PARLAY_MIN_LEGS}–${LIMITS.PARLAY_MAX_LEGS} legs. Odds multiply, ${FEES.PARLAY_FEE_BPS / 100}% fee, max payout $${(LIMITS.PARLAY_MAX_PAYOUT / MICRO).toLocaleString()}.`,
    visual: (
      <div className="num flex flex-wrap items-center gap-1.5 text-sm">
        {["×1.6", "×2.1", "×1.8"].map((x) => (
          <span key={x} className="rounded-lg border border-line px-2.5 py-1.5 text-white">
            {x}
          </span>
        ))}
        <span className="text-mute">=</span>
        <span className="rounded-lg bg-lime px-2.5 py-1.5 font-semibold text-ink">×6.05</span>
      </div>
    ),
  },
  {
    title: "Early Cash-Out",
    body: "Lock in profit or cut a loss at the live bid — any time until 30 minutes before close.",
    visual: (
      <svg viewBox="0 0 200 48" className="h-12 w-full" aria-hidden>
        <path d="M0 40 L25 36 L50 38 L75 28 L100 30 L125 18 L150 20 L175 10 L200 6" fill="none" stroke="#D4FF3A" strokeWidth="2" />
        <circle cx="200" cy="6" r="3.5" fill="#D4FF3A" className="animate-pulseDot" />
      </svg>
    ),
  },
  {
    title: "Private Bets",
    body: "Flip one toggle and your wallet and size disappear from the public feed and leaderboard. You show up as Anonymous.",
    visual: (
      <div className="flex items-center gap-3">
        <span className="rounded-full border border-line px-3 py-1.5 text-sm">Anonymous</span>
        <span className="num select-none text-sm text-mute blur-[3px]">0x7a3f…c91e · $2,500</span>
      </div>
    ),
  },
  {
    title: "Copy Top Callers",
    body: "Follow the sharpest wallets. Their new bets land in your feed with one-tap copy and a badge.",
    visual: (
      <div className="flex items-center justify-between">
        <div className="flex -space-x-2">
          {["#D4FF3A", "#fff", "#8A8A8A", "#1F1F1F"].map((c, i) => (
            <span key={i} className="h-8 w-8 rounded-full border-2 border-night" style={{ background: c }} />
          ))}
        </div>
        <span className="rounded-full bg-lime px-3 py-1.5 text-xs font-semibold text-ink">Copy</span>
      </div>
    ),
  },
  {
    title: "Streak Jackpot",
    body: `Call ${STREAK.LENGTH} in a row (min $${STREAK.MIN_STAKE / MICRO} each) and take ${STREAK.PAYOUT_BPS / 100}% of the jackpot pool.`,
    full: true,
    visual: (
      <div className="flex items-center gap-2">
        {Array.from({ length: STREAK.LENGTH }).map((_, i) => (
          <span
            key={i}
            className={`num flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold sm:h-12 sm:w-12 ${
              i < STREAK.LENGTH - 1 ? "bg-lime text-ink" : "animate-pulseDot border-2 border-dashed border-lime text-lime"
            }`}
          >
            {i + 1}
          </span>
        ))}
        <span className="ml-2 text-sm text-mute">one more…</span>
      </div>
    ),
  },
];

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-36">
      <SectionHeading
        index="03"
        eyebrow="Features"
        title={
          <>
            Built for
            <br />
            the call.
          </>
        }
        sub="Everything a sportsbook does well, on markets that actually matter — settled by the source, not by us."
      />
      <ul className="mt-14 grid gap-3 md:grid-cols-3">
        {FEATURES.map((f, i) => (
          <Reveal as="li" key={f.title} delay={(i % 3) * 0.06} className={f.full ? "md:col-span-3" : f.wide ? "md:col-span-2" : ""}>
            <article className="group flex h-full min-h-[280px] flex-col justify-between gap-10 rounded-3xl border border-line bg-night p-6 transition-colors duration-300 hover:border-white/30 sm:p-8">
              <div className="flex items-start justify-between">
                <span className="num text-xs text-mute">0{i + 1}</span>
              </div>
              <div className="flex flex-col gap-6">
                {f.visual}
                <div>
                  <h3 className="font-display text-3xl font-black tracking-display sm:text-4xl">{f.title}</h3>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-mute sm:text-base">{f.body}</p>
                </div>
              </div>
            </article>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
