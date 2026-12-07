import { APP_NAME, ELYSIUM, FEES, LIMITS, MICRO, TOKEN_SYMBOL } from "@called/core";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

export const FAQS: { q: string; a: string }[] = [
  {
    q: `What is ${APP_NAME}?`,
    a: "A fast prediction-market app. You bet YES or NO on real-world outcomes and get filled instantly from our house book. Liquidity and settlement come from Hyperliquid's HIP-4 outcome markets.",
  },
  {
    q: "How do deposits and withdrawals work?",
    a: `Send USDC on ${ELYSIUM.name} (chain ${ELYSIUM.chainId}) to the company wallet shown in the app. It's credited after ${LIMITS.DEPOSIT_CONFIRMATIONS} confirmations. Withdrawals go through a queue with daily limits and are sent back to your wallet in USDC.`,
  },
  {
    q: "Who decides the outcome?",
    a: "Markets settle from the source's official result (Hyperliquid HIP-4 settlement). If the source voids a market, your stake is refunded. Parlays void if any leg voids.",
  },
  {
    q: "What are the fees?",
    a: `${FEES.BET_FEE_BPS / 100}% on bets and cash-outs, ${FEES.PARLAY_FEE_BPS / 100}% on parlays, plus a small spread around the mid. Fees are split 50% buyback & burn of ${TOKEN_SYMBOL}, 30% jackpot & holders, 20% operations.`,
  },
  {
    q: "Can I cash out early?",
    a: "Yes. Sell your position back at the live bid any time until 30 minutes before the market closes.",
  },
  {
    q: "How do I know balances are backed?",
    a: "Proof of reserves compares the company wallet's on-chain USDC balance with total user liabilities from the ledger, refreshed live.",
  },
  {
    q: "What's paper mode?",
    a: `A test mode that simulates deposits, fills and settlement with fake USDC: real market prices, no real money. Stakes range from $${LIMITS.MIN_STAKE / MICRO} to $${(LIMITS.MAX_STAKE / MICRO).toLocaleString("en-US")}.`,
  },
  {
    q: "What are the risks?",
    a: "You can lose your whole stake. Off-chain balances depend on the operator; smart-contract, bridge and oracle risks apply. Prediction markets may be restricted where you live, so check your local laws.",
  },
];

export function FAQ() {
  return (
    <section id="faq" className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-36">
      <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr]">
        <SectionHeading
          index="07"
          eyebrow="FAQ"
          className="lg:sticky lg:top-28 lg:self-start lg:!items-start"
          title={
            <>
              Good
              <br />
              questions.
            </>
          }
        />
        <Reveal className="faq">
          {FAQS.map((f) => (
            <details key={f.q} className="group border-t border-line last:border-b">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-lg font-semibold sm:text-xl">
                {f.q}
                <span className="faq-plus relative h-5 w-5 shrink-0 transition-transform duration-300" aria-hidden>
                  <span className="absolute left-0 top-1/2 h-px w-5 bg-white" />
                  <span className="absolute left-1/2 top-0 h-5 w-px bg-white" />
                </span>
              </summary>
              <p className="max-w-2xl pb-6 leading-relaxed text-mute">{f.a}</p>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
