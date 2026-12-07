import Link from "next/link";
import { EnterAppButton } from "./EnterAppButton";
import s from "./marketing.module.css";
import { LiveDot, WRAP } from "./ui";

const LINKS = [
  { href: "/#board", label: "Markets" },
  { href: "/#how", label: "How it works" },
  { href: "/#token", label: "Token" },
  { href: "/#reserves", label: "Reserves" },
  { href: "/docs", label: "Docs" },
];

/**
 * Broadsheet masthead: dateline strip, serif nameplate, ruled nav. Pure server component; the nav row is CSS-sticky.
 */
export function Masthead({
  appName,
  chainId,
  chainName,
  liveMarkets,
  feePct,
  onHome = true,
}: {
  appName: string;
  chainId: number;
  chainName: string;
  liveMarkets?: number;
  feePct: number;
  onHome?: boolean;
}) {
  const now = new Date();
  const date = now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const dayOfYear = Math.floor((Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - Date.UTC(now.getUTCFullYear(), 0, 0)) / 864e5);
  const href = (h: string) => (onHome && h.startsWith("/#") ? h.slice(1) : h);

  return (
    <>
      {/* dateline strip */}
      <div className="border-b border-rule bg-paper">
        <div className={`${WRAP} flex h-8 items-center justify-between gap-4 text-[11px] text-mute`}>
          <p className="caps flex items-center gap-3 truncate !font-medium">
            <span className="text-ink-2">{date}</span>
            <span className="hidden text-rule sm:inline">|</span>
            <span className="hidden sm:inline">{chainName} edition</span>
            <span className="hidden text-rule md:inline">|</span>
            <span className="num hidden md:inline">Chain {chainId}</span>
          </p>
          <p className="flex shrink-0 items-center gap-3">
            {liveMarkets !== undefined && (
              <span className="caps hidden !font-medium sm:inline">
                <span className="num text-ink">{liveMarkets.toLocaleString("en-US")}</span> live markets
              </span>
            )}
            <LiveDot />
          </p>
        </div>
      </div>

      {/* nameplate */}
      <header className="bg-paper">
        <div className={`${WRAP} grid grid-cols-[1fr_auto] items-center gap-4 py-4 sm:py-5 md:grid-cols-[1fr_auto_1fr]`}>
          <div className="hidden text-[12px] leading-snug text-mute md:block">
            <p className="caps !text-[10px]">Vol. I · No. {dayOfYear}</p>
            <p className="mt-1 font-serif text-[17px] italic text-ink-2">Settled by Hyperliquid.</p>
          </div>
          <Link href="/" aria-label={`${appName} home`} className="justify-self-start md:justify-self-center">
            <span className="block whitespace-nowrap font-serif text-[36px] leading-[0.9] tracking-[-0.02em] sm:text-[56px] lg:text-[72px]">{appName}</span>
          </Link>
          <div className="flex items-center justify-end gap-4">
            <p className="caps hidden text-right !text-[10px] !leading-relaxed text-mute lg:block">
              Instant fills
              <br />
              Cash out anytime
            </p>
            <EnterAppButton size="md" className="hidden sm:inline-flex" />
            <EnterAppButton size="sm" className="sm:hidden" />
          </div>
        </div>
      </header>

      {/* ruled nav (sticky) */}
      <nav aria-label="Main" className="sticky top-0 z-40 bg-paper">
        <div className={WRAP}>
          <div className="h-[3px] bg-ink" />
          <div className="mt-[2px] h-px bg-ink" />
          <div className="flex h-11 items-center justify-between gap-6 border-b border-rule">
            <ul className={`${s.rail} -mx-1 flex items-center overflow-x-auto`}>
              {LINKS.map((l) => (
                <li key={l.href} className="shrink-0">
                  <a href={href(l.href)} className="caps block px-2.5 py-2 !text-[11.5px] text-ink-2 transition-colors duration-150 hover:text-signal sm:px-3.5">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
            <p className="num hidden shrink-0 items-center gap-4 text-[12px] text-mute lg:flex">
              <span>
                Fee <span className="text-ink">{feePct}%</span>
              </span>
              <span className="text-rule">|</span>
              <span>
                Source <span className="text-ink">HIP-4</span>
              </span>
            </p>
          </div>
        </div>
      </nav>
    </>
  );
}
