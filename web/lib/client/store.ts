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

/* ---------------- parlay slip ---------------- */
export interface SlipLeg { marketId: string; side: Side; question: string; price: number }
interface SlipState {
  legs: SlipLeg[];
  add: (l: SlipLeg) => "added" | "replaced" | "full";
  remove: (marketId: string) => void;
  clear: () => void;
}
export const useSlip = create<SlipState>()(
  persist(
    (set, get) => ({
      legs: [],
      add: (l) => {
        const legs = get().legs;
        const i = legs.findIndex((x) => x.marketId === l.marketId);
        if (i >= 0) { set({ legs: legs.map((x, j) => (j === i ? l : x)) }); return "replaced"; }
        if (legs.length >= 5) return "full";
        set({ legs: [...legs, l] });
        return "added";
      },
      remove: (id) => set({ legs: get().legs.filter((x) => x.marketId !== id) }),
      clear: () => set({ legs: [] }),
    }),
    { name: "called:slip" },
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
