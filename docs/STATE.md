# STATE

Last completed slice: 1.1 (tag p1-s11-done)
Current branch / commit: main (tag p1-s11-done)
verify status: green (typecheck, lint, test, build passing locally; CI triggered on main)

What exists now (3–6 bullets, factual):

- Everything from Slice 1.0 (`apps/web`, `packages/core`, `packages/coingecko`, `packages/db`, `packages/ingest`, CI, pre-commit hook).
- `@flux/core` implements Zod v4 environment validation (`parseEnv`, `validateServerStartupEnv`) supporting `COINGECKO_PLAN=demo|pro` with derived `COINGECKO_BASE_URL`, Neon DB URLs (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, optional `DATABASE_URL_TEST`), `CRON_SECRET`, `LOG_LEVEL`, and ingestion limit defaults.
- Typed `FluxError` hierarchy in `packages/core/src/errors.ts`: `ConfigError`, `ExternalApiError`, `SchemaDriftError`, `RateLimitError`, and `NotImplementedError` (throw convention documented in ADR-007).
- Structured JSON logger factory (`createLogger`, `redactText`) using `pino` with `runId`/`job` bindings and multi-layer redaction (Pino path `redact`, error serializer sanitization, and `streamWrite` secret/URL/Bearer/query scrubbing).
- `apps/web/instrumentation.ts` runs `validateServerStartupEnv` on Node.js server startup (skipped during `NEXT_PHASE=phase-production-build`).
- `.env.example` updated with all Slice 1.1 environment variables and defaults; `tsconfig.build.json` across packages places `.tsbuildinfo` inside `dist/`.

Known issues / tech debt (with file paths):

- None recorded.

Open questions for the human:

- Please add `COINGECKO_API_KEY`, `COINGECKO_PLAN`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, and `CRON_SECRET` to your local `.env.local` before approving Slice 1.2 (`pnpm probe`). (Local dev testing before Slice 1.4 can use placeholder Postgres URLs if Neon branches aren't provisioned yet, since DB connections are not opened until Slice 1.4.)

Next slice: 1.2

Notes for the next agent (traps, quirks, things I verified):

- Do NOT run Slice 1.2 without owner approval and `.env.local` configured with `COINGECKO_API_KEY`.
- Per ADR-006 (Solana-first), Slice 1.2 probes must target the `solana` network and Solana-related CoinGecko categories specifically.
- Next.js 16 Turbopack failed when resolving `@flux/core` raw TS source files that use `.js` relative ESM imports; `apps/web/next.config.ts` resolves workspace packages to `../../packages/*/dist/index.js` via `turbopack.resolveAlias` and marks `pino` in `serverExternalPackages`. Keep `pnpm --filter "./packages/*" build` running before `pnpm --filter @flux/web build`.
- Zod v4 is installed (`4.6.7`): `ZodIssue` is deprecated in favor of `z.core.$ZodIssue`, and `.superRefine` only runs when field-level schemas succeed.
- Package `tsconfig.build.json` files set `"tsBuildInfoFile": "./dist/tsconfig.build.tsbuildinfo"` so deleting `dist/` never leaves stale `.tsbuildinfo` skipping emit.
