"use client";
import { m, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";

export interface HowFacts { chainName: string; chainId: number; confirmations: number; betFeePct: number; cashoutFeePct: number }

const steps = (f: HowFacts) => [
  {
    n: "01",
    title: "Deposit",
    body: `Send USDC on ${f.chainName} (chain ${f.chainId}). Credited after ${f.confirmations} confirmations — balances live in a double-entry ledger you can audit.`,
  },
  {
    n: "02",
    title: "Call it",
    body: `Tap YES or NO. You're filled instantly at the quoted price from the house book — spread and ${f.betFeePct}% fee shown up front. Stack 2–5 legs into a parlay.`,
  },
  {
    n: "03",
    title: "Cash out",
    body: "Sell back at the live price any time up to 30 minutes before close — or ride it to settlement. Winners withdraw USDC straight to their wallet.",
  },
];

export function HowItWorks({ facts }: { facts: HowFacts }) {
  const STEPS = steps(facts);
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [active, setActive] = useState(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => setActive(Math.min(2, Math.max(0, Math.floor(v * 3)))));
  const bar = useTransform(scrollYProgress, [0, 1], ["0%", "100%"]);

  return (
    <section id="how" ref={ref} className="relative h-[300svh] scroll-mt-0" aria-label="How it works">
      <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden">
        <div className="mx-auto grid w-full max-w-[1400px] items-center gap-6 px-5 pt-16 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div>
            <p className="num mb-4 flex items-center gap-3 text-xs uppercase tracking-[0.2em] text-mute sm:mb-6">
              <span className="text-white">02</span>
              <span className="h-px w-8 bg-line" />
              How it works
            </p>
            <ol className="flex flex-col">
              {STEPS.map((s, i) => (
                <li key={s.n} className="border-t border-line py-3 sm:py-6">
                  <div className={`flex items-baseline gap-4 transition-colors duration-500 ${i === active ? "text-white" : "text-white/20"}`}>
                    <span className="num text-sm">{s.n}</span>
                    <h3 className="font-display text-[clamp(36px,7vw,96px)] font-black uppercase leading-[0.9] tracking-display">{s.title}</h3>
                  </div>
                  <div
                    className="grid transition-[grid-template-rows,opacity] duration-500 ease-out"
                    style={{ gridTemplateRows: i === active ? "1fr" : "0fr", opacity: i === active ? 1 : 0 }}
                  >
                    <p className="overflow-hidden pl-9 text-sm leading-relaxed text-mute sm:max-w-md sm:text-base">
                      <span className="block pt-2 sm:pt-3">{s.body}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-2 h-px w-full bg-line">
              <m.div className="h-px bg-lime" style={{ width: bar }} />
            </div>
          </div>
          <div className="flex justify-center lg:justify-end">
            <Phone active={active} facts={facts} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Phone({ active, facts }: { active: number; facts: HowFacts }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.75);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.height / 620));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={wrap} className="relative h-[min(46svh,600px)] w-auto shrink-0 sm:h-[min(56svh,600px)]" style={{ aspectRatio: "300/620" }}>
      {/* the phone is laid out at a fixed 300x620 and scaled to fit, so its content never reflows */}
      <div
        className="absolute left-0 top-0 h-[620px] w-[300px] origin-top-left rounded-[44px] border border-white/15 bg-night p-2.5 shadow-[0_40px_120px_-20px_rgba(212,255,58,.15)]"
        style={{ transform: `scale(${scale})` }}
      >
        <div className="relative h-full w-full overflow-hidden rounded-[36px] bg-ink">
          <div className="absolute left-1/2 top-2.5 z-20 h-5 w-20 -translate-x-1/2 rounded-full bg-night" />
          <div className="num absolute inset-x-0 top-0 z-10 flex justify-between px-6 pt-3 text-[10px] text-mute">
            <span>9:41</span>
            <span>●●●</span>
          </div>
          {[DepositScreen, CallScreen, CashoutScreen].map((S, i) => (
            <div
              key={i}
              className="phone-screen absolute inset-0 px-4 pb-5 pt-12"
              style={{ opacity: active === i ? 1 : 0, transform: active === i ? "none" : `translateY(${i < active ? -24 : 24}px) scale(.97)` }}
              aria-hidden={active !== i}
            >
              <S on={active === i} f={facts} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ScreenHeader({ title }: { title: string }) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <span className="font-display text-lg font-black tracking-display">{title}</span>
      <span className="h-6 w-6 rounded-full border border-line" />
    </div>
  );
}

function DepositScreen({ on, f }: { on: boolean; f: HowFacts }) {
  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Wallet" />
      <div className="rounded-2xl border border-line bg-night p-4">
        <p className="text-[11px] text-mute">Available</p>
        <p className="num mt-1 text-3xl font-semibold">
          <span className={on ? "phone-count" : ""} key={String(on)}>
            $250.00
          </span>
        </p>
        <p className="num mt-1 text-[11px] text-lime">+250.00 USDC</p>
      </div>
      <div className="mt-3 rounded-2xl border border-line bg-night p-4">
        <p className="text-[11px] text-mute">Deposit · {f.chainName}</p>
        <div className="mt-3 flex gap-1.5">
          {Array.from({ length: f.confirmations }).map((_, i) => (
            <span
              key={i + String(on)}
              className="h-1.5 flex-1 rounded-full bg-line"
              style={on ? { animation: `phoneFill .3s ease-out ${0.2 + i * 0.22}s forwards` } : undefined}
            />
          ))}
        </div>
        <p className="num mt-2 text-[10px] text-mute">{f.confirmations}/{f.confirmations} confirmations</p>
      </div>
      <div className="mt-auto flex h-11 items-center justify-center rounded-xl bg-lime text-sm font-semibold text-ink">Deposit USDC</div>
    </div>
  );
}

function CallScreen({ on, f }: { on: boolean; f: HowFacts }) {
  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Markets" />
      <div className="rounded-2xl border border-line bg-night p-4">
        <p className="text-[10px] uppercase tracking-wider text-mute">Crypto · 2d</p>
        <p className="mt-2 text-[15px] font-semibold leading-snug">BTC above $100k on Dec 31?</p>
        <p className="num mt-4 text-3xl font-semibold">62%</p>
        <div className="mt-2 h-1 rounded-full bg-line">
          <div className="h-full w-[62%] rounded-full bg-lime" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div key={String(on)} className={`num flex h-10 items-center justify-center rounded-lg bg-lime text-xs font-semibold text-ink ${on ? "phone-tap" : ""}`}>
            YES 63¢
          </div>
          <div className="num flex h-10 items-center justify-center rounded-lg border border-white/70 text-xs font-semibold">NO 39¢</div>
        </div>
      </div>
      <div className="mt-3 flex gap-1.5">
        {["$5", "$10", "$25", "…"].map((a, i) => (
          <span key={a} className={`num flex-1 rounded-lg border py-2 text-center text-[11px] ${i === 2 ? "border-white text-white" : "border-line text-mute"}`}>
            {a}
          </span>
        ))}
      </div>
      <div
        key={"toast" + String(on)}
        className="mt-auto rounded-xl border border-lime/40 bg-lime/10 p-3"
        style={on ? { animation: "phoneToast .5s cubic-bezier(.16,1,.3,1) .9s both" } : { opacity: 0 }}
      >
        <p className="text-xs font-semibold text-lime">✓ Filled instantly</p>
        <p className="num mt-0.5 text-[11px] text-mute">YES · $25 @ 0.63 · pays $39.09</p>
      </div>
    </div>
  );
}

function CashoutScreen({ on, f }: { on: boolean; f: HowFacts }) {
  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="My bets" />
      <div className="rounded-2xl border border-line bg-night p-4">
        <div className="flex items-center justify-between">
          <span className="num rounded bg-lime px-1.5 py-0.5 text-[10px] font-semibold text-ink">YES</span>
          <span className="num text-[11px] text-lime">+64.8%</span>
        </div>
        <p className="mt-2 text-[14px] font-semibold leading-snug">BTC above $100k on Dec 31?</p>
        <svg viewBox="0 0 200 70" className="mt-3 h-20 w-full" aria-hidden>
          <path d="M0 60 L20 55 L40 58 L60 46 L80 48 L100 36 L120 40 L140 26 L160 22 L180 14 L200 8" fill="none" stroke="#1F1F1F" strokeWidth="2" />
          <path
            key={String(on)}
            d="M0 60 L20 55 L40 58 L60 46 L80 48 L100 36 L120 40 L140 26 L160 22 L180 14 L200 8"
            fill="none"
            stroke="#D4FF3A"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeDasharray="260"
            strokeDashoffset={on ? undefined : 260}
            style={on ? { animation: "phoneDraw 1.4s cubic-bezier(.65,0,.35,1) .15s both" } : undefined}
          />
        </svg>
        <div className="num mt-2 flex justify-between text-[11px] text-mute">
          <span>Stake $25.00</span>
          <span className="text-white">Value $41.20</span>
        </div>
      </div>
      <div className="mt-3 rounded-2xl border border-line bg-night p-3 text-[11px] text-mute">
        Cash-out fee {f.cashoutFeePct}% · available until 30m before close
      </div>
      <div className={`mt-auto flex h-11 items-center justify-center rounded-xl bg-lime text-sm font-semibold text-ink ${on ? "phone-pulse" : ""}`}>
        Cash out $41.20
      </div>
    </div>
  );
}
