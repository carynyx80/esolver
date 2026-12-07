# Resolved Markets — fast prediction-market betting on Elysium

Bet Yes/No on real-world outcomes with instant fills, parlays, early cash-out, private bets, copy-callers, a streak jackpot and a token flywheel.
Liquidity and settlement come from **Hyperliquid HIP-4 outcome markets** (Polymarket read-only adapter included). All betting logic is **off-chain**: users deposit bridged USDC on **Elysium (chainId 99901)** to the company wallet, a double-entry ledger tracks everything, and a worker hedges net exposure on Hyperliquid and pays withdrawals.

> The product name lives in one constant: `APP_NAME` / `TOKEN_SYMBOL` in `packages/core/src/config.ts`.

## Repo layout

| Path | What |
|---|---|
| `web/` | Next.js 14 App Router (Vercel). Homepage, Enter App cinematic, `/app` dashboard, `/docs`, OG share images |
| `api/` | Fastify API (Railway): SIWE auth, every route in `CalledClient`, WebSocket live odds, services shared with the worker |
| `worker/` | Jobs (Railway): market sync, price refresh, deposit watcher, hedger, settlement, burn, withdrawals |
| `packages/core/` | Browser-safe engine: config, pricing, ledger builders, settlement, exposure/hedge planning, market sources, `MemoryEngine` (in-browser paper mode) |
| `packages/db/` | Prisma schema, migrations, seed |
| `docs/RESEARCH.md` | Verified Hyperliquid / Elysium / Uniswap v4 endpoints and addresses |

`packages/core/src/client.ts` (`CalledClient`) is the single contract: the api serves it over HTTP, and the web uses either `HttpClient` (when `NEXT_PUBLIC_API_URL` is set) or `MemoryEngine` (paper demo, no backend needed).

## Company wallet

Deposit wallet (Elysium mainnet): `0x0B6a2a3AB3189B7643e3B81F4e67a9aF78FBDF58`.
Its **private key goes only in the worker's Railway env** (`COMPANY_WALLET_PRIVATE_KEY`); never commit it.

## Local setup

```bash
corepack enable
pnpm install
cp .env.example .env            # fill in values; PAPER_MODE=true is the safe default
```

Run the web alone (paper demo mode, live Hyperliquid prices, no backend):

```bash
pnpm dev:web                    # http://localhost:3000
```

Full stack locally (no Docker needed; embedded Postgres via PGlite):

```bash
pnpm --filter @called/api pg 54329          # terminal 1: embedded Postgres
export DATABASE_URL="postgresql://postgres@127.0.0.1:54329/postgres?connection_limit=1&pgbouncer=true"
pnpm db:migrate && pnpm db:seed
pnpm dev:api                                # terminal 2 (EMBEDDED_WORKER=true runs jobs in-process)
pnpm dev:worker                             # or run the worker separately
NEXT_PUBLIC_API_URL=http://localhost:4000 pnpm dev:web
```

Tests:

```bash
pnpm test        # core + api unit tests
pnpm e2e         # full flow over HTTP: SIWE → deposit → bet → parlay → cash-out → hedge → settle → payout → fee split → burn → withdraw
pnpm typecheck
```

## Deploy

### Vercel (web)
1. Import the GitHub repo, **Root Directory = `web`**, framework Next.js (pnpm workspace is auto-detected).
2. Env: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_COMPANY_WALLET`, optional `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`, `NEXT_PUBLIC_ELYSIUM_RPC`.
3. Leave `NEXT_PUBLIC_API_URL` unset for paper demo mode; set it to the Railway api URL to go live.

### Railway (api + worker)
1. New project → add **Postgres** and (recommended) **Redis**.
2. Service `api` from this repo using `api/railway.json`; service `worker` using `worker/railway.json`. Both run `prisma migrate deploy` before start.
3. Set env from `.env.example` on both (`DATABASE_URL`, `REDIS_URL`, `SESSION_SECRET`, `CORS_ORIGINS=https://<your-vercel-domain>`, `SIWE_DOMAINS`, `ADMIN_ADDRESSES`, `COMPANY_WALLET_ADDRESS`, ...). Secrets (`COMPANY_WALLET_PRIVATE_KEY`, `HL_PRIVATE_KEY`) only on the worker (and api only if `EMBEDDED_WORKER=true`).
4. Seed once: `pnpm db:seed`.
5. Point Vercel's `NEXT_PUBLIC_API_URL` at the api and redeploy.

Keep `PAPER_MODE=true` until you've tested hedging and withdrawals with small amounts.

## Environment variables

See `.env.example` for comments. Web: `NEXT_PUBLIC_API_URL NEXT_PUBLIC_SITE_URL NEXT_PUBLIC_ELYSIUM_RPC NEXT_PUBLIC_COMPANY_WALLET NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`.
API/worker: `NODE_ENV PORT LOG_LEVEL DATABASE_URL REDIS_URL SESSION_SECRET SESSION_TTL_HOURS CORS_ORIGINS SIWE_DOMAINS ADMIN_ADDRESSES PAPER_MODE PAPER_FAUCET_MAX_USDC PAPER_TOKEN_PRICE_USDC MARKET_SOURCE AUTO_CURATE POLYMARKET_ENABLED EMBEDDED_WORKER HL_API_URL HL_TESTNET HL_PRIVATE_KEY HL_ACCOUNT_ADDRESS HEDGE_BATCH_MS ELYSIUM_RPC_URL CHAIN_ID USDC_ADDRESS COMPANY_WALLET_ADDRESS COMPANY_WALLET_PRIVATE_KEY DEPOSIT_CONFIRMATIONS DEPOSIT_START_BLOCK DEPOSIT_LOG_CHUNK TOKEN_ADDRESS TOKEN_DECIMALS DEX_ROUTER DEX_QUOTER BURN_POOL_KEY BURN_THRESHOLD_USDC BURN_MAX_SLIPPAGE_BPS WORKER_JOBS SEED_ADMIN_ADDRESS`.

## Money model

- Amounts are integer micro-USDC. Balances are never stored; they're the sum of ledger lines (`LedgerLine`), and every entry sums to zero.
- Fees: 1.5% bets and cash-outs, 2% parlays (`FEES` in config), split 50% burn / 30% jackpot & holders / 20% ops (`FEE_SPLIT_BPS`).
- Quotes: mid ± half-spread, fee included; idempotency key on every order; per-market exposure cap; hedges batched as IOC orders with max slippage.
- Settlement uses the source's official result (`settledOutcome` on Hyperliquid); voids refund.

## Status / not yet exercised with real funds

Verified by tests: the whole flow in paper mode (67/67 e2e checks). **Not exercised against live funds**: Hyperliquid IOC order signing, Uniswap v4 burn swap on Elysium, real USDC withdrawals and the live `getLogs` deposit scan. Hedge capital isn't unwound in the ledger after settlement yet. Test each with small amounts before turning off paper mode, and get legal advice for real-money betting in your jurisdictions.
