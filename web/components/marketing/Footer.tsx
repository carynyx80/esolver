import { APP_NAME, ELYSIUM, SOCIALS, TOKEN_SYMBOL } from "@called/core";
import Link from "next/link";
import { EnterAppButton } from "./EnterAppButton";
import { LiveDot, WRAP, XIcon } from "./ui";

/** Closing CTA: a big serif "Enter the floor" line that opens the cinematic. */
export function FooterCTA() {
  return (
    <section aria-label="Enter the app" className={`${WRAP} pt-24 sm:pt-32`}>
      <div className="h-[3px] bg-ink" />
      <div className="mt-[2px] h-px bg-ink" />
      <div className="flex items-center justify-between py-3">
        <LiveDot label="Markets are open" />
        <p className="caps hidden text-mute sm:block">Settled by Hyperliquid · Built on {ELYSIUM.name}</p>
      </div>
      <EnterAppButton
        variant="bare"
        className="group flex w-full items-end justify-between gap-6 border-y border-rule py-6 text-left transition-colors duration-200 hover:text-signal sm:py-10"
      >
        <span className="font-serif text-[64px] leading-[0.88] tracking-display sm:text-[120px] lg:text-[168px]">
          Enter the <em className="italic">floor.</em>
        </span>
        <span className="mb-2 flex h-14 w-14 shrink-0 items-center justify-center rounded-sm bg-signal text-white shadow-hard transition-[transform,box-shadow] duration-150 group-hover:translate-x-px group-hover:translate-y-px group-hover:shadow-hard-sm sm:mb-5 sm:h-20 sm:w-20">
          <svg aria-hidden viewBox="0 0 16 16" className="h-6 w-6 sm:h-8 sm:w-8" fill="none">
            <path d="M2.5 8h11m0 0L9 3.5M13.5 8 9 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
          </svg>
        </span>
      </EnterAppButton>
    </section>
  );
}

const LINKS = [
  { href: "/#board", label: "Markets" },
  { href: "/#how", label: "How it works" },
  { href: "/#token", label: "Token" },
  { href: "/#reserves", label: "Proof of reserves" },
  { href: "/docs", label: "Docs" },
];

export function SiteFooter() {
  return (
    <footer className={`${WRAP} pb-10 pt-12`}>
      <div className="grid gap-8 border-b border-rule pb-10 md:grid-cols-12">
        <div className="md:col-span-5">
          <p className="font-serif text-[36px] leading-none sm:text-[44px] tracking-[-0.02em]">{APP_NAME}</p>
          <p className="mt-3 max-w-xs text-[14px] leading-relaxed text-ink-2">
            Instant-fill prediction markets on {ELYSIUM.name}. Fees burn {TOKEN_SYMBOL}.
          </p>
        </div>
        <nav aria-label="Footer" className="md:col-span-4">
          <p className="caps !text-[10px] text-mute">Sections</p>
          <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-[14px] text-ink-2 transition-colors hover:text-signal">
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="md:col-span-3">
          <p className="caps !text-[10px] text-mute">Follow</p>
          <a
            href={SOCIALS.x}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex items-center gap-2 rounded-sm border border-ink px-3 py-2 text-[13px] font-semibold transition-colors hover:bg-ink hover:text-paper"
          >
            <XIcon /> {APP_NAME} on X
          </a>
          <p className="num mt-4 text-[11.5px] text-mute">
            {ELYSIUM.name} · chain {ELYSIUM.chainId}
          </p>
        </div>
      </div>
      <p className="mt-6 max-w-4xl text-[11.5px] leading-relaxed text-mute">
        © {new Date().getFullYear()} {APP_NAME}. Prediction markets involve risk: you can lose your entire stake. Balances are held off-chain by the
        operator. Not available where prohibited. Nothing here is financial advice. Figures marked “Paper” are demo values.
      </p>
    </footer>
  );
}
