"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { APP_NAME, STREAK } from "@called/core";
import { useLiveEngine, useMe, useNotifications, useMarkRead, useMarkets } from "@/lib/client/hooks";
import { useRecordPrices } from "@/lib/client/tape";
import { IS_PAPER } from "@/lib/client";
import { useToasts, useUi } from "@/lib/client/store";
import { usd, timeAgo } from "@/lib/format";
import { AuthButton, SignInModal } from "./auth";
import { BetSlip, SlipSheet } from "./slip";
import { Ticker } from "./market";
import { I } from "./icons";
import { cx, LiveDot } from "./ui";

type Icon = (p: React.SVGProps<SVGSVGElement>) => JSX.Element;
type NavItem = { href: string; label: string; icon: Icon; admin?: boolean; external?: boolean };
const NAV: { section: string; items: NavItem[] }[] = [
  { section: "Trade", items: [
    { href: "/app", label: "Markets", icon: I.markets },
    { href: "/app/swipe", label: "Swipe", icon: I.swipe },
    { href: "/app/parlays", label: "Parlays", icon: I.parlay },
  ] },
  { section: "Portfolio", items: [
    { href: "/app/bets", label: "My Bets", icon: I.bets },
    { href: "/app/wallet", label: "Wallet", icon: I.wallet },
  ] },
  { section: "Floor", items: [
    { href: "/app/leaderboard", label: "Leaderboard", icon: I.trophy },
    { href: "/app/jackpot", label: "Jackpot", icon: I.jackpot },
    { href: "/app/token", label: "Token", icon: I.token },
  ] },
  { section: "Desk", items: [
    { href: "/docs", label: "Docs", icon: I.docs, external: true },
    { href: "/app/settings", label: "Settings", icon: I.settings },
    { href: "/app/admin", label: "Admin", icon: I.shield, admin: true },
  ] },
];
const TABS: { href: string; label: string; icon: Icon }[] = [
  { href: "/app", label: "Markets", icon: I.markets },
  { href: "/app/swipe", label: "Swipe", icon: I.swipe },
  { href: "/app/bets", label: "Bets", icon: I.bets },
  { href: "/app/wallet", label: "Wallet", icon: I.wallet },
];

function isActive(path: string, href: string) {
  if (href === "/app") return path === "/app" || path.startsWith("/app/markets");
  return path === href || path.startsWith(href + "/");
}

/** Shimmer, perforation and fade-up utilities local to the app (tokens stay in tailwind/globals). */
function AppStyles() {
  return (
    <style>{`
      @keyframes skel { 0% { background-position: 100% 0 } 100% { background-position: -100% 0 } }
      .skel { background: linear-gradient(90deg, #EBE7DC 0%, #E1DCCD 45%, #EBE7DC 90%); background-size: 200% 100%; animation: skel 1.3s ease-in-out infinite; }
      @keyframes fadeUp8 { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
      .fade-up { animation: fadeUp8 200ms ease-out both; }
      .perf-x { height: 10px; background-image: radial-gradient(circle at 7px 5px, #F4F1E9 3.5px, transparent 4px); background-size: 14px 10px; background-repeat: repeat-x; }
      @media (prefers-reduced-motion: reduce) { .skel { animation: none } .fade-up { animation: none } }
    `}</style>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  useLiveEngine();
  const markets = useMarkets();
  useRecordPrices(markets.data);
  const path = usePathname();
  const fullBleed = path.startsWith("/app/swipe");
  return (
    <div className="min-h-[100dvh] bg-paper text-ink">
      <AppStyles />
      <TopBar />
      <div className="md:grid md:grid-cols-[208px_minmax(0,1fr)] xl:grid-cols-[208px_minmax(0,1fr)_352px]">
        <aside className="sticky top-[52px] hidden h-[calc(100dvh-52px)] flex-col overflow-y-auto border-r border-rule md:flex" aria-label="Sidebar">
          <NavList />
          <SideFoot />
        </aside>
        <main className="min-w-0">
          {!fullBleed && <Ticker />}
          <div key={path} className={cx("fade-up", fullBleed ? "" : "mx-auto max-w-[1180px] px-4 pb-36 pt-5 md:px-6 md:pb-16 md:pt-6 xl:px-8")}>
            {children}
          </div>
        </main>
        <aside className="sticky top-[52px] hidden h-[calc(100dvh-52px)] border-l border-rule-strong xl:block" aria-label="Docked bet slip">
          <BetSlip variant="dock" />
        </aside>
      </div>
      <BottomTabs />
      <Drawer />
      <SlipSheet />
      <SignInModal />
      <Toaster />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Top bar                                                             */
/* ------------------------------------------------------------------ */
function Wordmark() {
  return (
    <Link href="/" className="flex items-baseline gap-1 font-serif text-[26px] leading-none tracking-display text-ink" aria-label={`${APP_NAME} home`}>
      {APP_NAME}<span className="text-signal">.</span>
    </Link>
  );
}

function TopBar() {
  const setDrawer = useUi((s) => s.setDrawer);
  return (
    <header className="sticky top-0 z-40 h-[52px] border-b border-rule-strong bg-paper">
      <div className="flex h-full items-center gap-3 px-3 md:px-4">
        <button className="grid h-8 w-8 place-items-center text-ink md:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}>
          <I.more />
        </button>
        <div className="md:w-[184px]"><Wordmark /></div>
        <Suspense fallback={<div className="hidden flex-1 md:block" />}>
          <SearchBox />
        </Suspense>
        <div className="ml-auto flex items-center gap-2 md:gap-3">
          <PaperChip />
          <Balance />
          <Streak />
          <Bell />
          <AuthButton />
        </div>
      </div>
    </header>
  );
}

function PaperChip() {
  if (!IS_PAPER) return null;
  return (
    <span className="caps hidden items-center gap-1.5 rounded-full border border-signal px-2 py-[3px] text-[10px] text-signal-ink sm:inline-flex" title="Paper mode: simulated funds, real market prices">
      <LiveDot /> Paper mode
    </span>
  );
}

function Balance() {
  const me = useMe();
  if (!me.data) return null;
  return (
    <Link href="/app/wallet" className="flex flex-col items-end leading-none hover:opacity-80" aria-label={`Balance ${usd(me.data.balances.available)}`}>
      <span className="caps hidden text-[9px] text-mute md:block">Balance</span>
      <span className="num text-[14px] font-semibold md:mt-0.5">{usd(me.data.balances.available)}</span>
    </Link>
  );
}

function StreakBoxes({ n, size = "sm" }: { n: number; size?: "sm" | "md" }) {
  return (
    <span className="inline-flex gap-[3px]" aria-hidden>
      {Array.from({ length: STREAK.LENGTH }).map((_, i) => (
        <span key={i} className={cx(size === "sm" ? "h-3 w-2" : "h-4 w-full", "border", i < n ? "border-signal bg-signal" : "border-rule-strong bg-transparent")} />
      ))}
    </span>
  );
}

function Streak() {
  const me = useMe();
  if (!me.data) return null;
  const n = Math.min(me.data.streak, STREAK.LENGTH);
  return (
    <Link href="/app/jackpot" className="hidden items-center gap-2 border-l border-rule pl-3 lg:flex" aria-label={`Streak ${n} of ${STREAK.LENGTH}`} title="Jackpot streak">
      <StreakBoxes n={n} />
      <span className="num text-[12px] text-ink-2">{n}/{STREAK.LENGTH}</span>
    </Link>
  );
}

function SearchBox() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => setQ(params.get("q") ?? ""), [params]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && t.tagName !== "INPUT" && t.tagName !== "TEXTAREA") { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  return (
    <form
      role="search"
      className="relative hidden flex-1 md:block md:max-w-md"
      onSubmit={(e) => { e.preventDefault(); router.push(q ? `/app?q=${encodeURIComponent(q)}` : "/app"); }}
    >
      <I.search width={15} height={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-mute" />
      <input
        ref={ref}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search markets"
        aria-label="Search markets"
        className="h-8 w-full rounded-sm border border-rule bg-card pl-8 pr-8 text-[13px] placeholder:text-mute focus:border-ink focus:outline-none"
      />
      <kbd className="num pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-sm border border-rule px-1 text-[10px] text-mute">/</kbd>
    </form>
  );
}

function Bell() {
  const me = useMe();
  const notes = useNotifications(!!me.data);
  const read = useMarkRead();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);
  if (!me.data) return null;
  const unread = notes.data?.filter((n) => !n.read).length ?? me.data.unreadNotifications;
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => { setOpen(!open); if (!open && unread) read.mutate(); }}
        className="relative grid h-8 w-8 place-items-center rounded-sm text-ink hover:bg-paper-2"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
      >
        <I.bell width={17} height={17} />
        {unread > 0 && <span className="num absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-sm bg-signal px-1 text-[9px] font-bold text-white">{unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }}
            className="fixed inset-x-3 top-[56px] z-50 border border-rule-strong bg-card shadow-hard-sm md:absolute md:inset-x-auto md:right-0 md:top-10 md:w-[340px]"
          >
            <p className="caps border-b border-rule-strong px-3 py-2 text-ink">Wire</p>
            <div className="max-h-80 overflow-y-auto">
              {!notes.data?.length && <p className="px-3 py-8 text-center text-[13px] text-mute">Quiet on the wire. Follow a caller to get copy alerts.</p>}
              {notes.data?.slice(0, 20).map((n) => (
                <Link
                  key={n.id}
                  href={n.kind === "COPY_BET" ? "/app/leaderboard#copy" : n.kind === "WITHDRAWAL" ? "/app/wallet" : n.kind === "STREAK" ? "/app/jackpot" : "/app/bets?tab=settled"}
                  onClick={() => setOpen(false)}
                  className="block border-b border-rule px-3 py-2.5 last:border-0 hover:bg-paper-2/60"
                >
                  <div className="flex items-center gap-2">
                    <span className={cx("caps text-[10px]", n.kind === "WIN" || n.kind === "STREAK" ? "text-yes" : "text-mute")}>{n.kind.replace("_", " ")}</span>
                    <span className="num text-[11px] text-mute">{timeAgo(n.createdAt)}</span>
                    {!n.read && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-signal" />}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[13px] text-ink">{describeNote(n.payload)}</p>
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function describeNote(p: Record<string, unknown>): string {
  if (typeof p.amount === "number" && !p.question && !p.status) return `Jackpot hit: $${(p.amount / 1e6).toFixed(2)}`;
  if (p.legs) return `Parlay won (${p.legs} legs): $${(Number(p.payout) / 1e6).toFixed(2)}`;
  const parts = [p.fromName ?? p.displayName, p.side, p.question ?? p.message ?? (p.status ? `Withdrawal ${String(p.status).toLowerCase()}` : null)].filter(Boolean);
  return parts.length ? parts.map(String).join(" · ") : "Update";
}

/* ------------------------------------------------------------------ */
/* Left nav                                                            */
/* ------------------------------------------------------------------ */
function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const me = useMe();
  const notes = useNotifications(!!me.data);
  const unread = notes.data?.filter((n) => n.kind === "COPY_BET" && !n.read).length ?? 0;
  return (
    <nav className="flex-1 py-3" aria-label="App">
      {NAV.map((g) => {
        const items = g.items.filter((n) => !n.admin || me.data?.role === "ADMIN");
        if (!items.length) return null;
        return (
          <div key={g.section} className="mb-3">
            <p className="caps px-4 pb-1 pt-2 text-[10px] text-mute">{g.section}</p>
            <ul>
              {items.map((n) => {
                const active = isActive(path, n.href);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "relative flex h-9 items-center gap-2.5 border-b border-rule/70 px-4 text-[13.5px] transition-colors duration-150",
                        active ? "bg-card font-semibold text-ink" : "text-ink-2 hover:bg-paper-2 hover:text-ink",
                      )}
                    >
                      {active && <span className="absolute inset-y-0 left-0 w-[3px] bg-signal" aria-hidden />}
                      <n.icon width={16} height={16} className={active ? "text-ink" : "text-mute"} />
                      {n.label}
                      {n.href === "/app/leaderboard" && unread > 0 && <span className="num ml-auto grid h-4 min-w-4 place-items-center rounded-sm bg-signal px-1 text-[10px] font-bold text-white" aria-label={`${unread} new copy bets`}>{unread}</span>}
                      {n.external && <I.external width={11} height={11} className="ml-auto text-mute" />}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function SideFoot() {
  const me = useMe();
  if (!me.data) {
    return <p className="border-t border-rule px-4 py-3 text-[12px] text-mute">Sign in to keep a ledger of your calls.</p>;
  }
  const n = Math.min(me.data.streak, STREAK.LENGTH);
  const b = me.data.balances;
  return (
    <Link href="/app/wallet" className="block border-t border-rule-strong px-4 py-3 hover:bg-paper-2/60">
      <div className="flex items-baseline justify-between">
        <span className="caps text-[10px] text-mute">Available</span>
        <span className="num text-[15px] font-semibold">{usd(b.available)}</span>
      </div>
      <div className="mt-1 flex items-baseline justify-between text-[12px] text-ink-2">
        <span>In play</span><span className="num">{usd(b.locked)}</span>
      </div>
      <div className="mt-3 flex items-center justify-between">
        <span className="caps text-[10px] text-mute">Streak</span>
        <span className="num text-[11px] text-ink-2">{n}/{STREAK.LENGTH}</span>
      </div>
      <div className="mt-1.5 grid grid-cols-5 gap-[3px]">
        {Array.from({ length: STREAK.LENGTH }).map((_, i) => (
          <span key={i} className={cx("h-2.5 border", i < n ? "border-signal bg-signal" : "border-rule-strong")} />
        ))}
      </div>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Mobile                                                              */
/* ------------------------------------------------------------------ */
function BottomTabs() {
  const path = usePathname();
  const setDrawer = useUi((s) => s.setDrawer);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-rule-strong bg-paper pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Tabs">
      <div className="grid h-[56px] grid-cols-5">
        {TABS.map((t) => {
          const active = isActive(path, t.href);
          return (
            <Link key={t.href} href={t.href} aria-current={active ? "page" : undefined} className={cx("relative flex flex-col items-center justify-center gap-1 text-[10.5px] font-medium", active ? "text-ink" : "text-mute")}>
              {active && <span className="absolute inset-x-4 top-0 h-[2px] bg-signal" aria-hidden />}
              <t.icon width={19} height={19} />
              {t.label}
            </Link>
          );
        })}
        <button onClick={() => setDrawer(true)} className="flex flex-col items-center justify-center gap-1 text-[10.5px] font-medium text-mute" aria-label="More">
          <I.more width={19} height={19} />
          More
        </button>
      </div>
    </nav>
  );
}

function Drawer() {
  const open = useUi((s) => s.drawer);
  const setOpen = useUi((s) => s.setDrawer);
  const path = usePathname();
  useEffect(() => setOpen(false), [path, setOpen]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 bg-ink/40 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={() => setOpen(false)}>
          <motion.aside
            className="absolute inset-y-0 left-0 flex w-[80%] max-w-[300px] flex-col border-r border-rule-strong bg-paper"
            initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: 0.2, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-[52px] items-center justify-between border-b border-rule-strong px-4">
              <Wordmark />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="grid h-8 w-8 place-items-center"><I.close width={16} height={16} /></button>
            </div>
            {IS_PAPER && <p className="caps flex items-center gap-1.5 border-b border-rule px-4 py-2 text-[10px] text-signal-ink"><LiveDot /> Paper mode · play money</p>}
            <div className="flex-1 overflow-y-auto"><NavList onNavigate={() => setOpen(false)} /></div>
            <SideFoot />
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/* Toasts: ink slips                                                    */
/* ------------------------------------------------------------------ */
function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[60px] z-[70] flex flex-col items-center gap-2 px-3 md:inset-x-auto md:bottom-6 md:right-6 md:top-auto md:items-end xl:right-[376px]" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={() => dismiss(t.id)}
            className="pointer-events-auto flex w-full max-w-[360px] overflow-hidden rounded-sm bg-ink text-left text-paper shadow-hard-sm"
          >
            <span className={cx("w-1 shrink-0", t.kind === "win" || t.kind === "success" ? "bg-yes" : t.kind === "error" ? "bg-signal" : "bg-paper/40")} aria-hidden />
            <span className="min-w-0 flex-1 px-3 py-2.5">
              <span className={cx("caps block text-[10px]", t.kind === "error" ? "text-signal" : t.kind === "win" ? "text-yes-soft" : "text-paper/50")}>
                {t.kind === "win" ? "Called it" : t.kind === "error" ? "Not filled" : t.kind === "success" ? "Confirmed" : "Wire"}
              </span>
              <span className={cx("mt-0.5 block font-semibold", t.kind === "win" ? "font-serif text-xl font-normal leading-tight" : "text-[13.5px]")}>{t.title}</span>
              {t.body && <span className="mt-0.5 block text-[12px] text-paper/70">{t.body}</span>}
            </span>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
