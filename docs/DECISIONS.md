# Architecture Decision Records (ADRs)

## ADR-001: Phase 1 Core Technology Stack

- **Status:** Accepted (Slice 1.0)
- **Context:** Flux requires a strict, testable, serverless-compatible TypeScript codebase with clean separation between framework-free domain packages and the Next.js App Router API shell.
- **Decision:** Adopt the stack from `docs/BUILD_PLAN.md` section 3:
  - Language: TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
  - Monorepo: `pnpm` workspaces (`apps/*`, `packages/*`).
  - App shell: Next.js App Router (route handlers only in Phase 1).
  - ORM & migrations: Drizzle ORM and `drizzle-kit` (introduced in slice 1.4).
  - Validation: Zod.
  - Testing: Vitest.
  - Lint and format: **Biome** (chosen over ESLint + Prettier for single-tool speed).
  - Logging: `pino` structured JSON (introduced in slice 1.1).
  - CI: GitHub Actions running `pnpm verify` on PRs and `main`.
- **Consequences:** All domain logic lives in `packages/*`; `apps/web` stays a thin HTTP boundary.

## ADR-002: Node 24 LTS and Corepack pnpm Runtime

- **Status:** Accepted — overrides `docs/BUILD_PLAN.md` (Slice 1.0)
- **Context:** `docs/BUILD_PLAN.md` originally listed Node 22 LTS, while the project owner's local and target runtime is Node 24 LTS.
- **Decision:** Pin **Node 24 LTS** (`24` in `.nvmrc`, `24.x` in `engines.node`, `node-version: 24` in CI). Activate `pnpm` via Corepack and pin `packageManager` (`pnpm@12.11.2`) in root `package.json`.
- **Consequences:** Local dev, CI, and Vercel project settings must use Node 24 LTS; do not pin Node 22.

## ADR-003: Neon Postgres Branches (`dev` and `test`) Without Docker

- **Status:** Accepted — overrides `docs/BUILD_PLAN.md` (Slice 1.0)
- **Context:** `docs/BUILD_PLAN.md` originally referenced local Postgres in Docker and `docker-compose.yml`. Docker is not used in this setup.
- **Decision:** Use Neon Postgres with two branches (`dev` and `test`) configured via `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, and `DATABASE_URL_TEST`. Do not create `docker-compose.yml`. GitHub Actions CI will run a Postgres service container for DB integration tests starting in slice 1.4. No database implementation or migration work happens before slice 1.4.
- **Consequences:** All DB tooling and tests rely on Neon connection strings locally and Postgres service containers in CI, never Docker Compose.

## ADR-004: GitHub Repository, Vercel Hobby Constraints, and Deferred Cron Config

- **Status:** Accepted — overrides `docs/BUILD_PLAN.md` (Slice 1.0; visibility updated in Slice 1.2)
- **Context:** Deployment targets Vercel, with owner-managed project linking and environment variables.
- **Decision:** Host source in GitHub repo `Zlatan327/flux` (initially private, changed to public per owner request). The project owner links Vercel and sets Vercel environment variables manually. Target **Vercel Hobby**, meaning any cron schedule configured later must be valid for **daily-only** execution. Do not add `vercel.json` or cron config before slice 1.7.
- **Consequences:** Ingestion scheduling must assume daily-only cron on Vercel Hobby (while keeping endpoints scheduler-agnostic per section 3).

## ADR-005: CoinGecko Plan Configuration, Hackathon Window, and Secret Hygiene

- **Status:** Accepted (Slice 1.0; amended Slice 1.2)
- **Context:** Flux targets the CoinGecko hackathon **Analyst** plan while keeping support for both Demo and Pro tiers.
- **Decision:** Support `COINGECKO_PLAN=demo|pro` in environment configuration (`pro` -> `https://pro-api.coingecko.com`, `demo` -> `https://api.coingecko.com`). The hackathon **Analyst** plan key expires on **31 December 2026**, and the fallback plan after expiration (or if downgraded) is **Demo** (`COINGECKO_PLAN=demo`). The project owner manages `COINGECKO_API_KEY` in gitignored `.env.local` and Vercel env vars. Agents must never ask for keys in chat, print keys, or commit `.env.local`. `.env.example` stays current.
- **Consequences:** Ingestion budgets and endpoint usage must remain compatible with falling back to the Demo plan after 31 December 2026 if not renewed.

## ADR-006: Solana-First Scope with Network-Keyed Data Model

- **Status:** Accepted (Slice 1.0)
- **Context:** Flux is built for _"Long Tail: A CoinGecko API Hackathon on Solana"_, while intending to support multiple ecosystems long-term.
- **Decision:** Scope hackathon probes and tracked categories/pools **Solana-first** (starting in slice 1.2, probe the `solana` network and Solana-related CoinGecko categories). Key all network-scoped schemas and tables by `network` so additional chains can be added later without schema migrations.
- **Consequences:** Slice 1.2 fixtures, slice 1.4 schemas, and slice 1.5 opportunity seeds center on Solana while preserving multi-chain extensibility.

## ADR-007: Consistent Throw Convention with Typed `FluxError` Hierarchy

- **Status:** Accepted (Slice 1.1)
- **Context:** `docs/BUILD_PLAN.md` slice 1.1 asks to choose either a `Result<T, E>` wrapper or consistent throw conventions and document the choice. Downstream slices explicitly specify throwing (`SchemaDriftError` in slice 1.3, `NotImplementedError` in `AGENTS.md`).
- **Decision:** Standardize on throwing typed subclasses of `FluxError` (`ConfigError`, `ExternalApiError`, `SchemaDriftError`, `RateLimitError`, `NotImplementedError`) across all packages rather than wrapping return values in `Result<T, E>`. Boundary parsers validate once via Zod and throw `ConfigError` or `SchemaDriftError` immediately on failure; route handlers translate `FluxError` subclasses at the HTTP edge.
- **Consequences:** Internal functions work purely with validated domain types without unwrapping boilerplate, while error handling remains exhaustive via `instanceof` checks and structured `code` / `retryable` properties.

## ADR-008: Startup Environment Validation in `instrumentation.ts` (Non-Fatal to `/api/health`)

- **Status:** Accepted (Slice 1.2; clarifies Slice 1.1 implementation)
- **Context:** Next.js App Router runs `register()` in `apps/web/instrumentation.ts` on server startup. If `register()` throws an uncaught error, Next.js aborts server initialization and causes all routes—including `GET /api/health`—to return `500 Internal Server Error`. At the same time, Slice 1.1 requires logging a clear, complete `ConfigError` at startup when variables are missing, and `/api/health` requires neither CoinGecko nor Postgres.
- **Decision:** In `apps/web/instrumentation.ts`, invoke `validateServerStartupEnv(process.env)` only when `NEXT_RUNTIME === "nodejs"` (which skips validation when `NEXT_PHASE === "phase-production-build"`). Catch `ConfigError` in `register()` and log its full multi-issue message once via `console.error` without crashing server startup, so `GET /api/health` still responds `200 { ok: true, version, commit }` even when CoinGecko or database variables are missing. Operational route handlers and CLI scripts that call `parseEnv()` continue to throw `ConfigError` loudly.
- **Consequences:** Missing or invalid environment variables are surfaced clearly once in server startup logs, while `/api/health` stays reachable for deployment and liveness checks.

## ADR-009: Provisional Ingestion and Rate-Limit Defaults

- **Status:** Provisional — pending Slice 1.2 live API measurements (recorded Slice 1.2 for Slice 1.1 schema)
- **Context:** `@flux/core`'s `parseEnv` schema defines defaults for logging, ingestion cadence, execution budgets, and CoinGecko request rate limits before Slice 1.2 has probed the live Analyst plan's credit quota and rate-limit behavior.
- **Decision:** Set the following provisional defaults in `packages/core/src/env.ts` and `.env.example`:
  - `LOG_LEVEL`: `"info"`
  - `INGEST_INTERVAL`: `"daily"` (valid for Vercel Hobby daily-only cron per ADR-004)
  - `INGEST_MAX_CATEGORIES`: `10` (allowed range: `1..200`)
  - `INGEST_TIME_BUDGET_MS`: `240000` (4 minutes; allowed range: `1000..800000`, leaving margin under Vercel Hobby's 300s limit)
  - `INGEST_DAILY_CREDIT_BUDGET`: `500` (enforced `<= INGEST_MONTHLY_CREDIT_BUDGET`)
  - `INGEST_MONTHLY_CREDIT_BUDGET`: `10000` (conservative Demo-compatible baseline)
  - `COINGECKO_RATE_LIMIT_PER_MIN`: `30` (allowed range: `1..1000`, conservative floor per `docs/BUILD_PLAN.md` section 3)
- **Consequences:** All defaults above remain provisional until Slice 1.2 measures the hackathon Analyst plan's actual `/key` quota, endpoint credit costs, and rate limits in `docs/api-probes/FINDINGS.md`, while respecting the Demo fallback cap after 31 December 2026 (ADR-005).
