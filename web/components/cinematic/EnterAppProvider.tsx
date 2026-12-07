"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { installAudioPrimer, primeAudio } from "@/lib/sound/synth";

const loadEnterApp = () => import("./EnterApp");
const EnterApp = dynamic(loadEnterApp, { ssr: false });

const APP_ROUTE = "/app";

interface EnterAppCtx {
  enter: () => void;
  active: boolean;
}
const Ctx = createContext<EnterAppCtx>({ enter: () => {}, active: false });

export function useEnterApp() {
  return useContext(Ctx);
}

export function EnterAppProvider({ appName, children }: { appName: string; children: React.ReactNode }) {
  const router = useRouter();
  const [state, setState] = useState<{ active: boolean; reduced: boolean }>({ active: false, reduced: false });
  const navigated = useRef(false);

  useEffect(() => {
    installAudioPrimer();
    // warm the cinematic chunk once the page is idle so the click starts instantly
    const idle =
      (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback ??
      ((cb: () => void) => window.setTimeout(cb, 2500));
    idle(() => void loadEnterApp(), { timeout: 4000 });
  }, []);

  const go = useCallback(() => {
    if (navigated.current) return;
    navigated.current = true;
    router.push(APP_ROUTE);
  }, [router]);

  const enter = useCallback(() => {
    if (state.active) return;
    navigated.current = false;
    try {
      router.prefetch(APP_ROUTE);
    } catch {
      /* ignore */
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced) primeAudio(); // inside the click gesture → unlocks iOS audio
    setState({ active: true, reduced });
  }, [router, state.active]);

  useEffect(() => {
    if (!state.active) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
    };
  }, [state.active]);

  return (
    <Ctx.Provider value={{ enter, active: state.active }}>
      {children}
      {state.active && (
        <>
          {/* instant paper cover while the chunk streams in */}
          {!state.reduced && (
            <>
              <style>{"@keyframes ea-cover{from{opacity:0}to{opacity:1}}"}</style>
              <div aria-hidden className="fixed inset-0 z-[90] bg-paper" style={{ animation: "ea-cover .12s ease-out both" }} />
            </>
          )}
          <EnterApp appName={appName} reduced={state.reduced} onDone={go} />
        </>
      )}
    </Ctx.Provider>
  );
}
