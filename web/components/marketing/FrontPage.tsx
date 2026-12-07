import type { BoardMarket } from "./board-types";
import { EnterAppButton } from "./EnterAppButton";
import { TopBoard } from "./LiveBoard";
import s from "./marketing.module.css";
import { LiveDot, WRAP } from "./ui";

/** Hero as a front page: headline story on the left, live "Top of the board" table on the right. */
export function FrontPage({
  markets,
  liveMarkets,
  feePct,
  chainName,
  snapshotAt,
}: {
  markets: BoardMarket[];
  liveMarkets: number;
  feePct: number;
  chainName: string;
  snapshotAt: number;
}) {
  const stats = [
    { k: "Live markets", v: liveMarkets.toLocaleString("en-US"), sub: "open right now" },
    { k: "Settlement", v: <><span className="sm:hidden">HIP-4</span><span className="hidden sm:inline">Hyperliquid</span></>, sub: "HIP-4 outcome markets" },
    { k: "Fee", v: `${feePct}%`, sub: "per bet or cash-out" },
  ];
  return (
    <section aria-labelledby="hero-title" className={WRAP}>
      <div className="grid lg:grid-cols-12">
        {/* lead story */}
        <div className="flex flex-col border-rule-strong pb-10 pt-10 sm:pt-14 lg:col-span-7 lg:border-r lg:pb-12 lg:pr-12">
          <p className={`${s.rise} caps flex items-center gap-2 text-mute`}>
            <span className="text-signal">Lead</span>
            <span className="h-px w-6 bg-rule" />
            <span>Prediction markets<span className="hidden sm:inline">, filled instantly</span></span>
          </p>
          <h1 id="hero-title" className={`${s.rise} mt-6 font-serif text-[76px] leading-[0.86] tracking-display sm:text-[124px] xl:text-[148px]`}>
            Call it.
            <br />
            <em className="italic">Get paid.</em>
          </h1>
          <p className={`${s.rise2} mt-7 max-w-[34rem] text-[17px] leading-relaxed text-ink-2 sm:text-[19px]`}>
            Bet on what happens next. Instant fills, parlays, cash out anytime. Built on {chainName}.
          </p>
          <div className={`${s.rise2} mt-8 flex flex-wrap items-center gap-3`}>
            <EnterAppButton size="lg" />
            <a
              href="#board"
              className="inline-flex h-12 items-center rounded-sm border border-ink px-6 text-[15px] font-semibold transition-colors duration-150 hover:bg-ink hover:text-paper sm:h-14 sm:px-7 sm:text-base"
            >
              View Markets
            </a>
          </div>

          <div aria-hidden className="min-h-10 flex-1" />
          <dl className={`${s.rise3} grid grid-cols-3 border-y border-rule`}>
            {stats.map((x, i) => (
              <div key={x.k} className={`py-4 ${i > 0 ? "border-l border-rule pl-3 sm:pl-5" : "pr-3"}`}>
                <dt className="caps !text-[10px] text-mute">{x.k}</dt>
                <dd className="num mt-1.5 truncate text-[20px] font-medium leading-none tracking-tight text-ink sm:text-[28px]">{x.v}</dd>
                <dd className="mt-1.5 hidden text-[12px] text-mute sm:block">{x.sub}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* top of the board */}
        <aside aria-labelledby="tob" className="border-t border-rule-strong pb-10 pt-4 lg:col-span-5 lg:border-t-0 lg:pb-12 lg:pl-8 lg:pt-10 xl:pl-10">
          <div className="flex items-baseline justify-between border-b border-rule-strong pb-2.5">
            <h2 id="tob" className="font-serif text-[30px] leading-none tracking-[-0.02em]">
              Top of the board
            </h2>
            <LiveDot />
          </div>
          <div className="caps flex justify-between border-b border-rule py-1.5 !text-[10px] text-mute">
            <span>Market · YES chance</span>
            <span>Closes · trade</span>
          </div>
          <TopBoard markets={markets} snapshotAt={snapshotAt} />
          <a href="#board" className="caps mt-1 flex items-center justify-between border-t border-rule-strong pt-3 text-ink transition-colors hover:text-signal">
            See the full board
            <span aria-hidden>→</span>
          </a>
        </aside>
      </div>
    </section>
  );
}
