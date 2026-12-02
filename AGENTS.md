# AGENTS.md — Flux Engineering Rules

## Read First (Every Session, In Order)

1. `AGENTS.md` (this file)
2. `docs/BUILD_PLAN.md`
3. `docs/STATE.md`
4. `docs/DECISIONS.md`

Then run `pnpm verify` and confirm it is green before touching anything. If it is red, fix it or report it first.

## Engineering Principles (Non-Negotiable)

Real data or nothing. No fabricated API fields, no placeholder numbers, no fake "sample" responses presented as live. Every external response shape comes from a recorded real response (slice 1.2).
Validate at every boundary. All external input (CoinGecko, env, HTTP requests) passes through Zod schemas. Internal code works with typed, validated data only.
Pure core, thin shell. Business logic lives in framework-free packages. Next.js route handlers only parse, call, and respond.
Idempotent and resumable. Any job can be re-run or interrupted without corrupting data.
Fail loudly. Unknown API fields or schema drift raise structured errors and are logged. Never silently coerce.
LLMs never produce market data. Market numbers come only from the database. (Matters in Phase 3; the rule is set now.)
Small reversible steps. One slice per branch or commit group, tagged at the end.
Decisions are written down. Every non-obvious choice becomes a short ADR in docs/DECISIONS.md.

## Agent Execution Rules

- Work on **exactly one slice**; stop at the `⛔ STOP` marker; never start the next slice without explicit approval.
- Check `docs/DECISIONS.md` for approved overrides to `docs/BUILD_PLAN.md` (including Node 24 LTS, Neon Postgres branches without Docker, Vercel Hobby daily-only cron, and Solana-first network-keyed modeling).
- If an API response, field, or library behavior is not verified by a fixture or the library's installed types, say so and probe it. **Do not guess.**
- **No TODO stubs that return fake data.** An unimplemented path throws `NotImplementedError`.
- **Never edit applied migrations**; always add a new one.
- **Never commit secrets**; `.env.local` is gitignored; `.env.example` is kept current. Never ask the user to paste keys in chat or print secrets in logs/output.
- **Dependencies are added deliberately**; each new dependency is justified in the commit message.
- Nothing from Phases 2–5 is started during Phase 1 (no UI, no scoring, no auth, no LLM calls).

## Exact Commands

- `pnpm verify` — runs typecheck, lint, test, and build across the workspace (required green before every commit/tag).
- `pnpm test` — runs Vitest across workspace packages.
- `pnpm db:migrate` — runs Drizzle migrations against `DATABASE_URL_UNPOOLED` (added in slice 1.4).
- `pnpm probe` — runs API reality probes and writes redacted outputs to `docs/api-probes/` (added in slice 1.2).
- `pnpm ingest:once` — executes one full ingestion pipeline run locally against real data (added in slice 1.6).
