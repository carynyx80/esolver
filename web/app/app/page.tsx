"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CATEGORIES, type Category, type Side } from "@called/core";
import { useMarkets } from "@/lib/client/hooks";
import { MarketCard, MarketCardSkeleton, MarketDrawer, MarketRow } from "@/components/app/market";
import { Empty, PageHeader, Segmented, cx, LiveDot } from "@/components/app/ui";
import { I } from "@/components/app/icons";

type Sort = "closing" | "volume" | "new";

function MarketsInner() {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("q") ?? "";
  const [category, setCategory] = useState<Category | undefined>(undefined);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState<Sort>("closing");
  const [search, setSearch] = useState(q);
  const [selected, setSelected] = useState<{ id: string; side?: Side } | null>(null);
  useEffect(() => setSearch(q), [q]);
  useEffect(() => {
    const v = localStorage.getItem("called:view");
    if (v === "list" || v === "grid") setView(v);
  }, []);

  const markets = useMarkets(category, q);
  const sorted = useMemo(() => {
    const list = [...(markets.data ?? [])].filter((m) => m.status === "OPEN" || m.status === "PAUSED");
    if (sort === "closing") list.sort((a, b) => Date.parse(a.closesAt) - Date.parse(b.closesAt));
    if (sort === "volume") list.sort((a, b) => b.volume - a.volume);
    return list;
  }, [markets.data, sort]);
  const selectedMarket = selected ? markets.data?.find((m) => m.id === selected.id) ?? null : null;

  return (
    <>
      <PageHeader
        title="Markets"
        sub={<span className="inline-flex items-center gap-2"><LiveDot /> Live outcome markets · instant fills from the house book</span>}
        right={
          <div className="flex items-center gap-2">
            <Segmented value={sort} onChange={setSort} options={[{ value: "closing", label: "Closing" }, { value: "volume", label: "Volume" }]} />
            <Segmented
              value={view}
              onChange={(v) => { setView(v); localStorage.setItem("called:view", v); }}
              options={[{ value: "grid", label: <I.grid width={14} height={14} aria-label="Grid" /> }, { value: "list", label: <I.list width={14} height={14} aria-label="List" /> }]}
            />
          </div>
        }
      />

      <form
        role="search"
        className="relative mb-4 md:hidden"
        onSubmit={(e) => { e.preventDefault(); router.replace(search ? `/app?q=${encodeURIComponent(search)}` : "/app"); }}
      >
        <I.search width={16} height={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search markets" aria-label="Search markets" className="h-11 w-full rounded-full border border-line bg-night pl-9 pr-3 text-sm placeholder:text-mute focus:outline-none" />
      </form>

      <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="tablist" aria-label="Categories">
        {[undefined, ...CATEGORIES].map((c) => (
          <button
            key={c ?? "all"}
            role="tab"
            aria-selected={category === c}
            onClick={() => setCategory(c)}
            className={cx("h-9 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors", category === c ? "border-white bg-white text-black" : "border-line text-white/70 hover:border-white/40 hover:text-white")}
          >
            {c ?? "All"}
          </button>
        ))}
        {q && (
          <button onClick={() => router.replace("/app")} className="h-9 shrink-0 rounded-full border border-lime/50 px-4 text-sm text-lime">
            “{q}” ✕
          </button>
        )}
      </div>

      {markets.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <MarketCardSkeleton key={i} />)}</div>
      ) : markets.isError ? (
        <Empty title="Couldn't load markets" body={(markets.error as Error).message} />
      ) : !sorted.length ? (
        <Empty icon={<I.search width={28} height={28} />} title="No markets match" body="Try another category or clear your search." />
      ) : view === "grid" ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((m) => <MarketCard key={m.id} m={m} onOpen={(mm, side) => setSelected({ id: mm.id, side })} />)}
        </div>
      ) : (
        <div className="rounded-2xl border border-line bg-night px-3">
          <div className="hidden grid-cols-[1fr_90px_90px_100px_auto] gap-3 border-b border-line px-1 py-2 text-[11px] uppercase tracking-widest text-mute md:grid">
            <span>Market</span><span className="text-right">Yes</span><span className="text-right">Volume</span><span className="text-right">Closes</span><span className="w-[104px]" />
          </div>
          {sorted.map((m) => <MarketRow key={m.id} m={m} onOpen={(mm, side) => setSelected({ id: mm.id, side })} />)}
        </div>
      )}

      <MarketDrawer market={selectedMarket} side={selected?.side} onClose={() => setSelected(null)} />
    </>
  );
}

export default function MarketsPage() {
  return (
    <Suspense fallback={null}>
      <MarketsInner />
    </Suspense>
  );
}
