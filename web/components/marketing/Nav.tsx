"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { EnterAppButton } from "./EnterAppButton";
import { Logo } from "./Logo";

const LINKS = [
  { href: "/#how", label: "How it works" },
  { href: "/#markets", label: "Markets" },
  { href: "/#token", label: "Token" },
  { href: "/docs", label: "Docs" },
];

export function Nav({ appName, onHome = true }: { appName: string; onHome?: boolean }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const href = (h: string) => (onHome && h.startsWith("/#") ? h.slice(1) : h);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300 ${
          scrolled || open ? "border-b border-line bg-ink/70 backdrop-blur-xl" : "border-b border-transparent"
        }`}
      >
        <nav className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-5 sm:px-8" aria-label="Main">
          <Link href="/" className="focus-visible:outline-lime" aria-label="Home" onClick={() => setOpen(false)}>
            <Logo name={appName} />
          </Link>
          <ul className="hidden items-center gap-1 md:flex">
            {LINKS.map((l) => (
              <li key={l.href}>
                <a href={href(l.href)} className="rounded-full px-4 py-2 text-sm text-mute transition-colors hover:text-white">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-2">
            <EnterAppButton size="sm" className="hidden sm:inline-flex" />
            <button
              type="button"
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-line md:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((o) => !o)}
            >
              <span className={`absolute h-[1.5px] w-4 bg-white transition-transform duration-300 ${open ? "rotate-45" : "-translate-y-[4px]"}`} />
              <span className={`absolute h-[1.5px] w-4 bg-white transition-transform duration-300 ${open ? "-rotate-45" : "translate-y-[4px]"}`} />
            </button>
          </div>
        </nav>
      </header>

      <div
        id="mobile-menu"
        className={`fixed inset-0 z-40 flex flex-col bg-ink px-5 pb-8 pt-24 transition-[opacity,visibility] duration-300 md:hidden ${
          open ? "visible opacity-100" : "invisible opacity-0"
        }`}
      >
        <ul className="flex flex-col">
          {LINKS.map((l, i) => (
            <li key={l.href} className="border-b border-line">
              <a
                href={href(l.href)}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between py-5 font-display text-4xl font-bold tracking-display"
                style={{ transition: "transform .5s cubic-bezier(.16,1,.3,1), opacity .5s", transitionDelay: `${open ? 60 + i * 50 : 0}ms`, transform: open ? "none" : "translateY(16px)", opacity: open ? 1 : 0 }}
              >
                {l.label}
                <span className="text-base text-mute">0{i + 1}</span>
              </a>
            </li>
          ))}
        </ul>
        <div className="mt-auto">
          <EnterAppButton size="lg" magnetic={false} className="w-full justify-center" />
        </div>
      </div>
    </>
  );
}
