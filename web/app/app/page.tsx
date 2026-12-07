"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CATEGORIES, type Category } from "@called/core";
import { useMarkets, useStats } from "@/lib/client/hooks";
import { useTape } from "@/lib/client/tape";
import { usdCompact } from "@/lib/format";
import { ClosingSoon, MarketCard, MarketListRow, MarketTable, MarketTableSkeleton, type SortDir, type SortKey } from "@/components/app/market";
import { Empty, PageHeader, Segmented, Tabs, Live, cx, Skeleton } from "@/components/app/ui";
import { I } from "@/components/app/icons";

type View = "table" | "cards";

function MarketsInner() {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("q") ?? "";
  const [category, setCategory] = useState<Category | "all">("all");
  const [view, setView] = useState<View>("table");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "closes", dir: "asc" });
  const [search, setSearch] = useState(q);
  useEffect(() => setSearch(q), [q]);
  useEffect(() => {
    const v = localStorage.getItem("called:view");
    if (v === "table" || v === "cards") setView(v);
    else if (window.innerWidth < 768) setView("cards");
  }, []);

  // all markets once (for counts + closing-soon), filtered list for the board
  const all = useMarkets();
  const markets = useMarkets(category === "all" ? undefined : category, q);
  const stats = useStats();
  const hist = useTape((s) => s.hist);

  const sorted = useMemo(() => {
    const list = [...(markets.data ?? [])].filter((m) => m.status === "OPEN" || m.status === "PAUSED");
    const k = sort.dir === "asc" ? 1 : -1;
    const move = (id: string, p: number) => p - (hist[id]?.[0]?.p ?? p);
    list.sort((a, b) => {
      if (sort.key === "closes") return k * (Date.parse(a.closesAt) - Date.parse(b.closesAt));
      if (sort.key === "volume") return k * (a.volume - b.volume);
      if (sort.key === "yes") return k * (a.yesPrice - b.yesPrice);
      return k * (move(a.id, a.yesPrice) - move(b.id, b.yesPrice));
    });
    return list;
  }, [markets.data, sort, hist]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0 };
    for (const m of all.data ?? []) { if (m.status !== "OPEN") continue; c.all++; c[m.category] = (c[m.category] ?? 0) + 1; }
    return c;
  }, [all.data]);

  const onSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "closes" ? "asc" : "desc" }));
  const setV = (v: View) => { setView(v); localStorage.setItem("called:view", v); };

  return (
    <>
      <PageHeader
        kicker={<><Live /> <span>· <span className="num" suppressHydrationWarning>{counts.all || "—"}</span> open markets<span className="hidden sm:inline"> · instant fills from the house book</span></span></>}
        title="The Board"
        sub="Tap a price to put it on your slip. Combine two to five for a parlay."
        right={
          <dl className="hidden divide-x divide-rule border border-rule bg-card sm:flex">
            <div className="px-3 py-1.5"><dt className="caps text-[10px] text-mute">Volume</dt><dd className="num text-[15px] font-semibold">{stats.data ? usdCompact(stats.data.totalVolume) : "—"}</dd></div>
            <div className="px-3 py-1.5"><dt className="caps text-[10px] text-mute">Jackpot</dt><dd className="num text-[15px] font-semibold text-signal">{stats.data ? usdCompact(stats.data.jackpotPool) : "—"}</dd></div>
          </dl>
        }
      />

      {all.isLoading ? <Skeleton className="mb-6 h-[132px]" /> : <ClosingSoon markets={all.data ?? []} />}

      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 border-b border-rule">
        <Tabs
          className="-mb-px min-w-0 max-w-full"
          value={category}
          onChange={setCategory}
          options={(["all", ...CATEGORIES] as const).map((c) => ({
            value: c,
            label: <span className="inline-flex items-baseline gap-1.5">{c === "all" ? "All" : c}<span className="num text-[11px] font-normal text-mute" suppressHydrationWarning>{counts[c] ?? 0}</span></span>,
          }))}
        />
        <div className="mb-2 flex w-full items-center gap-2 sm:w-auto">
          <form
            role="search"
            className="relative flex-1 sm:w-56 sm:flex-none"
            onSubmit={(e) => { e.preventDefault(); router.replace(search ? `/app?q=${encodeURIComponent(search)}` : "/app"); }}
          >
            <I.search width={14} height={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-mute" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter the board" aria-label="Search markets" className="h-8 w-full rounded-sm border border-rule bg-card pl-8 pr-2 text-[13px] placeholder:text-mute focus:border-ink focus:outline-none" />
          </form>
          <Segmented
            value={view}
            onChange={setV}
            options={[
              { value: "table", label: <><I.list width={14} height={14} /><span className="sr-only">Table</span></> },
              { value: "cards", label: <><I.grid width={14} height={14} /><span className="sr-only">Cards</span></> },
            ]}
          />
        </div>
      </div>

      {q && (
        <p className="mb-3 flex items-center gap-2 text-[13px] text-ink-2">
          Results for <span className="font-semibold text-ink">“{q}”</span>
          <button onClick={() => router.replace("/app")} className="caps text-[10px] text-signal-ink hover:underline">Clear ✕</button>
        </p>
      )}

      {view === "table" && (
        <div className="mb-2 hidden items-center gap-2 md:flex">
          <span className="caps text-[10px] text-mute">Sort</span>
          {([["closes", "Closing"], ["volume", "Volume"], ["yes", "YES %"], ["move", "Move"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => onSort(k)} className={cx("caps h-6 rounded-sm px-2 text-[10px]", sort.key === k ? "bg-ink text-paper" : "text-ink-2 hover:bg-paper-2")}>
              {l}{sort.key === k && (sort.dir === "asc" ? " ↑" : " ↓")}
            </button>
          ))}
        </div>
      )}

      {markets.isLoading ? (
        <MarketTableSkeleton />
      ) : markets.isError ? (
        <Empty kicker="Wire down" title="Couldn't load the board." body={(markets.error as Error).message} />
      ) : !sorted.length ? (
        <Empty kicker="Nothing on the wire" title="No markets match." body="Try another section or clear the filter." />
      ) : view === "cards" ? (
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {sorted.map((m) => <MarketCard key={m.id} m={m} />)}
        </div>
      ) : (
        <>
          <div className="hidden md:block"><MarketTable markets={sorted} sort={sort.key} dir={sort.dir} onSort={onSort} /></div>
          <div className="-mx-4 border-t border-rule-strong md:hidden">{sorted.map((m) => <MarketListRow key={m.id} m={m} />)}</div>
        </>
      )}
      <p className="mt-3 text-[11px] text-mute">Prices are YES probabilities in cents. ▲/▼ moves are measured since you opened the board.</p>
    </>
  );
}

export default function MarketsPage() {
  return (
    <Suspense fallback={<MarketTableSkeleton />}>
      <MarketsInner />
    </Suspense>
  );
}
