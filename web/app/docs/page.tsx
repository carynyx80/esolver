import type { Metadata } from "next";
import { APP_NAME, ELYSIUM, FEE_SPLIT_BPS, FEES, LIMITS, MICRO, STAKING_TIERS, STREAK, TOKEN_SYMBOL } from "@called/core";
import { EnterAppButton } from "@/components/marketing/EnterAppButton";
import { SiteFooter } from "@/components/marketing/Footer";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { Masthead } from "@/components/marketing/Masthead";
import { WRAP } from "@/components/marketing/ui";

export const metadata: Metadata = {
  title: `Docs · ${APP_NAME}`,
  description: `How ${APP_NAME} works: instant fills, fees, the ${TOKEN_SYMBOL} flywheel, Hyperliquid HIP-4 settlement, deposits and withdrawals on ${ELYSIUM.name}, paper mode and risks.`,
};

const usd = (micro: number) => "$" + (micro / MICRO).toLocaleString("en-US");
const pct = (bps: number) => `${bps / 100}%`;

const SECTIONS = [
  { id: "how", title: "How it works" },
  { id: "fees", title: "Fees" },
  { id: "flywheel", title: "Token flywheel" },
  { id: "settlement", title: "Settlement source" },
  { id: "wallet", title: "Deposits & withdrawals" },
  { id: "paper", title: "Paper mode" },
  { id: "risks", title: "Risks" },
];

function H2({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="!mt-16 scroll-mt-20 border-t border-rule-strong pt-4 font-serif text-[40px] leading-none tracking-display text-ink first:!mt-0 sm:text-[52px]">
      {children}
    </h2>
  );
}

function Table({ rows, head }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div className="my-6 overflow-x-auto border-y border-rule-strong">
      <table className="w-full text-left text-[14px]">
        <thead className="caps !text-[10px] text-mute">
          <tr className="border-b border-rule">
            {head.map((h, i) => (
              <th key={h || i} scope="col" className="px-3 py-2.5 font-semibold first:pl-0">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-rule first:border-t-0 even:bg-paper-2/60">
              {r.map((c, j) => (
                <td key={j} className={`px-3 py-2.5 align-top first:pl-0 ${j > 0 ? "num text-[13px] text-ink [overflow-wrap:anywhere]" : "text-ink"}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function DocsPage() {
  return (
    <MarketingShell appName={APP_NAME}>
      <Masthead appName={APP_NAME} chainId={ELYSIUM.chainId} chainName={ELYSIUM.name} feePct={FEES.BET_FEE_BPS / 100} onHome={false} />
      <main className={`${WRAP} pb-8`}>
        <header className="grid gap-6 border-b border-rule pb-10 pt-12 sm:pt-16 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <p className="caps text-mute">
              <span className="text-signal">Documentation</span>
              <span className="mx-2 text-rule">/</span>
              The reference edition
            </p>
            <h1 className="mt-5 font-serif text-[60px] leading-[0.9] tracking-display sm:text-[96px] lg:text-[120px]">
              How {APP_NAME} <em className="italic">works.</em>
            </h1>
          </div>
          <p className="max-w-md text-[16px] leading-relaxed text-ink-2 lg:col-span-4">
            Fills, fees, the {TOKEN_SYMBOL} flywheel, settlement, deposits and withdrawals on {ELYSIUM.name}, paper mode and the risks. Plain answers.
          </p>
        </header>

        <div className="grid grid-cols-1 gap-10 pt-10 lg:grid-cols-12 lg:gap-8">
          <nav aria-label="Docs sections" className="lg:sticky lg:top-16 lg:col-span-3 lg:self-start">
            <p className="caps !text-[10px] text-mute">Contents</p>
            <ol className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-rule-strong pt-3 lg:flex-col lg:gap-0 lg:pt-0">
              {SECTIONS.map((s, i) => (
                <li key={s.id} className="lg:border-b lg:border-rule">
                  <a href={`#${s.id}`} className="flex items-baseline gap-3 text-[14px] text-ink-2 transition-colors hover:text-signal lg:py-2.5">
                    <span className="num text-[11px] text-mute">{String(i + 1).padStart(2, "0")}</span>
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="min-w-0 max-w-3xl space-y-5 text-[16.5px] leading-[1.7] text-ink-2 lg:col-span-8 lg:col-start-5 [&_strong]:font-semibold [&_strong]:text-ink">
            <H2 id="how">How it works</H2>
            <p>
              {APP_NAME} is an off-chain prediction-market betting app. You pick <strong>YES</strong> or <strong>NO</strong> on a real-world outcome and
              are filled <strong>instantly</strong> at the quoted price from our house book. There is no order book to fight and no waiting for a
              counterparty.
            </p>
            <ol className="list-decimal space-y-2 pl-6">
              <li>
                <strong>Deposit</strong> USDC on {ELYSIUM.name} to the company wallet. Your balance lives in a double-entry ledger.
              </li>
              <li>
                <strong>Call it.</strong> Request a quote (price includes a {pct(FEES.HALF_SPREAD_BPS)} half-spread around the mid, plus the fee) and
                tap to fill. Every order carries an idempotency key so a retry never double-fills.
              </li>
              <li>
                <strong>Cash out</strong> early at the live bid, or hold to settlement. Winning shares pay $1 each.
              </li>
            </ol>
            <p>
              Behind the scenes the backend nets exposure per market and places IOC hedge orders on Hyperliquid in batches every{" "}
              {LIMITS.HEDGE_BATCH_MS / 1000}s, with max slippage of {pct(LIMITS.HEDGE_MAX_SLIPPAGE_BPS)} and a per-market exposure cap of{" "}
              {usd(LIMITS.MAX_EXPOSURE_PER_MARKET)}.
            </p>
            <p>
              <strong>Parlays</strong> combine {LIMITS.PARLAY_MIN_LEGS}–{LIMITS.PARLAY_MAX_LEGS} legs; the payout is the product of the leg odds minus
              the parlay fee, capped at {usd(LIMITS.PARLAY_MAX_PAYOUT)}. A parlay settles when every leg resolves and is void if any leg is void.{" "}
              <strong>Private bets</strong> hide your wallet and size from the public feed and leaderboard. <strong>Streak jackpot</strong>:{" "}
              {STREAK.LENGTH} correct calls in a row (min {usd(STREAK.MIN_STAKE)} each) win {pct(STREAK.PAYOUT_BPS)} of the jackpot pool.
            </p>

            <H2 id="fees">Fees</H2>
            <Table
              head={["Action", "Fee"]}
              rows={[
                ["Single bet", pct(FEES.BET_FEE_BPS)],
                ["Early cash-out", pct(FEES.CASHOUT_FEE_BPS)],
                ["Parlay", pct(FEES.PARLAY_FEE_BPS)],
                ["Quote half-spread", pct(FEES.HALF_SPREAD_BPS)],
              ]}
            />
            <p>
              Stakes range from {usd(LIMITS.MIN_STAKE)} to {usd(LIMITS.MAX_STAKE)}. Cash-out closes {LIMITS.CASHOUT_CUTOFF_MS / 60000} minutes before a
              market&apos;s close. Staking {TOKEN_SYMBOL} lowers your fees:
            </p>
            <Table
              head={["Tier", `Min ${TOKEN_SYMBOL} staked`, "Fee discount", "Jackpot boost", "Early access"]}
              rows={STAKING_TIERS.map((t) => [t.name, t.minStake.toLocaleString("en-US"), pct(t.feeDiscountBps), pct(t.jackpotBoostBps), t.earlyAccess ? "Yes" : "No"])}
            />

            <H2 id="flywheel">Token flywheel</H2>
            <p>Every fee is booked to the ledger and split immediately:</p>
            <Table
              head={["Bucket", "Share", "What happens"]}
              rows={[
                ["Buyback & burn", pct(FEE_SPLIT_BPS.BURN), `A worker swaps the bucket to ${TOKEN_SYMBOL} on an ${ELYSIUM.name} DEX and sends it to the dead address. Tx hashes are logged to the burn tracker.`],
                ["Jackpot & holders", pct(FEE_SPLIT_BPS.JACKPOT_AND_HOLDERS), "Funds the streak jackpot and staker rewards."],
                ["Operations", pct(FEE_SPLIT_BPS.OPS), "Infrastructure, hedging costs and the team."],
              ]}
            />
            <p>More volume → more fees → more burn and bigger jackpots → more callers. That&apos;s the loop.</p>

            <H2 id="settlement">Settlement source</H2>
            <p>
              Liquidity and results come from <strong>Hyperliquid HIP-4 outcome markets</strong>. Prices on {APP_NAME} track the HIP-4 mid. When the
              source publishes a settlement, a cron job settles every position: a settle fraction of 1 pays YES, 0 pays NO, anything else is treated as
              void and stakes are refunded. {APP_NAME} never decides outcomes itself. Polymarket is planned as a second, read-only source.
            </p>

            <H2 id="wallet">Deposits & withdrawals</H2>
            <Table
              head={["", ""]}
              rows={[
                ["Chain", `${ELYSIUM.name} (chain ID ${ELYSIUM.chainId})`],
                ["Asset", `USDC · ${ELYSIUM.usdc}`],
                ["RPC", ELYSIUM.rpcUrl],
                ["Gas token", ELYSIUM.nativeSymbol],
                ["Confirmations", String(LIMITS.DEPOSIT_CONFIRMATIONS)],
                ["Min withdrawal", usd(LIMITS.WITHDRAW_MIN)],
                ["Daily withdrawal max", usd(LIMITS.WITHDRAW_DAILY_MAX)],
                ["Manual review above", usd(LIMITS.WITHDRAW_ADMIN_APPROVAL_ABOVE)],
              ]}
            />
            <p>
              Connect your wallet and send USDC to the company wallet shown in the app. The backend watches the chain, matches the transfer to you by
              sender address plus an amount nonce, and credits it after {LIMITS.DEPOSIT_CONFIRMATIONS} confirmations. Withdrawals enter a queue; a
              worker signs and sends them from the company wallet. Large withdrawals wait for admin approval, and an operator kill switch can pause
              withdrawals during an incident. Proof of reserves on the homepage compares the wallet&apos;s on-chain balance with total user liabilities.
            </p>

            <H2 id="paper">Paper mode</H2>
            <p>
              With paper mode on, {APP_NAME} uses real market prices but simulated funds: a faucet credits test USDC, fills and hedges are simulated,
              and settlement follows the real source. Nothing touches real money. Figures marked <strong>paper</strong> on the site are demo values.
            </p>

            <H2 id="risks">Risks</H2>
            <ul className="list-disc space-y-2 pl-6">
              <li>You can lose your entire stake. Only bet what you can afford to lose.</li>
              <li>Balances are tracked off-chain by the operator (custodial). Operator, key-management and solvency risk apply. Check proof of reserves.</li>
              <li>Settlement depends on the source (Hyperliquid HIP-4). Source errors, delays or voids flow through to your positions.</li>
              <li>Bridged USDC on {ELYSIUM.name} carries bridge and smart-contract risk.</li>
              <li>{TOKEN_SYMBOL} is volatile and may lose value. Burns do not guarantee price appreciation.</li>
              <li>Prediction markets are restricted in some jurisdictions. You are responsible for complying with your local laws.</li>
              <li>Nothing on this site is financial advice.</li>
            </ul>

            <div className="!mt-16 flex flex-col items-start gap-6 rounded-sm border border-ink bg-card p-6 shadow-hard sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <p className="font-serif text-[36px] leading-none tracking-[-0.02em] text-ink">
                Ready to <em className="italic">call it?</em>
              </p>
              <EnterAppButton size="lg" />
            </div>
          </article>
        </div>
      </main>
      <SiteFooter />
    </MarketingShell>
  );
}
