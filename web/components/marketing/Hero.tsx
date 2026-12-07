import { ELYSIUM, FEES } from "@called/core";
import { EnterAppButton } from "./EnterAppButton";
import { HeroField } from "./HeroField";
import { Magnetic } from "./Magnetic";

export function Hero() {
  return (
    <section className="relative isolate flex min-h-[100svh] flex-col overflow-hidden pt-16">
      <HeroField />
      {/* legibility vignette */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-0 bg-[radial-gradient(ellipse_at_20%_70%,#000_25%,rgba(0,0,0,.7)_55%,transparent_80%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />

      <div className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 flex-col justify-end px-5 pb-10 sm:px-8 sm:pb-14">
        <div className="hero-in mb-6 inline-flex w-fit items-center gap-2 rounded-full border border-line bg-night/80 px-3 py-1.5 text-xs text-mute backdrop-blur [animation-delay:.05s]">
          <span className="h-1.5 w-1.5 animate-pulseDot rounded-full bg-lime" />
          Live on {ELYSIUM.name} · Hyperliquid HIP-4 liquidity
        </div>

        <h1 className="font-display font-black uppercase leading-[0.84] tracking-[-0.045em] text-[clamp(64px,15.5vw,232px)]">
          <span className="block overflow-hidden pb-[0.04em]">
            <span className="hero-line block [animation-delay:.08s]">Call it.</span>
          </span>
          <span className="block overflow-hidden pb-[0.04em]">
            <span className="hero-line block [animation-delay:.18s]">
              Get paid<span className="text-lime">.</span>
            </span>
          </span>
        </h1>

        <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <p className="hero-in max-w-[520px] text-balance text-lg leading-relaxed text-mute sm:text-xl [animation-delay:.3s]">
            <span className="text-white">Bet on what happens next.</span> Instant fills, parlays, cash out anytime. Built on {ELYSIUM.name}.
          </p>
          <div className="hero-in flex flex-wrap items-center gap-3 [animation-delay:.4s]">
            <EnterAppButton size="lg" />
            <Magnetic>
              <a
                href="#markets"
                className="inline-flex h-14 items-center rounded-full border border-white/25 px-8 text-base font-semibold text-white transition-colors hover:border-white sm:h-16 sm:px-10 sm:text-lg"
              >
                View Markets
              </a>
            </Magnetic>
          </div>
        </div>

        <dl className="hero-in mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4 [animation-delay:.5s]">
          {[
            ["Bet fee", `${FEES.BET_FEE_BPS / 100}%`],
            ["Fill time", "<1s"],
            ["Parlay legs", "2–5"],
            ["Chain ID", String(ELYSIUM.chainId)],
          ].map(([k, v]) => (
            <div key={k} className="bg-ink/90 px-5 py-4 backdrop-blur">
              <dt className="text-xs uppercase tracking-[0.14em] text-mute">{k}</dt>
              <dd className="num mt-1 text-xl font-semibold sm:text-2xl">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
