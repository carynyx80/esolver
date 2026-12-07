"use client";
/**
 * Enter App cinematic, "Trading Floor" edition (~2.2s), paper and ink:
 *  0.00–0.60  paper; a single ink rule draws across the centre (synth riser)
 *  0.60–0.76  the rule splits and closes into a YES/NO coin
 *  0.70–1.60  coin flips 3× in CSS 3D, lands on YES → bass hit + brief green/signal flash
 *  1.62–2.12  coin breaks into small squares that snap onto a ruled dashboard grid
 *  1.92–2.20  grid fades in → onDone (router.push('/app'))
 * Reduced motion: 300ms fade, no sound. Skip / Esc ends immediately. Mute is remembered (called:muted).
 */
import { useEffect, useRef, useState } from "react";
import { isMuted, onMutedChange, playCinematic, setMuted, type Cue } from "@/lib/sound/synth";

const TOTAL = 2200;
const HIT = 1600;
const BURST = 1620;

const INK = "#121212";
const YES = "#0B7A4B";
const SIGNAL = "#FF4D00";

export default function EnterApp({ appName, reduced, onDone }: { appName: string; reduced: boolean; onDone: () => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const cueRef = useRef<Cue | null>(null);
  const doneRef = useRef(false);
  const [muted, setMutedState] = useState(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onDone();
  };

  const skip = () => {
    cueRef.current?.stop();
    finish();
  };

  useEffect(() => {
    setMutedState(isMuted());
    return onMutedChange(setMutedState);
  }, []);

  // reduced motion: simple 300ms fade
  useEffect(() => {
    if (!reduced) return;
    const a = rootRef.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease-out", fill: "forwards" });
    const t = window.setTimeout(finish, 300);
    return () => {
      a?.cancel();
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  // full cinematic
  useEffect(() => {
    if (reduced) return;
    cueRef.current = playCinematic({ riserEnd: 1.55, hitAt: HIT / 1000 });
    const vib = window.setTimeout(() => {
      try {
        navigator.vibrate?.(30);
      } catch {
        /* ignore */
      }
    }, HIT);
    const end = window.setTimeout(finish, TOTAL);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") skip();
    };
    window.addEventListener("keydown", onKey);

    // squares → ruled grid
    let raf = 0;
    const startBurst = window.setTimeout(() => {
      const cv = canvasRef.current;
      const grid = gridRef.current;
      if (!cv || !grid) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = window.innerWidth;
      const H = window.innerHeight;
      cv.width = W * dpr;
      cv.height = H * dpr;
      const g = cv.getContext("2d");
      if (!g) return;
      g.scale(dpr, dpr);

      // targets: corners and edge points of every ruled cell, snapped to whole pixels
      const rects = Array.from(grid.querySelectorAll<HTMLElement>("[data-cell]")).map((c) => c.getBoundingClientRect());
      const targets: { x: number; y: number }[] = [];
      for (const r of rects) {
        targets.push({ x: r.left, y: r.top }, { x: r.right, y: r.top }, { x: r.left, y: r.bottom }, { x: r.right, y: r.bottom });
        const nx = Math.max(1, Math.round(r.width / 56));
        for (let k = 1; k < nx; k++) targets.push({ x: r.left + (r.width * k) / nx, y: r.top }, { x: r.left + (r.width * k) / nx, y: r.bottom });
      }
      const N = Math.min(targets.length, W < 640 ? 120 : 200);
      const cx = W / 2;
      const cy = H / 2;
      const coin = Math.min(W * 0.36, 160) / 2;
      const ps = Array.from({ length: N }, (_, i) => {
        const t = targets[Math.floor((i / N) * targets.length)]!;
        const a = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * coin; // start inside the coin disc
        const sx = cx + Math.cos(a) * rr;
        const sy = cy + Math.sin(a) * rr;
        const out = 30 + Math.random() * 90;
        const roll = Math.random();
        return {
          sx,
          sy,
          ex: sx + Math.cos(a) * out,
          ey: sy + Math.sin(a) * out,
          tx: Math.round(t.x),
          ty: Math.round(t.y),
          s: 3 + Math.round(Math.random() * 3),
          c: roll < 0.68 ? INK : roll < 0.92 ? YES : SIGNAL,
          d: Math.random() * 80,
        };
      });
      const t0 = performance.now();
      const EXPLODE = 150;
      const SNAP = 330;
      const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
      const easeSnap = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)); // expo-out: fast, then locks in
      const tick = (now: number) => {
        const el = now - t0;
        g.clearRect(0, 0, W, H);
        const fade = el > 380 ? Math.max(0, 1 - (el - 380) / 160) : 1;
        g.globalAlpha = fade;
        for (const p of ps) {
          let x: number;
          let y: number;
          if (el < EXPLODE) {
            const k = easeOut(el / EXPLODE);
            x = p.sx + (p.ex - p.sx) * k;
            y = p.sy + (p.ey - p.sy) * k;
          } else {
            const k = easeSnap(Math.max(0, Math.min(1, (el - EXPLODE - p.d) / SNAP)));
            x = p.ex + (p.tx - p.ex) * k;
            y = p.ey + (p.ty - p.ey) * k;
          }
          g.fillStyle = p.c;
          g.fillRect(Math.round(x - p.s / 2), Math.round(y - p.s / 2), p.s, p.s);
        }
        if (el < 560) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, BURST);

    return () => {
      window.clearTimeout(vib);
      window.clearTimeout(end);
      window.clearTimeout(startBurst);
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(raf);
      cueRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  if (reduced) {
    return <div ref={rootRef} className="fixed inset-0 z-[100] bg-paper" style={{ opacity: 0 }} role="status" aria-label={`Entering ${appName}`} />;
  }

  return (
    <div ref={rootRef} className="fixed inset-0 z-[100] overflow-hidden bg-paper text-ink" role="status" aria-label={`Entering ${appName}`}>
      <style>{CSS}</style>

      {/* ruled dashboard grid the squares land on (fades in last) */}
      <div ref={gridRef} className="ea-grid absolute inset-0 flex flex-col p-3 sm:p-6">
        <div data-cell className="flex h-12 shrink-0 items-center justify-between border border-ink bg-card px-4">
          <span className="font-serif text-[22px] leading-none">{appName}</span>
          <span className="h-6 w-20 rounded-sm bg-signal" />
        </div>
        <div className="mt-3 flex min-h-0 flex-1 gap-3">
          <div data-cell className="hidden w-48 shrink-0 border border-rule bg-card p-4 sm:block">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="mb-4 h-2 bg-paper-3" style={{ width: `${55 + ((i * 17) % 40)}%` }} />
            ))}
          </div>
          <div className="grid flex-1 grid-cols-2 grid-rows-3 gap-3 sm:grid-cols-3 sm:grid-rows-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} data-cell className="flex flex-col justify-between border border-rule bg-card p-3 sm:p-4">
                <div>
                  <div className="h-2 w-4/5 bg-paper-3" />
                  <div className="mt-2 h-2 w-1/2 bg-paper-3" />
                </div>
                <div>
                  <div className="mb-3 h-[5px] bg-paper-3">
                    <div className="h-full bg-yes" style={{ width: `${30 + ((i * 23) % 50)}%` }} />
                  </div>
                  <div className="flex gap-1.5">
                    <div className="h-7 flex-1 rounded-sm bg-yes-soft" />
                    <div className="h-7 flex-1 rounded-sm bg-no-soft" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* rule */}
      <div className="ea-rule absolute left-1/2 top-1/2 h-[2px] w-[64vw] bg-ink" />

      {/* coin */}
      <div className="ea-stage absolute left-1/2 top-1/2">
        <div className="ea-pop">
          <div className="ea-coin">
            {[-2, -1, 0, 1, 2].map((z) => (
              <div key={z} className="ea-edge" style={{ transform: `translateZ(${z}px)` }} />
            ))}
            <div className="ea-face ea-yes">
              <span className="font-serif text-[40px] italic leading-none sm:text-[52px]">Yes</span>
            </div>
            <div className="ea-face ea-no">
              <span className="font-serif text-[40px] italic leading-none sm:text-[52px]">No</span>
            </div>
          </div>
        </div>
        <div className="ea-ring" />
      </div>

      {/* flash */}
      <div className="ea-flash pointer-events-none absolute inset-0 bg-yes" />

      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* chrome */}
      <p className="ea-cap caps absolute bottom-6 left-1/2 hidden sm:block -translate-x-1/2 whitespace-nowrap text-mute">Opening the board</p>
      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2 sm:bottom-5 sm:right-6">
        <button
          type="button"
          onClick={() => setMuted(!muted)}
          className="caps h-8 rounded-sm border border-rule bg-paper px-3 !text-[10.5px] text-ink-2 transition-colors hover:border-ink hover:text-ink"
          aria-pressed={muted}
          aria-label={muted ? "Unmute sound" : "Mute sound"}
        >
          {muted ? "Sound off" : "Sound on"}
        </button>
        <button
          type="button"
          onClick={skip}
          className="caps h-8 rounded-sm border border-ink bg-paper px-3 !text-[10.5px] text-ink transition-colors hover:bg-ink hover:text-paper"
        >
          Skip →
        </button>
      </div>
    </div>
  );
}

const CSS = `
.ea-rule{transform-origin:center;transform:translate(-50%,-50%) scaleX(0);
  animation:ea-draw .5s cubic-bezier(.65,0,.35,1) .1s forwards, ea-close .16s cubic-bezier(.7,0,.84,0) .6s forwards}
@keyframes ea-draw{from{transform:translate(-50%,-50%) scaleX(0)}to{transform:translate(-50%,-50%) scaleX(1)}}
@keyframes ea-close{from{transform:translate(-50%,-50%) scaleX(1)}to{transform:translate(-50%,-50%) scaleX(0) scaleY(3);opacity:0}}
.ea-stage{transform:translate(-50%,-50%);perspective:900px}
.ea-pop{opacity:0;animation:ea-in .18s cubic-bezier(.2,.8,.2,1) .62s forwards, ea-land .2s ease-out 1.6s, ea-out .08s ease-in 1.62s forwards}
@keyframes ea-in{from{opacity:0;transform:scale(.08)}to{opacity:1;transform:scale(1)}}
@keyframes ea-land{0%{transform:scale(1.12)}100%{transform:scale(1)}}
@keyframes ea-out{to{opacity:0;transform:scale(1.04)}}
.ea-coin{position:relative;width:min(36vw,160px);height:min(36vw,160px);transform-style:preserve-3d;
  animation:ea-flip .9s cubic-bezier(.3,.55,.2,1) .7s both}
@keyframes ea-flip{from{transform:rotateY(0) rotateX(14deg)}to{transform:rotateY(1080deg) rotateX(0)}}
.ea-edge{position:absolute;inset:0;border-radius:9999px;background:#121212}
.ea-face{position:absolute;inset:0;border-radius:9999px;display:flex;align-items:center;justify-content:center;color:#F4F1E9;
  backface-visibility:hidden;-webkit-backface-visibility:hidden}
.ea-face::after{content:"";position:absolute;inset:7px;border-radius:9999px;border:1px solid rgba(244,241,233,.45)}
.ea-yes{background:#0B7A4B;transform:translateZ(3px);box-shadow:inset 0 0 0 3px #121212}
.ea-no{background:#121212;transform:rotateY(180deg) translateZ(3px)}
.ea-ring{position:absolute;left:50%;top:50%;width:min(36vw,160px);height:min(36vw,160px);margin:calc(min(36vw,160px)/-2) 0 0 calc(min(36vw,160px)/-2);
  border-radius:9999px;border:2px solid #FF4D00;opacity:0;animation:ea-ring .45s cubic-bezier(.2,.7,.2,1) 1.6s}
@keyframes ea-ring{0%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(2.6)}}
.ea-flash{opacity:0;animation:ea-flash .28s ease-out 1.6s}
@keyframes ea-flash{0%{opacity:0}20%{opacity:.12}100%{opacity:0}}
.ea-grid{opacity:0;animation:ea-grid .28s ease-out 1.92s forwards}
@keyframes ea-grid{from{opacity:0}to{opacity:1}}
.ea-cap{animation:ea-capin .3s ease-out .2s both, ea-capout .2s ease-in 1.55s forwards}
@keyframes ea-capin{from{opacity:0}to{opacity:1}}
@keyframes ea-capout{to{opacity:0}}
`;
