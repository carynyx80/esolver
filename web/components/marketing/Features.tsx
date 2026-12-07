import { FEES, LIMITS, MICRO, STREAK } from "@called/core";
import { SectionHead, WRAP } from "./ui";

const FEATURES: { title: string; body: string; spec: string; glyph: React.ReactNode }[] = [
  {
    title: "Instant Fills",
    body: "No order book to fight. The price you're quoted is the price you get, filled on tap.",
    spec: "Quote → fill in <1s",
    glyph: (
      <svg viewBox="0 0 40 40" className="h-9 w-9" fill="none" aria-hidden>
        <path d="M22 4 9 23h10l-2 13 14-20H21l1-12Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    title: "Parlays",
    body: `Chain ${LIMITS.PARLAY_MIN_LEGS} to ${LIMITS.PARLAY_MAX_LEGS} calls into one ticket. Odds multiply; one void leg voids the slip.`,
    spec: `×1.6 · ×2.1 · ×1.8 = ×6.05 · fee ${FEES.PARLAY_FEE_BPS / 100}%`,
    glyph: (
      <svg viewBox="0 0 40 40" className="h-9 w-9" fill="none" aria-hidden>
        <rect x="4" y="6" width="32" height="8" stroke="currentColor" strokeWidth="1.5" />
        <rect x="4" y="16" width="32" height="8" stroke="currentColor" strokeWidth="1.5" />
        <rect x="4" y="26" width="32" height="8" fill="currentColor" />
      </svg>
    ),
  },
  {
    title: "Early Cash-Out",
    body: "Lock in profit or cut a loss at the live bid. Available until 30 minutes before the market closes.",
    spec: `Sell at bid · fee ${FEES.CASHOUT_FEE_BPS / 100}%`,
    glyph: (
      <svg viewBox="0 0 40 40" className="h-9 w-9" fill="none" aria-hidden>
        <path d="M3 32 12 24l7 4 9-12 9-8" stroke="currentColor" strokeWidth="1.5" />
        <path d="M29 8h8v8" stroke="currentColor" strokeWidth="1.5" />
        <path d="M3 37h34" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
      </svg>
    ),
  },
  {
    title: "Private Bets",
    body: "One toggle hides your wallet and size from the public feed and leaderboard. You print as Anonymous.",
    spec: "0x7a3f…c91e → Anonymous",
    glyph: (
      <svg viewBox="0 0 40 40" className="h-9 w-9" fill="none" aria-hidden>
        <rect x="8" y="18" width="24" height="17" stroke="currentColor" strokeWidth="1.5" />
        <path d="M13 18v-5a7 7 0 0 1 14 0v5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M20 24v5" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    title: "Copy Top Callers",
    body: "Follow the sharpest wallets. Their new calls land in your feed with a badge and one-tap copy.",
    spec: "Follow · copy · badge",
    glyph: (
      <svg viewBox="0 0 40 40" className="h-9 w-9" fill="none" aria-hidden>
        <rect x="4" y="4" width="20" height="20" stroke="currentColor" strokeWidth="1.5" />
        <rect x="16" y="16" width="20" height="20" fill="currentColor" />
      </svg>
    ),
  },
  {
    title: "Streak Jackpot",
    body: `Call ${STREAK.LENGTH} in a row (min $${STREAK.MIN_STAKE / MICRO} each) and take ${STREAK.PAYOUT_BPS / 100}% of the jackpot pool.`,
    spec: "● ● ● ● ○  one more",
    glyph: (
      <svg viewBox="0 0 40 40" className="h-9 w-9" fill="none" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={3 + i * 7.2} y={30 - i * 6} width="5" height={7 + i * 6} fill={i < 4 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.2" />
        ))}
      </svg>
    ),
  },
];

/** Features as a ruled 3×2 "classifieds" grid. */
export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className={`${WRAP} scroll-mt-16 pt-20 sm:pt-28`}>
      <SectionHead
        id="features-title"
        folio="03"
        kicker="Features"
        title={
          <>
            Built for <em className="italic">the call.</em>
          </>
        }
        deck="Everything a good sportsbook does, on markets that actually matter, settled by the source instead of by us."
      />
      <ul className="mt-12 grid border-l border-t border-rule sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <li key={f.title} className="group flex min-h-[248px] flex-col border-b border-r border-rule bg-paper p-6 transition-colors duration-150 hover:bg-card sm:p-7">
            <div className="flex items-start justify-between">
              <span className="text-ink transition-colors duration-150 group-hover:text-signal">{f.glyph}</span>
              <span className="num text-[11px] text-mute">No. {String(i + 1).padStart(2, "0")}</span>
            </div>
            <h3 className="mt-6 font-serif text-[32px] leading-none tracking-[-0.02em]">{f.title}</h3>
            <p className="mt-3 text-[14.5px] leading-relaxed text-ink-2">{f.body}</p>
            <div className="mt-auto pt-6">
              <p className="num border-t border-dashed border-rule pt-3 text-[11.5px] text-mute">{f.spec}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
