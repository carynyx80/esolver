"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Side } from "@called/core";

/* ---------------- toasts ---------------- */
export type ToastKind = "success" | "error" | "info" | "win";
export interface Toast { id: number; kind: ToastKind; title: string; body?: string }
interface ToastState { toasts: Toast[]; push: (t: Omit<Toast, "id">) => void; dismiss: (id: number) => void }
let tid = 0;
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push: (t) => {
    const id = ++tid;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), t.kind === "error" ? 6000 : 3500);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));
export const toast = {
  success: (title: string, body?: string) => useToasts.getState().push({ kind: "success", title, body }),
  error: (title: string, body?: string) => useToasts.getState().push({ kind: "error", title, body }),
  info: (title: string, body?: string) => useToasts.getState().push({ kind: "info", title, body }),
  win: (title: string, body?: string) => useToasts.getState().push({ kind: "win", title, body }),
};
export function errMsg(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as { message: unknown }).message);
  return "Something went wrong";
}

/* ---------------- settings ---------------- */
export const MUTED_KEY = "called:muted";
interface SettingsState {
  defaultStake: number; // dollars
  defaultPrivate: boolean;
  setDefaultStake: (n: number) => void;
  setDefaultPrivate: (b: boolean) => void;
}
export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      defaultStake: 10,
      defaultPrivate: false,
      setDefaultStake: (n) => set({ defaultStake: n }),
      setDefaultPrivate: (b) => set({ defaultPrivate: b }),
    }),
    { name: "called:settings" },
  ),
);

/** mute is shared with the homepage cinematic via a raw localStorage key */
export function readMuted(): boolean {
  if (typeof window === "undefined") return false;
  try { const v = localStorage.getItem(MUTED_KEY); return v === "1" || v === "true"; } catch { return false; }
}
export function writeMuted(m: boolean) {
  try { localStorage.setItem(MUTED_KEY, m ? "1" : "0"); } catch {}
}

/* ---------------- bet slip ---------------- */
/**
 * The docked bet slip. Every YES/NO price button in the app adds a selection here.
 * Single: each selection is its own bet (the `active` one is expanded). Parlay: 2–5 selections combined.
 */
export interface SlipLeg { marketId: string; side: Side; question: string; price: number }
export type SlipMode = "single" | "parlay";
export type SlipResult = "added" | "replaced" | "removed" | "full";
interface SlipState {
  legs: SlipLeg[];
  mode: SlipMode;
  active: string | null;          // marketId expanded in Single
  singleAmount: number;           // dollars
  parlayAmount: number;           // dollars
  anon: boolean | null;           // null → follow settings default
  sheet: boolean;                 // mobile bottom sheet open (not persisted)
  add: (l: SlipLeg) => "added" | "replaced" | "full";
  /** price-button behaviour: same market+side again removes it */
  toggle: (l: SlipLeg) => SlipResult;
  remove: (marketId: string) => void;
  clear: () => void;
  setMode: (m: SlipMode) => void;
  setActive: (id: string | null) => void;
  setSingleAmount: (n: number) => void;
  setParlayAmount: (n: number) => void;
  setAnon: (b: boolean) => void;
  setSheet: (b: boolean) => void;
}
export const useSlip = create<SlipState>()(
  persist(
    (set, get) => ({
      legs: [],
      mode: "single",
      active: null,
      singleAmount: 0,
      parlayAmount: 0,
      anon: null,
      sheet: false,
      add: (l) => {
        const legs = get().legs;
        const i = legs.findIndex((x) => x.marketId === l.marketId);
        if (i >= 0) { set({ legs: legs.map((x, j) => (j === i ? l : x)), active: l.marketId }); return "replaced"; }
        if (legs.length >= 5) return "full";
        set({ legs: [...legs, l], active: l.marketId });
        return "added";
      },
      toggle: (l) => {
        const cur = get().legs.find((x) => x.marketId === l.marketId);
        if (cur && cur.side === l.side) { get().remove(l.marketId); return "removed"; }
        return get().add(l);
      },
      remove: (id) => {
        const legs = get().legs.filter((x) => x.marketId !== id);
        const active = get().active === id ? legs[legs.length - 1]?.marketId ?? null : get().active;
        set({ legs, active });
      },
      clear: () => set({ legs: [], active: null }),
      setMode: (mode) => set({ mode }),
      setActive: (active) => set({ active }),
      setSingleAmount: (singleAmount) => set({ singleAmount }),
      setParlayAmount: (parlayAmount) => set({ parlayAmount }),
      setAnon: (anon) => set({ anon }),
      setSheet: (sheet) => set({ sheet }),
    }),
    {
      name: "called:slip",
      version: 2,
      migrate: (old) => ({ ...(old as object) }) as SlipState,
      partialize: (s) => ({ legs: s.legs, mode: s.mode, active: s.active, singleAmount: s.singleAmount, parlayAmount: s.parlayAmount, anon: s.anon }) as unknown as SlipState,
    },
  ),
);

/* ---------------- ui ---------------- */
interface UiState { drawer: boolean; setDrawer: (b: boolean) => void; signIn: boolean; setSignIn: (b: boolean) => void }
export const useUi = create<UiState>((set) => ({
  drawer: false,
  setDrawer: (b) => set({ drawer: b }),
  signIn: false,
  setSignIn: (b) => set({ signIn: b }),
}));
