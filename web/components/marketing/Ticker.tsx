import type { BoardMarket } from "./board-types";
import { pct } from "./format";
import s from "./marketing.module.css";
import { LiveDot } from "./ui";

/** Ticker tape: one slim mono row, CSS-only marquee (pauses on hover). ▲/▼ = which side the market leans. */
export function Ticker({ markets }: { markets: BoardMarket[] }) {
  const items = markets.slice(0, 14);
  if (!items.length) return null;
  const row = (dupe: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={dupe || undefined}>
      {items.map((m) => {
        const up = m.yesPrice >= 0.5;
        return (
          <li key={m.id + (dupe ? "-d" : "")} className="num flex items-center gap-2 whitespace-nowrap border-r border-rule px-5 text-[12px]">
            <span className="max-w-[300px] truncate text-ink-2">{m.question}</span>
            <span className="text-rule">·</span>
            <span className="font-medium text-ink">YES {pct(m.yesPrice)}</span>
            <span className={up ? "text-yes" : "text-no"} aria-label={up ? "leans yes" : "leans no"}>
              {up ? "▲" : "▼"}
            </span>
          </li>
        );
      })}
    </ul>
  );
  return (
    <section aria-label="Live markets ticker" className={`${s.tape} relative flex h-9 items-stretch border-b border-rule-strong bg-paper-2`}>
      <div className="relative z-10 flex shrink-0 items-center border-r border-rule-strong bg-paper px-3 sm:px-4">
        <LiveDot label="Tape" />
      </div>
      <div className="flex min-w-0 flex-1 overflow-hidden">
        <div className={`${s.track} flex animate-marquee items-center`}>
          {row(false)}
          {row(true)}
        </div>
      </div>
    </section>
  );
}
