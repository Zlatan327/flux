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

- **Status:** Accepted — overrides `docs/BUILD_PLAN.md` (Slice 1.0)
- **Context:** Deployment targets Vercel, with owner-managed project linking and environment variables.
- **Decision:** Host source in private GitHub repo `Zlatan327/flux`. The project owner links Vercel and sets Vercel environment variables manually. Target **Vercel Hobby**, meaning any cron schedule configured later must be valid for **daily-only** execution. Do not add `vercel.json` or cron config before slice 1.7.
- **Consequences:** Ingestion scheduling must assume daily-only cron on Vercel Hobby (while keeping endpoints scheduler-agnostic per section 3).

## ADR-005: CoinGecko Plan Configuration and Secret Hygiene

- **Status:** Accepted (Slice 1.0)
- **Context:** Flux targets the CoinGecko hackathon plan while keeping support for both Demo and Pro tiers.
- **Decision:** Support `COINGECKO_PLAN=demo|pro` in environment configuration (`pro` -> `https://pro-api.coingecko.com`, `demo` -> `https://api.coingecko.com`). The project owner manages `COINGECKO_API_KEY` in gitignored `.env.local` and Vercel env vars. Agents must never ask for keys in chat, print keys, or commit `.env.local`. `.env.example` stays current.
- **Consequences:** Slice 1.2 waits for the owner-supplied `.env.local` before executing live probes.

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
