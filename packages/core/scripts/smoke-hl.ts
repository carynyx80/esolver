// Live smoke: pnpm dlx tsx packages/core/scripts/smoke-hl.ts
import { HyperliquidSource } from "../src/sources/hyperliquid";

const src = new HyperliquidSource({ maxMarkets: 1000 });
const markets = await src.listMarkets();
const byCat: Record<string, number> = {};
for (const m of markets) byCat[m.category] = (byCat[m.category] ?? 0) + 1;
console.log(`HyperliquidSource.listMarkets(): ${markets.length} markets`, byCat);
const firstPerCat = [...new Map(markets.map((m) => [m.category, m])).values()];
const sports = markets.filter((m) => m.category === "Sports");
const pick = [...new Set([...firstPerCat, sports[0], sports[Math.floor(sports.length / 2)], sports.at(-1), ...markets])].filter(Boolean).slice(0, 5) as typeof markets;
for (const m of (process.argv.includes("--all") ? markets : pick)) console.log(`  [${m.category}] ${m.question}  yes=${m.yesPrice}  closes=${m.closesAt}  (${m.id})`);
