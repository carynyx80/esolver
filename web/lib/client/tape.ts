"use client";
import { useEffect } from "react";
import { create } from "zustand";
import type { Market } from "@called/core";

/**
 * Client-side price tape: every time market prices arrive we sample them here.
 * Powers the price-history chart on market pages and the ▲/▼ session deltas in tables.
 * Sampled since page load only (not persisted).
 */
export interface Tick { t: number; p: number }
interface TapeState {
  hist: Record<string, Tick[]>;
  record: (ms: Pick<Market, "id" | "yesPrice">[]) => void;
}
const MAX = 360;

export const useTape = create<TapeState>((set, get) => ({
  hist: {},
  record: (ms) => {
    const now = Date.now();
    const hist = { ...get().hist };
    let changed = false;
    for (const m of ms) {
      const arr = hist[m.id] ?? [];
      const last = arr[arr.length - 1];
      // sample at most every 2s; always keep a point when the price moves
      if (last && last.p === m.yesPrice && now - last.t < 15_000) continue;
      if (last && now - last.t < 2_000 && last.p === m.yesPrice) continue;
      hist[m.id] = [...arr.slice(-(MAX - 1)), { t: now, p: m.yesPrice }];
      changed = true;
    }
    if (changed) set({ hist });
  },
}));

/** Feed a list (or one) market into the tape whenever it changes. */
export function useRecordPrices(ms: Pick<Market, "id" | "yesPrice">[] | undefined) {
  const record = useTape((s) => s.record);
  useEffect(() => { if (ms?.length) record(ms); }, [ms, record]);
}

export function useHistory(id: string): Tick[] {
  return useTape((s) => s.hist[id]) ?? EMPTY;
}
const EMPTY: Tick[] = [];

/** price change since the first sample this session */
export function useSessionDelta(id: string, current: number): number {
  const first = useTape((s) => s.hist[id]?.[0]?.p);
  return first === undefined ? 0 : current - first;
}
