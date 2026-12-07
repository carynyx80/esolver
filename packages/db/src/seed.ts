/**
 * Seed: current instances of core SAMPLE_MARKETS (via PaperSource) + a demo admin user.
 *   DATABASE_URL=... pnpm --filter @called/db seed
 * Admin address: SEED_ADMIN_ADDRESS, else first of ADMIN_ADDRESSES, else a well-known demo address.
 * Idempotent (upserts).
 */
import { PaperSource, SAMPLE_MARKETS } from "@called/core";
import { disconnectPrisma, prisma } from "./index";

const DEMO_ADMIN = "0x00000000000000000000000000000000c0ffee01";

export async function seed(): Promise<{ markets: number; admin: string }> {
  const paper = new PaperSource({ markets: SAMPLE_MARKETS });
  const markets = await paper.listMarkets();
  for (const m of markets) {
    await prisma.market.upsert({
      where: { id: m.id },
      create: {
        id: m.id,
        source: m.source,
        sourceId: m.sourceId,
        question: m.question,
        category: m.category,
        closesAt: new Date(m.closesAt),
        status: m.status,
        yesPrice: m.yesPrice,
        imageEmoji: m.imageEmoji ?? null,
        curated: true,
      },
      update: { yesPrice: m.yesPrice, question: m.question },
    });
  }
  const admin = (process.env.SEED_ADMIN_ADDRESS || (process.env.ADMIN_ADDRESSES ?? "").split(",")[0] || DEMO_ADMIN).trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { address: admin } });
  if (existing) await prisma.user.update({ where: { id: existing.id }, data: { role: "ADMIN" } });
  else await prisma.user.create({ data: { address: admin, role: "ADMIN", displayName: "admin", depositNonce: 1000 } }).catch(async () => {
    // depositNonce 1000 taken → pick a free one in bucket 0 (amount-nonce matching never uses bucket 0)
    const r = await prisma.$queryRaw<{ m: number | null }[]>`SELECT MAX("depositNonce") AS m FROM "User" WHERE "depositNonce" % 1000 = 0`;
    await prisma.user.create({ data: { address: admin, role: "ADMIN", displayName: "admin", depositNonce: Number(r[0]?.m ?? 0) + 1000 } });
  });
  await prisma.setting.upsert({ where: { key: "withdrawals_killswitch" }, create: { key: "withdrawals_killswitch", value: false }, update: {} });
  return { markets: markets.length, admin };
}

const isMain = process.argv[1]?.endsWith("seed.ts");
if (isMain) {
  seed()
    .then((r) => console.log(`seeded ${r.markets} markets, admin ${r.admin}`))
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => disconnectPrisma());
}
