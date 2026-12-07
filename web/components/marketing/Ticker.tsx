import type { Market } from "@called/core";
import { pct } from "./format";

/** Live ticker strip — server-rendered, CSS marquee (no JS). */
export function Ticker({ markets, source }: { markets: Market[]; source: string }) {
  const items = markets.slice(0, 16);
  const row = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {items.map((m) => {
        const up = m.yesPrice >= 0.5;
        return (
          <li key={m.id + hidden} className="flex items-center gap-3 border-r border-line px-6 py-4 text-sm whitespace-nowrap">
            <span className="text-mute">{m.category}</span>
            <span className="max-w-[340px] truncate text-white">{m.question}</span>
            <span className={`num rounded-md px-2 py-0.5 text-xs font-semibold ${up ? "bg-lime text-ink" : "border border-white/70 text-white"}`}>
              YES {pct(m.yesPrice)}
            </span>
          </li>
        );
      })}
    </ul>
  );
  return (
    <section aria-label="Live markets ticker" className="marquee-pause relative border-y border-line bg-night">
      <div className="absolute left-0 top-0 z-10 flex h-full items-center gap-2 bg-gradient-to-r from-night via-night to-transparent pl-5 pr-10 sm:pl-8">
        <span className="h-2 w-2 animate-pulseDot rounded-full bg-lime" />
        <span className="num text-[11px] font-semibold uppercase tracking-[0.18em] text-lime">Live</span>
      </div>
      <div className="flex overflow-hidden">
        <div className="flex animate-marquee">
          {row(false)}
          {row(true)}
        </div>
      </div>
      <span className="sr-only">Market data source: {source}</span>
    </section>
  );
}
