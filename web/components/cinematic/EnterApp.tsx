"use client";
/**
 * Enter App cinematic (~2.2s):
 *  0.00–0.60  black, a lime line draws across the centre (synth riser)
 *  0.60–0.75  the line collapses into a YES/NO coin
 *  0.70–1.60  coin flips 3x in 3D, lands on YES → bass hit + lime flash
 *  1.62–2.10  coin bursts into particles that fly into a dashboard grid
 *  1.95–2.20  grid fades in → onDone (router.push('/app'))
 * Reduced motion: 300ms fade, no sound. Skip / Esc ends immediately. Mute is remembered (called:muted).
 */
import { useEffect, useRef, useState } from "react";
import { isMuted, onMutedChange, playCinematic, setMuted, type Cue } from "@/lib/sound/synth";

const TOTAL = 2200;
const HIT = 1600;
const BURST = 1620;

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

  // reduced motion: simple fade
  useEffect(() => {
    if (!reduced) return;
    const el = rootRef.current;
    const a = el?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease-out", fill: "forwards" });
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

    // particles → grid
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
      const cells = Array.from(grid.querySelectorAll<HTMLElement>("[data-cell]")).map((c) => c.getBoundingClientRect());
      const N = W < 640 ? 110 : 180;
      const cx = W / 2;
      const cy = H / 2;
      const ps = Array.from({ length: N }, (_, i) => {
        const ang = Math.random() * Math.PI * 2;
        const sp = 140 + Math.random() * 420;
        const r = cells[i % cells.length];
        // random point on the card border
        const side = Math.floor(Math.random() * 4);
        const u = Math.random();
        const tx = side === 0 ? r.left + u * r.width : side === 1 ? r.right : side === 2 ? r.left + u * r.width : r.left;
        const ty = side === 0 ? r.top : side === 1 ? r.top + u * r.height : side === 2 ? r.bottom : r.top + u * r.height;
        return { vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, tx, ty, s: 1.5 + Math.random() * 2.5 };
      });
      const t0 = performance.now();
      const EXPLODE = 200;
      const SETTLE = 480;
      const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
      const tick = (now: number) => {
        const el = now - t0;
        g.clearRect(0, 0, W, H);
        const fade = el > EXPLODE + SETTLE * 0.7 ? Math.max(0, 1 - (el - EXPLODE - SETTLE * 0.7) / 220) : 1;
        g.fillStyle = `rgba(212,255,58,${fade})`;
        for (const p of ps) {
          const te = Math.min(el, EXPLODE) / 1000;
          const ex = cx + p.vx * te * (1 - te * 1.8);
          const ey = cy + p.vy * te * (1 - te * 1.8);
          let x = ex;
          let y = ey;
          if (el > EXPLODE) {
            const k = ease(Math.min(1, (el - EXPLODE) / SETTLE));
            x = ex + (p.tx - ex) * k;
            y = ey + (p.ty - ey) * k;
          }
          g.fillRect(x - p.s / 2, y - p.s / 2, p.s, p.s);
        }
        if (el < EXPLODE + SETTLE + 260) raf = requestAnimationFrame(tick);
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
    return (
      <div ref={rootRef} className="fixed inset-0 z-[100] bg-ink" style={{ opacity: 0 }} role="status" aria-label={`Entering ${appName}`} />
    );
  }

  return (
    <div ref={rootRef} className="ea-root fixed inset-0 z-[100] overflow-hidden bg-ink" role="status" aria-label={`Entering ${appName}`}>
      <style>{CSS}</style>

      {/* line */}
      <div className="ea-line absolute left-1/2 top-1/2 h-[2px] w-[72vw] -translate-x-1/2 -translate-y-1/2" />

      {/* coin */}
      <div className="ea-stage absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="ea-pulse">
        <div className="ea-coin">
          <div className="ea-face ea-yes">
            <span className="font-display text-[34px] font-black tracking-display sm:text-[44px]">YES</span>
          </div>
          <div className="ea-face ea-no">
            <span className="font-display text-[34px] font-black tracking-display sm:text-[44px]">NO</span>
          </div>
        </div>
        </div>
      </div>

      {/* flash */}
      <div className="ea-flash pointer-events-none absolute inset-0 bg-lime" />

      {/* dashboard grid the particles land on */}
      <div ref={gridRef} className="ea-grid absolute inset-0 p-4 sm:p-8">
        <div className="flex h-full gap-4">
          <div data-cell className="hidden w-52 shrink-0 rounded-2xl border border-line bg-night sm:block">
            <div className="m-4 h-3 w-20 rounded bg-lime" />
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="mx-4 mt-4 h-2.5 rounded bg-line" style={{ width: `${60 + ((i * 17) % 35)}%` }} />
            ))}
          </div>
          <div className="grid flex-1 grid-cols-2 grid-rows-3 gap-3 sm:grid-cols-3 sm:grid-rows-2 sm:gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} data-cell className="flex flex-col justify-between rounded-2xl border border-line bg-night p-4">
                <div className="h-2.5 w-3/4 rounded bg-line" />
                <div className="flex gap-2">
                  <div className="h-7 flex-1 rounded-lg bg-lime/90" />
                  <div className="h-7 flex-1 rounded-lg border border-white/60" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* controls */}
      <div className="absolute right-4 top-4 z-10 flex items-center gap-2 sm:right-6 sm:top-6">
        <button
          type="button"
          onClick={() => setMuted(!muted)}
          className="rounded-full border border-line bg-night/80 px-3 py-2 text-xs font-medium text-mute transition hover:text-white"
          aria-pressed={muted}
          aria-label={muted ? "Unmute sound" : "Mute sound"}
        >
          {muted ? "Sound off" : "Sound on"}
        </button>
        <button
          type="button"
          onClick={skip}
          className="rounded-full border border-line bg-night/80 px-4 py-2 text-xs font-semibold text-white transition hover:border-white"
        >
          Skip →
        </button>
      </div>
    </div>
  );
}

const CSS = `
.ea-root{animation:ea-cover .12s ease-out both}
.ea-line{background:#D4FF3A;box-shadow:0 0 18px 2px rgba(212,255,58,.55);transform-origin:center;
  animation:ea-draw .5s cubic-bezier(.65,0,.35,1) .1s both, ea-collapse .16s cubic-bezier(.7,0,.84,0) .6s forwards}
@keyframes ea-draw{from{transform:translate(-50%,-50%) scaleX(0)}to{transform:translate(-50%,-50%) scaleX(1)}}
@keyframes ea-collapse{from{transform:translate(-50%,-50%) scaleX(1);opacity:1}to{transform:translate(-50%,-50%) scaleX(0);opacity:0}}
.ea-pulse{perspective:900px;animation:ea-in .2s cubic-bezier(.2,.8,.2,1) .62s both, ea-land .2s ease-out 1.6s forwards, ea-pop .1s ease-in 1.62s forwards}
.ea-coin{position:relative;width:min(38vw,168px);height:min(38vw,168px);transform-style:preserve-3d;
  animation:ea-flip .9s cubic-bezier(.25,.6,.2,1) .7s both}
@keyframes ea-in{from{scale:.05;opacity:0}to{scale:1;opacity:1}}
@keyframes ea-flip{from{transform:rotateY(0) rotateX(12deg)}to{transform:rotateY(1080deg) rotateX(0)}}
@keyframes ea-land{0%{scale:1.18}100%{scale:1}}
@keyframes ea-pop{to{scale:1.5;opacity:0}}
.ea-face{position:absolute;inset:0;border-radius:9999px;display:flex;align-items:center;justify-content:center;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.ea-yes{background:#D4FF3A;color:#000;box-shadow:0 0 60px rgba(212,255,58,.45), inset 0 0 0 6px rgba(0,0,0,.12)}
.ea-no{background:#000;color:#fff;border:3px solid #fff;transform:rotateY(180deg)}
.ea-flash{opacity:0;animation:ea-flash .3s ease-out 1.6s both}
@keyframes ea-flash{0%{opacity:0}18%{opacity:.85}100%{opacity:0}}
.ea-grid{opacity:0;animation:ea-grid .3s ease-out 1.92s forwards}
@keyframes ea-grid{from{opacity:0;transform:scale(.985)}to{opacity:1;transform:scale(1)}}
`;
