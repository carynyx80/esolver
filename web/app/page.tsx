import { APP_NAME, ELYSIUM, FEES, LIMITS } from "@called/core";
import { toBoard } from "@/components/marketing/board-types";
import { FAQ } from "@/components/marketing/FAQ";
import { Features } from "@/components/marketing/Features";
import { Flywheel } from "@/components/marketing/Flywheel";
import { FooterCTA, SiteFooter } from "@/components/marketing/Footer";
import { FrontPage } from "@/components/marketing/FrontPage";
import { HowItWorks } from "@/components/marketing/HowItWorks";
import { Leaderboard } from "@/components/marketing/Leaderboard";
import { Board } from "@/components/marketing/LiveBoard";
import { MarketingShell } from "@/components/marketing/MarketingShell";
import { Masthead } from "@/components/marketing/Masthead";
import { Reserves } from "@/components/marketing/Reserves";
import { Ticker } from "@/components/marketing/Ticker";
import { SectionHead, WRAP } from "@/components/marketing/ui";
import { API_URL, COMPANY_WALLET, getPublicData } from "@/lib/public-data";

// ISR: markets/stats refresh every 30s at the edge; countdowns and the reserve read are live client-side.
export const revalidate = 30;

const SOURCE_LABEL = { api: "Resolved Markets API", hyperliquid: "Hyperliquid HIP-4", paper: "Paper source", sample: "Sample data" } as const;

export default async function HomePage() {
  const data = await getPublicData();
  const markets = data.markets.map(toBoard);
  const snapshotAt = Date.parse(data.fetchedAt);
  const feePct = FEES.BET_FEE_BPS / 100;
  const live = Math.max(data.marketsTotal, markets.length);

  return (
    <MarketingShell appName={APP_NAME}>
      <Masthead appName={APP_NAME} chainId={ELYSIUM.chainId} chainName={ELYSIUM.name} liveMarkets={live} feePct={feePct} />
      <div className={WRAP}>
        <Ticker markets={markets} />
      </div>
      <main>
        <FrontPage markets={markets.slice(0, 6)} liveMarkets={live} feePct={feePct} chainName={ELYSIUM.name} snapshotAt={snapshotAt} />

        <section id="board" aria-labelledby="board-title" className={`${WRAP} scroll-mt-16 pt-16 sm:pt-24`}>
          <SectionHead
            id="board-title"
            folio="01"
            kicker="Markets"
            title={
              <>
                The <em className="italic">board.</em>
              </>
            }
            deck={`Live prices from ${SOURCE_LABEL[data.marketsSource]}. Tap a price to open the ticket. Every market settles from the source's official result.`}
          />
          <div className="mt-10">
            <Board markets={markets} snapshotAt={snapshotAt} source={SOURCE_LABEL[data.marketsSource]} />
          </div>
        </section>

        <HowItWorks
          facts={{
            chainName: ELYSIUM.name,
            chainId: ELYSIUM.chainId,
            confirmations: LIMITS.DEPOSIT_CONFIRMATIONS,
            betFeePct: feePct,
            cashoutFeePct: FEES.CASHOUT_FEE_BPS / 100,
          }}
        />
        <Features />
        <Flywheel stats={data.stats} paper={data.statsPaper} />

        <div className={`${WRAP} grid gap-16 pt-20 sm:pt-28 lg:grid-cols-12 lg:gap-0`}>
          <div className="lg:col-span-7 lg:border-r lg:border-rule lg:pr-10">
            <Leaderboard rows={data.leaderboard} paper={data.leaderboardPaper} />
          </div>
          <section id="reserves" aria-labelledby="reserves-title" className="scroll-mt-16 lg:col-span-5 lg:pl-10">
            <SectionHead
              compact
              id="reserves-title"
              folio="06"
              kicker="Proof of reserves"
              title={
                <>
                  Every dollar, <em className="italic">accounted.</em>
                </>
              }
              deck={`On-chain USDC in the company wallet vs. what ${APP_NAME} owes users, read straight from ${ELYSIUM.name}.`}
            />
            <div className="mt-8">
              <Reserves
                chain={{ name: ELYSIUM.name, explorerUrl: ELYSIUM.explorerUrl, rpcUrl: ELYSIUM.rpcUrl, usdc: ELYSIUM.usdc }}
                apiUrl={API_URL}
                wallet={COMPANY_WALLET}
                initial={data.stats.reserves}
                liabilitiesPaper={data.statsPaper}
              />
            </div>
          </section>
        </div>

        <FAQ />
      </main>
      <FooterCTA />
      <SiteFooter />
    </MarketingShell>
  );
}
