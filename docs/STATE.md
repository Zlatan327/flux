# STATE

Last completed slice: 1.2 (tag p1-s12-done)
Current branch / commit: main (tag p1-s12-done)
verify status: green (typecheck, lint, test, build passing locally; CI triggered on main)

What exists now (3–6 bullets, factual):

- ADR-008 (non-fatal `instrumentation.ts` startup validation preserving `GET /api/health` 200), ADR-009 (provisional defaults), and ADR-004/ADR-005 amendments recorded in `docs/DECISIONS.md` (commit `b52dc47`).
- Live CoinGecko probe runner `scripts/probe.ts` (`pnpm probe <name>`) with strict secret redaction and Node 24 native execution, using `parseCoinGeckoEnv` from `@flux/core`.
- Redacted live probe records saved under `docs/api-probes/` for `/key`, `/coins/categories`, `/coins/markets`, `/search/trending`, `/coins/solana/market_chart`, `/onchain/networks`, `/onchain/networks/{solana,base}/{trending_pools,pools,pools/{addr}}`, `/onchain/categories`, `/onchain/categories/pump-fun/pools`, error cases, and `rate-limit`.
- `docs/api-probes/FINDINGS.md` answers every Phase 2 data question and documents all observed schemas, nullable fields, units, pagination, headers, credit consumption, and measured 429 threshold (`500` req/min).
- Representative redacted fixtures extracted from live responses and committed under `packages/coingecko/fixtures/`.

Known issues / tech debt (with file paths):

- `ADR-009` provisional defaults (`COINGECKO_RATE_LIMIT_PER_MIN=30`, `INGEST_MONTHLY_CREDIT_BUDGET=10000`) remain conservative until owner decides whether to raise them for the hackathon Analyst window (`500` rpm / `500,000` credits/month through 31 Dec 2026) or keep Demo-fallback margins (ADR-005).
- `solana-ecosystem` category returns `null` for `market_cap`, `market_cap_change_24h`, and `volume_24h` on `/coins/categories` (367/782 categories are null at rollup level), so Slice 1.5/1.6 must rely on non-null Solana vertical categories (`solana-meme-coins`, `pump-fun`, `depin`, `ai-agents`, `decentralized-perpetuals`, etc.) and/or constituent coin aggregation.

Open questions for the human:

- Review `docs/api-probes/FINDINGS.md`: since the hackathon Analyst plan provides `500` req/min and `500,000` credits/month (until 31 Dec 2026, then Demo fallback), do you want to raise `ADR-009` defaults (`COINGECKO_RATE_LIMIT_PER_MIN`, `INGEST_MAX_CATEGORIES`, `INGEST_DAILY_CREDIT_BUDGET`, `INGEST_MONTHLY_CREDIT_BUDGET`) or keep Demo-safe caps?

Next slice: 1.3

Notes for the next agent (traps, quirks, things I verified):

- Do NOT invent schemas from memory in Slice 1.3; derive all Zod schemas directly from `packages/coingecko/fixtures/*.json` and `docs/api-probes/FINDINGS.md`.
- Rate-limit `429` responses return plain text `"Throttled\n"` (not JSON) and use `x-ratelimit-reset` (`YYYY-MM-DD HH:mm:ss +0000`) rather than `Retry-After`; `200` responses carry no `x-ratelimit-*` headers.
- Error payload shapes differ across endpoints: `10002` nests under `status`, `10010` places `error_code` at the top level, `/coins/markets` 404 returns `{ status: 404, error }`, and `/onchain/*` 404 returns `{ status: { timestamp, error_code, error_message } }`.
- `/search/trending` includes `rwas` alongside `coins`, `nfts`, and `categories`; `coins[].item.data.market_cap` is a formatted USD string (`"$..."`), while `categories[].data.market_cap` is a number and `categories[].coins_count` is a string.
- `/onchain/networks/{net}/*` encodes prices, reserves, volumes, FDV, and market cap as decimal strings and uses nested `volume_usd`/`transactions`, whereas `/onchain/categories/{cat}/pools` returns flat `h24_volume_usd` and `h24_tx_count`.
