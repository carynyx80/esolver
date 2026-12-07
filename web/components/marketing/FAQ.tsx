import { APP_NAME, ELYSIUM, FEES, LIMITS, MICRO, TOKEN_SYMBOL } from "@called/core";
import s from "./marketing.module.css";
import { SectionHead, WRAP } from "./ui";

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
    q: "How much can I stake?",
    a: `From $${LIMITS.MIN_STAKE / MICRO} to $${(LIMITS.MAX_STAKE / MICRO).toLocaleString("en-US")} per bet. Parlays combine 2 to 5 legs, with a maximum payout of $${(LIMITS.PARLAY_MAX_PAYOUT / MICRO).toLocaleString("en-US")}.`,
  },
  {
    q: "What are the risks?",
    a: "You can lose your whole stake. Off-chain balances depend on the operator; smart-contract, bridge and oracle risks apply. Prediction markets may be restricted where you live, so check your local laws.",
  },
];

export function FAQ() {
  return (
    <section id="faq" aria-labelledby="faq-title" className={`${WRAP} scroll-mt-16 pt-20 sm:pt-28`}>
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-4">
          <SectionHead
            compact
            id="faq-title"
            folio="07"
            kicker="FAQ"
            title={
              <>
                Good <em className="italic">questions.</em>
              </>
            }
            deck="The short answers. The long ones are in the docs."
          />
          <a href="/docs" className="caps mt-6 inline-flex items-center gap-2 text-ink transition-colors hover:text-signal">
            Read the docs →
          </a>
        </div>
        <div className="border-t border-rule-strong lg:col-span-8">
          {FAQS.map((f, i) => (
            <details key={f.q} className={`${s.faq} group border-b border-rule`}>
              <summary className="flex cursor-pointer list-none items-baseline gap-4 py-5 transition-colors duration-150 hover:text-signal">
                <span className="num w-6 shrink-0 text-[11.5px] text-mute">{String(i + 1).padStart(2, "0")}</span>
                <span className="flex-1 font-serif text-[22px] leading-tight tracking-[-0.01em] sm:text-[26px]">{f.q}</span>
                <span className={`${s.plus} relative h-3.5 w-3.5 shrink-0 self-center text-ink transition-transform duration-200`} aria-hidden>
                  <span className="absolute left-0 top-1/2 h-px w-3.5 bg-current" />
                  <span className="absolute left-1/2 top-0 h-3.5 w-px bg-current" />
                </span>
              </summary>
              <p className="max-w-2xl pb-6 pl-10 text-[15px] leading-relaxed text-ink-2">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
