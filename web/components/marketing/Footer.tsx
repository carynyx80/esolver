import { APP_NAME, ELYSIUM, SOCIALS, TOKEN_SYMBOL } from "@called/core";
import Link from "next/link";
import { EnterAppButton } from "./EnterAppButton";
import { Logo } from "./Logo";

export function FooterCTA() {
  return (
    <section className="relative overflow-hidden border-t border-line">
      <div className="mx-auto max-w-[1400px] px-5 pt-24 sm:px-8 sm:pt-36">
        <p className="num mb-6 flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-mute">
          <span className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-lime" />
          Markets are live
        </p>
        <EnterAppButton
          variant="bare"
          magnetic={false}
          className="group block w-full text-left font-display text-[clamp(72px,19vw,300px)] font-black uppercase leading-[0.82] tracking-display transition-colors duration-500 hover:text-lime focus-visible:text-lime focus-visible:outline-none"
        >
          <span className="block">Enter</span>
          <span className="flex items-center gap-[0.15em]">
            App
            <svg aria-hidden viewBox="0 0 24 24" className="h-[0.6em] w-[0.6em] transition-transform duration-500 group-hover:-rotate-45" fill="none">
              <path d="M4 12h15m0 0-6-6m6 6-6 6" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </EnterAppButton>
      </div>
      <SiteFooter />
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-20 flex max-w-[1400px] flex-col gap-8 border-t border-line px-5 py-10 sm:px-8 md:flex-row md:items-center md:justify-between">
      <div className="flex flex-col gap-3">
        <Logo name={APP_NAME} />
        <p className="max-w-md text-xs leading-relaxed text-mute">
          {APP_NAME} is an off-chain prediction-market app on {ELYSIUM.name}. {TOKEN_SYMBOL} is a utility token. Betting involves risk of loss.
          Not available where prohibited. Nothing here is financial advice.
        </p>
      </div>
      <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-mute">
        <Link href="/#how" className="hover:text-white">
          How it works
        </Link>
        <Link href="/#markets" className="hover:text-white">
          Markets
        </Link>
        <Link href="/#token" className="hover:text-white">
          Token
        </Link>
        <Link href="/docs" className="hover:text-white">
          Docs
        </Link>
        <a
          href={SOCIALS.x}
          target="_blank"
          rel="noreferrer"
          aria-label={`${APP_NAME} on X`}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-line text-white transition-colors hover:border-white"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        </a>
      </nav>
    </footer>
  );
}
