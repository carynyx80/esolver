# Verified integration facts (researched 2026-12-07)

VERIFIED = called live. DOCUMENTED = seen in docs only.

## Hyperliquid HIP-4 outcome markets (live on mainnet)
- Info API: `POST https://api.hyperliquid.xyz/info` (testnet `https://api.hyperliquid-testnet.xyz/info`). CORS `*` — browser fetch works. VERIFIED
- Encoding: `enc = 10*outcome + side` (side 0 = Yes, 1 = No). Trading coin `#<enc>`, balance token `+<enc>`, asset id `100000000 + enc`.
- List: `{"type":"outcomeMeta"}` → `{outcomes, questions, deployers, feeScale}`.
  - outcome: `{"outcome":62050,"name":"Recurring","description":"class:priceBinary|underlying:ETH|expiry:20261208-0600|targetPrice:1484.8|period:1d","sideSpecs":[{"name":"Yes"},{"name":"No"}],"quoteToken":"USDC"}`
  - question: `{"question":785,"name":"template:sportsContestResult","description":"competition:UEFA Champions League|participantA:..|participantB:..|scheduledStart:20261208-1745|resolutionDeadline:..","fallbackOutcome":60056,"namedOutcomes":[60057,60058,60059],"settledNamedOutcomes":[]}`
  - No plain question/expiry field: parse pipe-delimited `key:value` description. Times are `YYYYMMDD-HHMM` UTC. Build human question text yourself (e.g. "ETH above $1,484.80 on Dec 8 06:00 UTC?").
- Mids: `{"type":"allMids"}` includes `"#114920":"0.0864"`.
- Book: `{"type":"l2Book","coin":"#114920"}` → `{coin,time,levels:[[{px,sz,n}...bids],[...asks]]}`. Yes/No share a merged book (buy Yes @p == sell No @1-p).
- Resolution: `{"type":"settledOutcome","outcome":62040}` → `{spec, settleFraction:"1.0", details}` or `null` if unsettled. settleFraction 1 → YES, 0 → NO, otherwise treat as VOID (refund).
- Orders: standard Exchange `order` action, `a = 100000000 + enc`, IOC: `{"a":..,"b":true,"p":"0.42","s":"10","r":false,"t":{"limit":{"tif":"Ioc"}}}`. Whole-share sizes, ≤5 decimal prices.
- TS SDK `@nktkas/hyperliquid` (latest 0.33.x): `InfoClient.outcomeMeta()`, `InfoClient.settledOutcome({outcome})`, `ExchangeClient.order({orders:[...], grouping:"na"})`. Recurring markets get NEW outcome ids each instance — never hardcode.

## Elysium (chainId 99901, Kinetiq Arbitrum Orbit L2 settling to HyperEVM)
- RPC `https://rpc.elysium.kinetiq.xyz` (VERIFIED, CORS *). Alchemy: `https://elysium-mainnet.g.alchemy.com/v2/{KEY}`. No public WS → poll logs over HTTP.
- Explorer `https://elysium.kinetiq.xyz/explorer` (tx: `/tx/<hash>`, address `/address/<addr>` — DOCUMENTED). Gas token HYPE (18).
- USDC (bridged) `0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65`, 6 decimals VERIFIED.
- WHYPE `0xbA876237B0F021A6c6D852d6c26E107997cC5E81`; KNTQ `0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0`.
- Uniswap v4: PoolManager `0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1`, UniversalRouter `0x1B341FDD55d56F8E08409A2C25DDFad93Eb03C1a`, Quoter `0x379F556c5a748BD7Cc9baF0F7A344094Ac1814f5`, StateView `0x27eD73aE0652fdCf71d6793412A7525f32bE9dfE`, Permit2 `0x000000000022D473030F116dDEE9F6B43aC78BA3`.
- Montra = launchpad on v4 pools (hook `0x6b1216a40b65c83e9c9e18a562c446697b8cf8ec`); no separate router found → swap via Universal Router with Montra pool key (configurable).
- Testnet chain 99801, RPC `https://testnet-rpc.elysium.kinetiq.xyz`.

## Polymarket (read-only)
- Gamma `GET https://gamma-api.polymarket.com/markets?active=true&closed=false&limit=N` — `outcomes`/`outcomePrices` are JSON strings. CORS *.
- CLOB `GET https://clob.polymarket.com/midpoint?token_id=<id>`.
