"use client";
import { useEffect } from "react";

/** Lenis smooth scroll (lazy-loaded, skipped on reduced motion). Anchor links scroll smoothly too. */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let destroyed = false;
    let cleanup = () => {};
    import("lenis").then(({ default: Lenis }) => {
      if (destroyed) return;
      const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
      let raf = 0;
      const tick = (t: number) => {
        lenis.raf(t);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      const onClick = (e: MouseEvent) => {
        const a = (e.target as HTMLElement).closest?.("a[href^='#']") as HTMLAnchorElement | null;
        if (!a) return;
        const id = a.getAttribute("href")!;
        const target = id === "#" ? 0 : (document.querySelector(id) as HTMLElement | null);
        if (target === null) return;
        e.preventDefault();
        lenis.scrollTo(target, { offset: -64 });
        history.replaceState(null, "", id);
      };
      document.addEventListener("click", onClick);
      cleanup = () => {
        cancelAnimationFrame(raf);
        document.removeEventListener("click", onClick);
        lenis.destroy();
      };
    });
    return () => {
      destroyed = true;
      cleanup();
    };
  }, []);
  return null;
}
