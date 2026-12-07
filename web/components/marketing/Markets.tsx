import type { Market } from "@called/core";
import { EnterAppButton } from "./EnterAppButton";
import { cents, pct, timeLeft } from "./format";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

const SOURCE_LABEL: Record<string, string> = {
  api: "Live from the order book",
  hyperliquid: "Live prices from Hyperliquid HIP-4",
  paper: "Paper demo markets",
  sample: "Sample markets (source unavailable)",
};

export function Markets({ markets, source }: { markets: Market[]; source: string }) {
  const shown = markets.slice(0, 6);
  return (
    <section id="markets" className="mx-auto max-w-[1400px] scroll-mt-20 px-5 py-24 sm:px-8 sm:py-36">
      <SectionHeading
        index="01"
        eyebrow="Markets"
        title={
          <>
            What happens
            <br />
            next?
          </>
        }
        sub={
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-lime" />
            {SOURCE_LABEL[source] ?? source}. Crypto, sports, macro — pick a side.
          </span>
        }
      />
      <ul className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((m, i) => (
          <Reveal as="li" key={m.id} delay={(i % 3) * 0.06}>
            <article className="group flex h-full flex-col justify-between gap-8 rounded-3xl border border-line bg-night p-6 transition-colors duration-300 hover:border-white/30">
              <div>
                <div className="flex items-center justify-between text-xs text-mute">
                  <span className="rounded-full border border-line px-2.5 py-1">{m.category}</span>
                  <span className="num">closes {timeLeft(m.closesAt)}</span>
                </div>
                <h3 className="mt-5 text-balance text-xl font-semibold leading-snug">{m.question}</h3>
              </div>
              <div>
                <div className="flex items-end justify-between">
                  <span className="num text-5xl font-semibold tracking-tight">{pct(m.yesPrice)}</span>
                  <span className="pb-1.5 text-xs uppercase tracking-[0.14em] text-mute">chance</span>
                </div>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-lime" style={{ width: pct(m.yesPrice) }} />
                </div>
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <EnterAppButton
                    variant="bare"
                    magnetic={false}
                    className="num flex h-12 items-center justify-between rounded-xl bg-lime px-4 text-sm font-semibold text-ink transition-transform active:scale-[.97]"
                  >
                    <span>YES</span>
                    <span>{cents(m.yesPrice)}</span>
                  </EnterAppButton>
                  <EnterAppButton
                    variant="bare"
                    magnetic={false}
                    className="num flex h-12 items-center justify-between rounded-xl border border-white/70 px-4 text-sm font-semibold text-white transition-[transform,background-color] hover:bg-white/5 active:scale-[.97]"
                  >
                    <span>NO</span>
                    <span>{cents(1 - m.yesPrice)}</span>
                  </EnterAppButton>
                </div>
              </div>
            </article>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}
