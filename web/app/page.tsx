import { APP_NAME, ELYSIUM, FEES, LIMITS } from "@called/core";
import { Features } from "@/components/marketing/Features";
import { FAQ } from "@/components/marketing/FAQ";
import { Flywheel } from "@/components/marketing/Flywheel";
import { FooterCTA } from "@/components/marketing/Footer";
import { Hero } from "@/components/marketing/Hero";
import { HowItWorks } from "@/components/marketing/HowItWorks";
import { Leaderboard } from "@/components/marketing/Leaderboard";
import { Markets } from "@/components/marketing/Markets";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { Nav } from "@/components/marketing/Nav";
import { Reserves } from "@/components/marketing/Reserves";
import { SectionHeading } from "@/components/marketing/SectionHeading";
import { Ticker } from "@/components/marketing/Ticker";
import { API_URL, COMPANY_WALLET, getPublicData } from "@/lib/public-data";

// ISR: markets/stats refresh every 30s at the edge; live widgets poll client-side.
export const revalidate = 30;

export default async function HomePage() {
  const data = await getPublicData();
  return (
    <MarketingShell appName={APP_NAME}>
      <Nav appName={APP_NAME} />
      <main>
        <Hero />
        <Ticker markets={data.markets} source={data.marketsSource} />
        <Markets markets={data.markets} source={data.marketsSource} />
        <HowItWorks
          facts={{
            chainName: ELYSIUM.name,
            chainId: ELYSIUM.chainId,
            confirmations: LIMITS.DEPOSIT_CONFIRMATIONS,
            betFeePct: FEES.BET_FEE_BPS / 100,
            cashoutFeePct: FEES.CASHOUT_FEE_BPS / 100,
          }}
        />
        <Features />
        <Flywheel stats={data.stats} paper={data.statsPaper} />
        <Leaderboard rows={data.leaderboard} paper={data.leaderboardPaper} />
        <section id="reserves" className="mx-auto max-w-[1400px] px-5 pb-24 sm:px-8 sm:pb-36">
          <SectionHeading
            index="06"
            eyebrow="Proof of reserves"
            title={
              <>
                Every dollar,
                <br />
                accounted.
              </>
            }
            sub={`${APP_NAME}'s on-chain USDC vs. what we owe users, refreshed live. Read straight from the chain, no trust required.`}
          />
          <div className="mt-14">
            <Reserves
              chain={{ name: ELYSIUM.name, explorerUrl: ELYSIUM.explorerUrl, rpcUrl: ELYSIUM.rpcUrl, usdc: ELYSIUM.usdc }}
              apiUrl={API_URL} wallet={COMPANY_WALLET} initial={data.stats.reserves} liabilitiesPaper={data.statsPaper} />
          </div>
        </section>
        <FAQ />
      </main>
      <FooterCTA />
    </MarketingShell>
  );
}
