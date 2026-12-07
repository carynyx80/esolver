/**
 * Price cache: Redis hash when REDIS_URL is set (shared by api + worker), in-process Map otherwise.
 * The DB Market.yesPrice is always updated too, so a cache miss falls back to the DB.
 */
import type { Redis } from "ioredis";
import type { MarketStatus } from "@called/core";

export interface PriceEntry { id: string; yesPrice: number; status: MarketStatus; t: number }

export interface PriceCache {
  setMany(entries: PriceEntry[]): Promise<void>;
  getAll(): Promise<PriceEntry[]>;
  close(): Promise<void>;
}

export class MemoryPriceCache implements PriceCache {
  private m = new Map<string, PriceEntry>();
  async setMany(entries: PriceEntry[]) { for (const e of entries) this.m.set(e.id, e); }
  async getAll() { return [...this.m.values()]; }
  async close() {}
}

const KEY = "called:prices";

export class RedisPriceCache implements PriceCache {
  constructor(private redis: Redis) {}
  async setMany(entries: PriceEntry[]) {
    if (!entries.length) return;
    const args: string[] = [];
    for (const e of entries) args.push(e.id, JSON.stringify(e));
    await this.redis.hset(KEY, ...args);
    await this.redis.expire(KEY, 3600);
  }
  async getAll() {
    const h = await this.redis.hgetall(KEY);
    return Object.values(h).map((v) => JSON.parse(v) as PriceEntry);
  }
  async close() { this.redis.disconnect(); }
}

export async function createPriceCache(redisUrl?: string): Promise<PriceCache> {
  if (!redisUrl) return new MemoryPriceCache();
  const { Redis } = await import("ioredis");
  return new RedisPriceCache(new Redis(redisUrl, { maxRetriesPerRequest: 3, lazyConnect: false }));
}
