"use client";
import { MemoryEngine, HybridSource, type CalledClient, type Me, type EngineStorage } from "@called/core";
import { HttpClient } from "./http";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "";
/** Paper demo mode: no API configured → the whole backend runs in the browser (MemoryEngine + localStorage). */
export const IS_PAPER = !API_URL;

export type AppClient = CalledClient & {
  tick?: () => unknown;
  loginAsGuest?: () => Promise<Me>;
};

let instance: AppClient | null = null;

const PAPER_KEY = "called:paper:v1";
const browserStorage: EngineStorage = {
  load: () => { try { return localStorage.getItem(PAPER_KEY); } catch { return null; } },
  save: (v) => { try { localStorage.setItem(PAPER_KEY, v); } catch {} },
};

export function getClient(): AppClient {
  if (instance) return instance;
  if (!IS_PAPER) {
    instance = new HttpClient(API_URL);
  } else {
    instance = new MemoryEngine({ source: new HybridSource(), storage: typeof window !== "undefined" ? browserStorage : undefined });
  }
  return instance;
}

/** Remove all locally persisted paper state (engine + slip), then reload. */
export async function resetPaperData() {
  try { await (instance as unknown as { reset?: () => Promise<void> })?.reset?.(); } catch {}
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("called") && k !== "called:muted" && k !== "called:settings") keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {}
  instance = null;
  window.location.assign("/app");
}

export function newIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
