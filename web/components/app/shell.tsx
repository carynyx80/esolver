"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { APP_NAME, STREAK } from "@called/core";
import { useLiveEngine, useMe, useNotifications, useMarkRead } from "@/lib/client/hooks";
import { IS_PAPER } from "@/lib/client";
import { useSlip, useToasts, useUi } from "@/lib/client/store";
import { usd, timeAgo } from "@/lib/format";
import { AuthButton, SignInModal } from "./auth";
import { I } from "./icons";
import { cx, Chip, LiveDot } from "./ui";

type NavItem = { href: string; label: string; icon: (p: React.SVGProps<SVGSVGElement>) => JSX.Element; admin?: boolean; external?: boolean };
const NAV: NavItem[] = [
  { href: "/app", label: "Markets", icon: I.markets },
  { href: "/app/swipe", label: "Swipe", icon: I.swipe },
  { href: "/app/bets", label: "My Bets", icon: I.bets },
  { href: "/app/parlays", label: "Parlays", icon: I.parlay },
  { href: "/app/leaderboard", label: "Leaderboard", icon: I.trophy },
  { href: "/app/jackpot", label: "Jackpot", icon: I.jackpot },
  { href: "/app/wallet", label: "Wallet", icon: I.wallet },
  { href: "/app/token", label: "Token", icon: I.token },
  { href: "/docs", label: "Docs", icon: I.docs, external: true },
  { href: "/app/settings", label: "Settings", icon: I.settings },
  { href: "/app/admin", label: "Admin", icon: I.shield, admin: true },
];
const TABS = [
  { href: "/app", label: "Markets", icon: I.markets },
  { href: "/app/swipe", label: "Swipe", icon: I.swipe },
  { href: "/app/bets", label: "My Bets", icon: I.bets },
  { href: "/app/wallet", label: "Wallet", icon: I.wallet },
];

function isActive(path: string, href: string) {
  if (href === "/app") return path === "/app" || path.startsWith("/app/markets");
  return path === href || path.startsWith(href + "/");
}

export function AppShell({ children }: { children: ReactNode }) {
  useLiveEngine();
  const path = usePathname();
  const fullBleed = path.startsWith("/app/swipe");
  return (
    <div className="min-h-[100dvh] bg-ink text-white">
      <Sidebar />
      <div className="md:pl-60">
        <TopBar />
        <main className={cx(fullBleed ? "" : "mx-auto max-w-[1200px] px-4 pb-28 pt-4 md:px-8 md:pb-16 md:pt-8")}>
          <motion.div key={path} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, ease: "easeOut" }}>
            {children}
          </motion.div>
        </main>
      </div>
      <BottomTabs />
      <Drawer />
      <SignInModal />
      <Toaster />
      <SlipFab />
    </div>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-display text-xl font-black tracking-tightest">
      <span className="grid h-7 w-7 place-items-center rounded-md bg-lime text-sm text-black">C</span>
      {APP_NAME}
    </Link>
  );
}

function StreakAndBalance({ compact }: { compact?: boolean }) {
  const me = useMe();
  if (!me.data) return null;
  const streak = Math.min(me.data.streak, STREAK.LENGTH);
  return (
    <Link href="/app/wallet" className={cx("block rounded-2xl border border-line bg-night p-3 hover:border-white/30", compact && "p-2.5")}>
      <div className="flex items-center justify-between text-xs text-mute">
        <span>Balance</span>
        <span className="num" aria-label={`Streak ${streak} of ${STREAK.LENGTH}`}>🔥 {streak}/{STREAK.LENGTH}</span>
      </div>
      <p className="num mt-1 text-lg font-semibold">{usd(me.data.balances.available)}</p>
      <div className="mt-2 flex gap-1" aria-hidden>
        {Array.from({ length: STREAK.LENGTH }).map((_, i) => (
          <span key={i} className={cx("h-1 flex-1 rounded-full", i < streak ? "bg-lime" : "bg-white/10")} />
        ))}
      </div>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  const me = useMe();
  const notes = useNotifications(!!me.data);
  const unread = notes.data?.filter((n) => n.kind === "COPY_BET" && !n.read).length ?? 0;
  return (
    <nav className="space-y-0.5" aria-label="App">
      {NAV.filter((n) => !n.admin || me.data?.role === "ADMIN").map((n) => {
        const active = isActive(path, n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            onClick={onNavigate}
            className={cx(
              "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "bg-white text-black" : "text-white/70 hover:bg-white/5 hover:text-white",
            )}
          >
            <n.icon width={18} height={18} />
            {n.label}
            {n.href === "/app/leaderboard" && unread > 0 && <span className={cx("num ml-auto grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold", active ? "bg-black text-lime" : "bg-lime text-black")} aria-label={`${unread} new copy bets`}>{unread}</span>}
            {n.external && <I.external width={12} height={12} className="ml-auto opacity-40" />}
          </Link>
        );
      })}
    </nav>
  );
}

function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-ink px-3 py-5 md:flex">
      <div className="px-2"><Logo /></div>
      <div className="mt-8 flex-1 overflow-y-auto"><NavLinks /></div>
      <StreakAndBalance />
    </aside>
  );
}

function PaperPill() {
  if (!IS_PAPER) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-lime/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-lime" title="Paper mode: simulated funds, real market prices">
      <LiveDot /> Paper mode
    </span>
  );
}

function SearchBox() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  useEffect(() => setQ(params.get("q") ?? ""), [params]);
  return (
    <form
      role="search"
      className="relative hidden flex-1 md:block md:max-w-sm"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(q ? `/app?q=${encodeURIComponent(q)}` : "/app");
      }}
    >
      <I.search width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search markets"
        aria-label="Search markets"
        className="h-9 w-full rounded-full border border-line bg-night pl-9 pr-3 text-sm placeholder:text-mute focus:border-white/40 focus:outline-none"
      />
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
        className="relative grid h-9 w-9 place-items-center rounded-full border border-line bg-night hover:border-white/40"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
      >
        <I.bell width={16} height={16} />
        {unread > 0 && <span className="num absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-lime px-1 text-[10px] font-bold text-black">{unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className="absolute right-0 top-11 z-40 w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-line bg-night p-2 shadow-2xl"
          >
            <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-mute">Notifications</p>
            <div className="max-h-80 overflow-y-auto">
              {!notes.data?.length && <p className="px-2 py-6 text-center text-sm text-mute">Nothing yet. Follow a caller to get copy alerts.</p>}
              {notes.data?.slice(0, 20).map((n) => (
                <Link
                  key={n.id}
                  href={n.kind === "COPY_BET" ? "/app/leaderboard#copy" : n.kind === "WITHDRAWAL" ? "/app/wallet" : n.kind === "STREAK" ? "/app/jackpot" : "/app/bets?tab=settled"}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl px-2 py-2 hover:bg-white/5"
                >
                  <div className="flex items-center gap-2">
                    <Chip tone={n.kind === "WIN" ? "lime" : "mute"}>{n.kind.replace("_", " ")}</Chip>
                    <span className="text-[11px] text-mute">{timeAgo(n.createdAt)}</span>
                    {!n.read && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-lime" />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-white/90">{describeNote(n.payload)}</p>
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

function TopBar() {
  const setDrawer = useUi((s) => s.setDrawer);
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-ink/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center gap-3 px-4 md:h-16 md:px-8">
        <div className="md:hidden"><Logo /></div>
        <Suspense fallback={<div className="hidden flex-1 md:block" />}>
          <SearchBox />
        </Suspense>
        <div className="ml-auto flex items-center gap-2">
          <PaperPill />
          <Bell />
          <AuthButton />
          <button className="grid h-9 w-9 place-items-center rounded-full border border-line md:hidden" aria-label="Open menu" onClick={() => setDrawer(true)}>
            <I.more width={16} height={16} />
          </button>
        </div>
      </div>
    </header>
  );
}

function BottomTabs() {
  const path = usePathname();
  const setDrawer = useUi((s) => s.setDrawer);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" aria-label="Tabs">
      <div className="grid grid-cols-5">
        {TABS.map((t) => {
          const active = isActive(path, t.href);
          return (
            <Link key={t.href} href={t.href} className={cx("flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium", active ? "text-lime" : "text-white/60")}>
              <t.icon width={20} height={20} />
              {t.label}
            </Link>
          );
        })}
        <button onClick={() => setDrawer(true)} className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium text-white/60" aria-label="More">
          <I.more width={20} height={20} />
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
        <motion.div className="fixed inset-0 z-40 bg-black/70 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
          <motion.aside
            className="absolute inset-y-0 right-0 flex w-[82%] max-w-xs flex-col border-l border-line bg-ink p-4"
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 400, damping: 40 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-6 flex items-center justify-between">
              <Logo />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="grid h-9 w-9 place-items-center rounded-full border border-line"><I.close width={16} height={16} /></button>
            </div>
            <div className="flex-1 overflow-y-auto"><NavLinks onNavigate={() => setOpen(false)} /></div>
            <StreakAndBalance compact />
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6 md:right-6 md:left-auto md:items-end" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
            onClick={() => dismiss(t.id)}
            className={cx(
              "pointer-events-auto w-full max-w-sm rounded-2xl border px-4 py-3 text-left shadow-2xl",
              t.kind === "win" ? "border-lime bg-lime text-black" : t.kind === "error" ? "border-white/40 bg-night" : "border-line bg-night",
            )}
          >
            <p className="flex items-center gap-2 text-sm font-semibold">
              {t.kind === "success" && <I.check width={16} height={16} className="text-lime" />}
              {t.kind === "error" && <I.close width={16} height={16} />}
              {t.title}
            </p>
            {t.body && <p className={cx("mt-0.5 text-xs", t.kind === "win" ? "text-black/70" : "text-mute")}>{t.body}</p>}
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}

function SlipFab() {
  const legs = useSlip((s) => s.legs);
  const path = usePathname();
  if (!legs.length || path.startsWith("/app/parlays") || path.startsWith("/app/swipe")) return null;
  return (
    <Link
      href="/app/parlays"
      className="fixed bottom-20 right-4 z-30 flex items-center gap-2 rounded-full bg-lime px-4 py-3 text-sm font-bold text-black shadow-[0_0_40px_rgba(212,255,58,.35)] md:bottom-8 md:right-8"
    >
      <I.parlay width={16} height={16} /> Parlay slip <span className="num rounded-full bg-black px-1.5 text-xs text-lime">{legs.length}</span>
    </Link>
  );
}
