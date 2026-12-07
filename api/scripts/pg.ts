/**
 * Dev/test Postgres without Docker: PGlite (WASM Postgres) exposed over the PG wire protocol
 * via @electric-sql/pglite-socket, so Prisma can connect with a normal DATABASE_URL.
 *
 *   pnpm --filter @called/api exec tsx scripts/pg.ts [port] [dataDir]
 *
 * PGlite is ONE backend session shared by every client: use `?connection_limit=1&pgbouncer=true` (unnamed
 * prepared statements, otherwise successive Prisma clients collide on "prepared statement s1 already exists").
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

export interface PgHandle { url: string; port: number; stop(): Promise<void> }

export async function startPg(opts: { port?: number; dataDir?: string } = {}): Promise<PgHandle> {
  const port = opts.port ?? 54329;
  const db = opts.dataDir ? new PGlite(opts.dataDir) : new PGlite();
  await db.waitReady;
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1" });
  await server.start();
  const url = `postgresql://postgres:postgres@127.0.0.1:${port}/postgres?connection_limit=1&pgbouncer=true&pool_timeout=60&connect_timeout=30&sslmode=disable`;
  return {
    url,
    port,
    async stop() {
      await server.stop();
      await db.close();
    },
  };
}

const isMain = import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("scripts/pg.ts");
if (isMain) {
  const port = Number(process.argv[2] ?? 54329);
  const h = await startPg({ port, dataDir: process.argv[3] });
  console.log(`PGlite listening. DATABASE_URL="${h.url}"`);
  const stop = async () => { await h.stop(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
