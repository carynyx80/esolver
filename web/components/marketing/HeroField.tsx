"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

const HeroCanvas = dynamic(() => import("./HeroCanvas"), { ssr: false });

// deterministic layout for the static (CSS) card field — also the reduced-motion / low-power fallback
const CARDS = [
  { x: 58, y: 12, s: 1, r: -8, p: 62, d: 0 },
  { x: 78, y: 22, s: 0.8, r: 6, p: 41, d: 2 },
  { x: 90, y: 54, s: 0.9, r: -4, p: 73, d: 5 },
  { x: 66, y: 46, s: 1.15, r: 4, p: 55, d: 1 },
  { x: 48, y: 70, s: 0.75, r: -10, p: 28, d: 3 },
  { x: 80, y: 78, s: 1, r: 9, p: 84, d: 6 },
  { x: 95, y: 8, s: 0.7, r: 12, p: 19, d: 4 },
  { x: 38, y: 6, s: 0.6, r: 5, p: 47, d: 7 },
  { x: 12, y: 82, s: 0.65, r: -6, p: 66, d: 2.5 },
  { x: 6, y: 18, s: 0.55, r: 8, p: 35, d: 8 },
];

function StaticField({ hidden }: { hidden: boolean }) {
  return (
    <div aria-hidden className={`absolute inset-0 transition-opacity duration-1000 ${hidden ? "opacity-0" : "opacity-100"}`} style={{ perspective: "1200px" }}>
      {CARDS.map((c, i) => (
        <div
          key={i}
          className={`hero-card absolute ${i % 2 ? "max-sm:hidden" : ""}`}
          style={
            {
              left: `${c.x}%`,
              top: `${c.y}%`,
              "--rot": `${c.r}deg`,
              "--dx": `${(i % 2 ? -1 : 1) * (14 + i * 3)}px`,
              "--dy": `${-24 - (i % 3) * 14}px`,
              "--dur": `${10 + (i % 4) * 3}s`,
              "--delay": `${-c.d}s`,
              "--flip": `${16 + (i % 3) * 5}s`,
              transform: `translate(-50%, -50%) scale(${c.s})`,
              opacity: 0.18 + c.s * 0.38,
            } as React.CSSProperties
          }
        >
          <div className="hero-card-inner relative h-[100px] w-[78px] sm:h-[150px] sm:w-[116px]" style={{ scale: String(c.s) }}>
            <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-2xl bg-lime p-3 text-ink shadow-[0_20px_60px_rgba(212,255,58,.18)]">
              <span className="num text-[10px] font-medium opacity-60">#{1000 + i * 37}</span>
              <div>
                <div className="font-display text-3xl font-black leading-none tracking-display">YES</div>
                <div className="num mt-1 text-sm font-semibold">{c.p}¢</div>
              </div>
            </div>
            <div className="backface-hidden absolute inset-0 flex flex-col justify-between rounded-2xl border-2 border-white bg-ink p-3 text-white [transform:rotateY(180deg)]">
              <span className="num text-[10px] font-medium text-mute">#{1000 + i * 37}</span>
              <div>
                <div className="font-display text-3xl font-black leading-none tracking-display">NO</div>
                <div className="num mt-1 text-sm font-semibold">{100 - c.p}¢</div>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function canUse3D(): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) return false;
  if ((nav.hardwareConcurrency ?? 4) < 6) return false;
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 4) return false;
  if (window.innerWidth < 768) return false; // phones keep the CSS field (fast LCP, battery)
  try {
    const c = document.createElement("canvas");
    if (!(c.getContext("webgl2") || c.getContext("webgl"))) return false;
  } catch {
    return false;
  }
  return true;
}

export function HeroField() {
  const [use3d, setUse3d] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!canUse3D()) return;
    // load three.js only after the page is interactive
    const start = () => setUse3d(true);
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const t = window.setTimeout(() => (ric ? ric(start, { timeout: 2000 }) : start()), 1200);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <StaticField hidden={ready} />
      {use3d && (
        <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}>
          <HeroCanvas onReady={() => setReady(true)} />
        </div>
      )}
    </div>
  );
}
