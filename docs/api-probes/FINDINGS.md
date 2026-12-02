# CoinGecko API Reality Probe Findings (Slice 1.2)

Probed live on **2026-12-02** against the CoinGecko Hackathon **Analyst** key (`COINGECKO_PLAN=pro`, host `https://pro-api.coingecko.com`, auth header `x-cg-pro-api-key`, valid through **31 December 2026**, fallback Demo per ADR-005). All raw redacted responses are stored under `docs/api-probes/<endpoint>/`, and representative redacted fixtures live under `packages/coingecko/fixtures/`.

---

## Executive Answers for Phase 2 Design

### 1. Can 7d and 30d category volume and market-cap change be fetched directly, or must they be derived from snapshots?

**They must be derived from our own stored snapshots (or approximated via backfill from constituent coins).**

- `GET /api/v3/coins/categories` returns **only** current `market_cap`, `market_cap_change_24h`, and `volume_24h` (plus `updated_at`, `content`, `top_3_coins_id`, `top_3_coins`). There are **no** 7d or 30d category-level fields anywhere on `/coins/categories`.
- `GET /api/v3/search/trending` categories include only `market_cap_1h_change` and `data.market_cap_change_percentage_24h` (by fiat/crypto currency).
- By contrast, **constituent coins** via `GET /api/v3/coins/markets?category=...&price_change_percentage=24h,7d,30d` **do** return `price_change_percentage_7d_in_currency` and `price_change_percentage_30d_in_currency` directly (for price, not category volume), and `GET /api/v3/coins/{id}/market_chart?vs_currency=usd&days=...&interval=daily` returns daily coin market cap and volume series for backfilling approximate category histories.
- **Important Solana nuance:** In the live `782`-category response, `solana-ecosystem` itself returned `market_cap: null`, `market_cap_change_24h: null`, `volume_24h: null`, and `updated_at: null` (alongside 367/782 categories with null rollup figures), whereas `GET /api/v3/coins/markets?category=solana-ecosystem` returned `250+` constituent coins (`total: "6187"` header). Targeted Solana/vertical categories (`solana-meme-coins`, `token-2022`, `pump-fun`, `depin`, `ai-agents`, `decentralized-perpetuals`, `liquid-staking-tokens`, `restaking`, `real-world-assets-rwa`, `prediction-markets`) have non-null category `market_cap` and `volume_24h`.

### 2. Which on-chain endpoints are available on this plan?

**All probed on-chain DEX endpoints are available (HTTP 200) on the hackathon Analyst plan:**

- `GET /api/v3/onchain/networks` (paginated list; `solana`, `base`, `eth` verified)
- `GET /api/v3/onchain/networks/{network}/trending_pools` (verified on `solana` and `base`, 20 pools)
- `GET /api/v3/onchain/networks/{network}/pools` (paginated top pools; verified on `solana` pages 1–2 and `base` page 1, 20 pools/page)
- `GET /api/v3/onchain/networks/{network}/pools/{address}` (pool detail with `reserve_in_usd`, `volume_usd`, `transactions`, `pool_fee_percentage`, `locked_liquidity_percentage`; verified on `solana` and `base`)
- `GET /api/v3/onchain/categories` (50 on-chain categories)
- `GET /api/v3/onchain/categories/{category_id}/pools` (verified on `pump-fun`, 20 pools)

_Fallback caveat (ADR-005):_ Availability of these on-chain endpoints under `COINGECKO_PLAN=demo` after the 31 December 2026 hackathon key expiration was not tested with a Demo key.

### 3. How much history exists?

- **Coin-level daily market history (`/coins/{id}/market_chart`):** Full history works on the Analyst plan. Probing `solana` with `days=max&interval=daily` returned **2,429 daily points** spanning **`2020-04-10T00:00:00.000Z` to `2026-12-02T09:46:50.000Z`** (~6.6 years). `days=365&interval=daily` returned `366` points; `days=30&interval=daily` returned `31` points; `days=30` without `interval` returned `721` hourly points (`3600000 ms` step).
- **Category-level and on-chain pool history:** **Zero pre-existing category snapshot series** exist in `/coins/categories` or `/onchain/*` pool snapshots — category/pool time-series history begins only when Flux's ingestion starts (supplemented by constituent-coin `market_chart` backfill clearly marked `source = 'backfill'` in Slice 1.6).

---

## Plan Quota, Rate Limits, Headers, and Credit Accounting

- **Endpoint `/api/v3/key`:**
  - `plan`: `"Other"` (Hackathon Analyst allocation)
  - `rate_limit_request_per_minute`: `500`
  - `monthly_call_credit`: `500000` (`api_key_monthly_call_credit: 500000`)
- **Measured request rate before `429`:**
  - Probe `pnpm probe rate-limit --max-requests=650 --concurrency=50` sent **540** concurrent requests to `GET /api/v3/ping` over `4,966 ms` (~6,524 RPM burst).
  - Status counts: `495` × `200`, `45` × `429`. First `429` occurred at **request #496** (`4,589 ms` elapsed) after 4 authenticated calls earlier in the same UTC minute window -> **exact 500 calls/minute ceiling** matching `/api/v3/key`.
- **Rate-limit headers & `429` behavior:**
  - HTTP `200` responses include **no** `x-ratelimit-*` headers (only Cloudflare/caching headers such as `cf-ray`, `cf-cache-status`, `cache-control`, `etag`, `x-runtime`, and `access-control-expose-headers: link, per-page, total`).
  - HTTP `429` responses emit:
    - `x-ratelimit-limit: 500`
    - `x-ratelimit-remaining: 0`
    - `x-ratelimit-reset: 2026-12-02 09:53:00 +0000` (UTC timestamp string; **no** `Retry-After` header was present!)
    - Plain-text body: `"Throttled\n"` (not JSON!).
- **Observed credit consumption (reconciled via `/api/v3/key` before/after calls):**
  - Baseline `0` -> `19` after 18 non-`/key` `200` responses + initial `/key` (`1` credit per `200`, `/key` reports the pre-increment count before counting itself).
  - `errors` batch (`21` -> `22`, +1 for `/key` itself): `401` (`missing-key`, `wrong-header`) and `404` (`invalid-param`, `invalid-pool`) added **0** credits.
  - `rate-limit` burst (`22` -> `518`): `495` × `200` + pre-burst `/key` (`1`) = `+496` -> `518`; all `46` × `429` responses (`45` on `/ping` + `1` on `/key`) added **0** credits.
  - _Client design note (Slice 1.3/1.6):_ Even though 4xx/429s did not debit credits on this key, keep the local credit ledger conservative (log all attempted calls) and calibrate **ADR-009**'s provisional defaults (`COINGECKO_RATE_LIMIT_PER_MIN=30`, `INGEST_MONTHLY_CREDIT_BUDGET=10000`) depending on whether you want headroom for the post-Dec 31 Demo fallback or want to raise limits during the hackathon Analyst window.

---

## Endpoint-by-Endpoint Findings

| Endpoint                                            | Plan Status   | Credits | Cache Headers                         | Rate Headers on 200                        | Fixture                                     |
| :-------------------------------------------------- | :------------ | :------ | :------------------------------------ | :----------------------------------------- | :------------------------------------------ |
| `GET /api/v3/key`                                   | Works (`200`) | 1       | `max-age=0, private, must-revalidate` | None                                       | `key.json`                                  |
| `GET /api/v3/coins/categories`                      | Works (`200`) | 1       | `max-age=30, public, s-maxage=300`    | None                                       | `coins-categories.json`                     |
| `GET /api/v3/coins/markets`                         | Works (`200`) | 1       | `max-age=30, public, s-maxage=30`     | None (`total`, `per-page` headers present) | `coins-markets-solana.json`                 |
| `GET /api/v3/search/trending`                       | Works (`200`) | 1       | `max-age=30, public, s-maxage=600`    | None                                       | `search-trending.json`                      |
| `GET /api/v3/coins/{id}/market_chart`               | Works (`200`) | 1       | Public cached (`cf-cache-status`)     | None                                       | `market-chart-solana-daily.json`            |
| `GET /api/v3/onchain/networks`                      | Works (`200`) | 1       | `max-age=30, public, s-maxage=60`     | None                                       | `onchain-networks.json`                     |
| `GET /api/v3/onchain/networks/{net}/trending_pools` | Works (`200`) | 1       | Public cached                         | None                                       | `onchain-trending-pools-{solana,base}.json` |
| `GET /api/v3/onchain/networks/{net}/pools`          | Works (`200`) | 1       | Public cached                         | None                                       | `onchain-top-pools-{solana,base}.json`      |
| `GET /api/v3/onchain/networks/{net}/pools/{addr}`   | Works (`200`) | 1       | Public cached                         | None                                       | `onchain-pool-detail-{solana,base}.json`    |
| `GET /api/v3/onchain/categories`                    | Works (`200`) | 1       | `max-age=30, public, s-maxage=60`     | None                                       | `onchain-categories.json`                   |
| `GET /api/v3/onchain/categories/{cat}/pools`        | Works (`200`) | 1       | Public cached                         | None                                       | `onchain-category-pools-pump-fun.json`      |

### 1. `GET /api/v3/key`

- **URL:** `https://pro-api.coingecko.com/api/v3/key`
- **Fields returned:** `plan` (`string`), `rate_limit_request_per_minute` (`number`), `monthly_call_credit` (`number`), `current_total_monthly_calls` (`number`), `current_remaining_monthly_calls` (`number`), `api_key_rate_limit_request_per_minute` (`number`), `api_key_monthly_call_credit` (`number`), `api_key_current_total_monthly_calls` (`number`).
- **Nullable fields:** None observed.
- **Units/timeframes:** Monthly billing cycle counts; per-minute rate ceiling.

### 2. `GET /api/v3/coins/categories`

- **URL:** `https://pro-api.coingecko.com/api/v3/coins/categories` (no query params required).
- **Pagination:** None; returned all **782** categories in a single JSON array.
- **Fields returned:**
  - `id` (`string`, non-null)
  - `name` (`string`, non-null)
  - `market_cap` (`number | null` — **367 / 782 null**, including `solana-ecosystem`)
  - `market_cap_change_24h` (`number | null` — **415 / 782 null**, USD % change over 24h)
  - `content` (`string` — non-null in sample, can be `""` empty string!)
  - `top_3_coins_id` (`string[]`)
  - `top_3_coins` (`string[]` image URLs)
  - `volume_24h` (`number | null` — **367 / 782 null**, USD 24h volume)
  - `updated_at` (`string | null` ISO 8601 UTC timestamp — **367 / 782 null**)
- **Timeframes:** **Current + 24h only.** No 7d or 30d metrics exist on this endpoint.
- **Solana-relevant IDs verified in live response:** `solana-ecosystem` (null mcap/vol), `solana-meme-coins`, `token-2022`, `pump-fun`, `depin`, `ai-agents`, `ai-applications`, `ai-framework`, `ai-agent-launchpad`, `decentralized-perpetuals`, `liquid-staking-tokens`, `restaking`, `real-world-assets-rwa`, `prediction-markets`, `chain-abstraction`, `payment-solutions`, `privacy-blockchain`, `gaming-blockchains`.

### 3. `GET /api/v3/coins/markets`

- **URL & tested params:**
  `https://pro-api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=250&page=1&price_change_percentage=24h,7d,30d`
- **Pagination:** `per_page` tested up to `250` (`250` items returned on pages 1 and 2); response headers include `total: "6187"` and `per-page: "250"` (no `link` header).
- **Fields returned across 600 sampled coins (`solana-ecosystem` pages 1–2 + `solana-meme-coins` page 1):**
  - Core required (`0` nulls): `id`, `symbol`, `name`, `image`, `current_price`, `market_cap`, `fully_diluted_valuation`, `total_volume`, `high_24h`, `low_24h`, `circulating_supply`, `total_supply`, `ath`, `ath_change_percentage`, `ath_date`, `atl`, `atl_change_percentage`, `atl_date`, `last_updated`, `price_change_percentage_7d_in_currency`. _(Defensive note: treat `fully_diluted_valuation`, `total_supply`, `high_24h`, `low_24h`, and `price_change_percentage_7d_in_currency` as nullable in Zod schemas too, since illiquid/newly-listed coins can omit them.)_
  - Observed nullable fields:
    - `market_cap_rank`: `number | null` (54 / 600 null)
    - `price_change_24h`, `price_change_percentage_24h`, `market_cap_change_24h`, `market_cap_change_percentage_24h`, `price_change_percentage_24h_in_currency`: `number | null` (24 / 600 null)
    - `max_supply`: `number | null` (254 / 600 null)
    - `roi`: `{ times: number; currency: string; percentage: number } | null` (595 / 600 null)
    - `price_change_percentage_30d_in_currency`: `number | null` (10 / 600 null)
- **Units/timeframes:** Prices/caps/volumes in `vs_currency` (`usd`); percentage changes in percentage points (`0.0185` = `+0.0185%`); `24h`, `7d`, and `30d` supported via `price_change_percentage=24h,7d,30d`.

### 4. `GET /api/v3/search/trending`

- **URL:** `https://pro-api.coingecko.com/api/v3/search/trending`
- **Top-level keys:** `coins` (`15` items), `rwas` (`7` items — **must be tolerated/modeled**!), `nfts` (`7` items), `categories` (`6` items).
- **Key type quirks (verified):**
  - `coins[].item`: `{ id, coin_id, name, symbol, market_cap_rank, thumb, small, large, slug, price_btc, score, data }`.
    - `score` is 0-indexed rank (`0..14`).
    - `data.market_cap` and `data.total_volume` are **formatted USD strings** (e.g., `"$667,906,705"`), `data.price` is `number`, `data.price_btc` is `string`, `data.content` is `{ title: string; description: string } | null` (can be `null` or object!).
    - `data.price_change_percentage_24h` is `Record<string, number>` keyed by currency code (`usd`, `btc`, `sol`, etc.).
  - `categories[]`: `{ id: number, name, top_3_coins_images, market_cap_1h_change: number, slug: string, coins_count: string, data }`.
    - `id` is a numeric ID (not the category slug — use `slug` to map to `/coins/categories`), `coins_count` is a **numeric string** (e.g. `"18"`), and `data.market_cap` / `data.total_volume` are **numbers** (unlike `coins[]`!).
  - `rwas[]`: `{ id, name, symbol, thumb, market_cap_rank, data: { benchmark_price, spot_price, price_change_percentage_24h } }`.
  - `nfts[]`: `{ id, name, symbol, thumb, nft_contract_id, native_currency_symbol, floor_price_in_native_currency, floor_price_24h_percentage_change, data }`.

### 5. `GET /api/v3/coins/{id}/market_chart`

- **URL & tested params:**
  `https://pro-api.coingecko.com/api/v3/coins/solana/market_chart?vs_currency=usd&days={30|365|max}&interval=daily` (and `days=30` without `interval`).
- **Fields returned:** `{ prices: [timestampMs, number][], market_caps: [timestampMs, number][], total_volumes: [timestampMs, number][] }`.
- **Granularity & depth:**
  - `days=30&interval=daily`: `31` points (daily midnight UTC + latest intraday point).
  - `days=365&interval=daily`: `366` points (`2025-12-03` to `2026-12-02`).
  - `days=max&interval=daily`: `2,429` points (`2020-04-10T00:00:00Z` to `2026-12-02T09:46:50Z`).
  - `days=30` (omitting `interval`): `721` points at hourly granularity (`3600000 ms` step).

### 6. On-Chain Networks & DEX Pools (`/api/v3/onchain/...`)

- **`GET /api/v3/onchain/networks?page={n}`:**
  - Returns JSON:API `{ data: NetworkResource[], links: { first, prev, next, last } }`, `100` items/page (`100` on page 1, `21` on page 3; `links.last` points to `page=3`).
  - Verified IDs: `solana` (`name: "Solana"`, `coingecko_asset_platform_id: "solana"`), `base` (`"Base"`, `"base"`), `eth` (`"Ethereum"`, `"ethereum"`).
- **`GET /api/v3/onchain/networks/{network}/trending_pools` & `GET /api/v3/onchain/networks/{network}/pools?page={n}`:**
  - Both return `{ data: PoolResource[] }` (`20` pools per call/page; no `links` object returned, page 2 on `solana/pools` returns next 20 pools).
  - **Numeric strings!** All price, reserve, volume, FDV, market cap, and percentage-change values in `attributes` are **decimal strings** (e.g., `"reserve_in_usd": "607033.2197"`), while `transactions.*` counts (`buys`, `sells`, `buyers`, `sellers`, `unique_traders`) are integers.
  - Timeframes on pool lists & detail: `m5`, `m15`, `m30`, `h1`, `h6`, `h24` under `price_change_percentage`, `transactions`, and `volume_usd`.
  - Observed nullable fields across 120 sampled pools: `fdv_usd` (`20/120` null), `market_cap_usd` (`47/120` null). `reserve_in_usd` had `0/120` nulls.
  - `relationships`: `{ base_token: { data: { id, type } }, quote_token: { data: { id, type } }, dex: { data: { id, type } } }` (token IDs are prefixed `<network>_<address>`, e.g., `solana_So11111111111111111111111111111111111111112`).
- **`GET /api/v3/onchain/networks/{network}/pools/{address}`:**
  - Returns `{ data: PoolResource }` (no `included` by default).
  - Adds detail-only fields: `pool_name` (`string`), `pool_fee_percentage` (`string | null` — `null` on Solana PumpSwap pool, `"0.01"` on Base Uniswap pool), and `locked_liquidity_percentage` (`string | null` — `"100.0"` on Solana pool, `null` on Base pool).
- **`GET /api/v3/onchain/categories` & `GET /api/v3/onchain/categories/{category_id}/pools`:**
  - `/onchain/categories` returns `{ data: [...] }` (`50` items) with `reserve_in_usd`, `fdv_usd`, `h24_volume_usd`, `h24_tx_count`, `volume_change_percentage`.
  - **Schema difference:** `/onchain/categories/{category_id}/pools` (`pump-fun` tested, `20` pools) returns flat `h24_volume_usd` (`string`) and `h24_tx_count` (`number`) **instead of** the nested `volume_usd` and `transactions` objects returned by `/onchain/networks/{network}/pools`.

---

## Error Cases Verified

1. **Missing API key** (`pro-api.coingecko.com/api/v3/coins/categories` without header):
   - HTTP **`401`**, body: `{"status":{"error_code":10002,"error_message":"API Key Missing"}}`
2. **Wrong header for key type** (`pro-api.coingecko.com/api/v3/coins/categories` with `x-cg-demo-api-key`):
   - HTTP **`401`**, body: `{"status":{"error_code":10002,"error_message":"API Key Missing"}}`
3. **Wrong host for Pro key** (`api.coingecko.com` with Pro key):
   - On `/api/v3/coins/categories`: `api.coingecko.com` returned **`200`** (falls back to unauthenticated public endpoint behavior without failing!).
   - On Pro/Demo-gated `/api/v3/onchain/networks/solana/pools` with `x-cg-demo-api-key: <pro-key>`: HTTP **`400`**, body: `{"timestamp":"...","error_code":10010,"status":{"error_message":"If you are using Pro API key, please change your root URL from api.coingecko.com to pro-api.coingecko.com ..."}}`. _(Note: `error_code` sits at top level here rather than inside `status`.)_
4. **Invalid parameters:**
   - `/api/v3/coins/markets?vs_currency=not_a_real_currency&category=not_a_real_category` -> HTTP **`404`**, body: `{"status":404,"error":"Not Found"}`
   - `/api/v3/onchain/networks/solana/pools/invalid_pool_address_000` -> HTTP **`404`**, body: `{"status":{"timestamp":"...","error_code":404,"error_message":"Not found"}}`
5. **Rate limit exceeded:**
   - HTTP **`429`**, plain-text body `"Throttled\n"`, headers `x-ratelimit-limit: 500`, `x-ratelimit-remaining: 0`, `x-ratelimit-reset: <UTC timestamp>`.
