Flux — Build Plan
Phase 1 in full detail, with the roadmap for all phases. Written to be handed to coding agents (Antigravity with Gemini Flash / Hydrogen, Claude Opus) with hard stop points so you can switch models at any boundary.
0. How to use this document
Put this plan in the repo as docs/BUILD_PLAN.md. It is the source of truth.
The agent works on one slice at a time. A slice is a unit that ends in a verifiable, committed, working state.
At every STOP marker the agent must halt, update docs/STATE.md, commit, tag, and wait. That is the only place you switch models.
A slice is done only when pnpm verify passes and the slice's acceptance checks pass. "It looks right" is not done.
1. Roadmap (frontend is last)
| Phase   | Name   | Ends with   |
| 1   | Foundation & Data Spine   | Real CoinGecko data flowing into Postgres on a schedule, validated, observable, deployed to Vercel preview   |
| 2   | Scoring Engine   | Six scoring dimensions as pure, tested functions; ranked, explainable output from stored data   |
| 3   | Plan Engine   | 30/60/90 plan generator: templates plus schema-constrained LLM, validated milestones   |
| 4   | Product API, Accounts, Monitoring   | Auth, saved ideas and plans, change detection, material-change notifications, backend hardening   |
| 5   | Frontend   | Radar, Plan, Changes, Profile screens on top of a finished, tested API; launch checklist   |
Nothing in phases 2–5 is started during Phase 1. No UI, no scoring, no auth, no LLM calls in Phase 1.
2. Engineering principles (non-negotiable)
Real data or nothing. No fabricated API fields, no placeholder numbers, no fake "sample" responses presented as live. Every external response shape comes from a recorded real response (slice 1.2).
Validate at every boundary. All external input (CoinGecko, env, HTTP requests) passes through Zod schemas. Internal code works with typed, validated data only.
Pure core, thin shell. Business logic lives in framework-free packages. Next.js route handlers only parse, call, and respond.
Idempotent and resumable. Any job can be re-run or interrupted without corrupting data.
Fail loudly. Unknown API fields or schema drift raise structured errors and are logged. Never silently coerce.
LLMs never produce market data. Market numbers come only from the database. (Matters in Phase 3; the rule is set now.)
Small reversible steps. One slice per branch or commit group, tagged at the end.
Decisions are written down. Every non-obvious choice becomes a short ADR in docs/DECISIONS.md.
3. Stack decisions for Phase 1
| Concern   | Choice   | Why   |
| Language   | TypeScript (strict), Node 22 LTS   | One language end to end; strong typing for agents   |
| Monorepo   | pnpm workspaces   | Keeps core logic separate from the Next.js shell   |
| App shell   | Next.js (App Router), route handlers only in Phase 1   | Native fit for Vercel; the frontend is added in Phase 5 without restructuring   |
| Database   | Postgres via Vercel Marketplace (Neon), local Postgres in Docker for dev   | Serverless-friendly, branching for previews   |
| ORM and migrations   | Drizzle ORM and drizzle-kit   | SQL-close, typed, reviewable migrations   |
| Validation   | Zod   | Runtime schemas double as TypeScript types   |
| Testing   | Vitest   | Fast; works for unit, contract, and integration tests   |
| Lint and format   | Biome (or ESLint and Prettier if you prefer)   | One fast tool; enforced in CI   |
| Logging   | pino (structured JSON)   | Readable in Vercel logs; correlation ids   |
| CI   | GitHub Actions   | Runs pnpm verify on every PR   |
| Deploy   | Vercel (preview per PR, production from main)   | As you specified   |
If an agent wants to deviate, it writes an ADR and stops for your approval. It does not swap the stack silently.
Vercel constraints that shape the design
Vercel is serverless. There are no long-running worker processes, so the plan avoids queue workers that poll forever.
Ingestion runs as scheduled route handlers (/api/cron/*). Each invocation must finish inside the function duration limit (verified at time of writing: 300 s on Hobby, 800 s on Pro with Fluid compute; re-check before you rely on it).
Vercel Cron on Hobby runs at most once per day and fires anywhere within the scheduled hour; an expression that runs more often fails the deployment. On Pro the minimum is once per minute. Vercel is migrating Cron Jobs to "Schedules" (beta), which can run Hobby projects every 15 minutes with a jitter window.
Therefore: design jobs as small, chunked, idempotent steps that a scheduler can call repeatedly. The scheduler is swappable: Vercel Cron, Vercel Schedules, or a GitHub Actions cron that calls the same endpoint with a secret. The job code does not care.
Use the pooled Postgres connection string in serverless functions. Keep connections short-lived.
CoinGecko constraints that shape the design (verify in slice 1.2)
The free Demo plan has a monthly cap of 10,000 call credits, and its per-minute limit is documented inconsistently (about 30 calls/min in some pages, 100 in others). Plan for the lower number and measure it. Demo also requires attribution and is not a commercial license, so a production product needs a paid plan (check current pricing).
Demo keys use api.coingecko.com; Pro keys use pro-api.coingecko.com. The key type and host must match or you get error 10002 or 10011.
Every request counts toward limits, including 4xx and 5xx responses. Retry carefully and keep a credit ledger.
The categories endpoint is believed to return only current and 24h figures. 7-day and 30-day momentum must therefore come from our own stored snapshots or from constituent-coin history. This means the data history Flux needs starts accumulating only when ingestion starts, which is why Phase 1 must ship early and run continuously.
On-chain DEX endpoints (pools, trending pools, per network) are part of the CoinGecko API family but plan availability must be confirmed by probe.
4. Multi-model handoff protocol
4.1 Files every agent reads first
In this order: AGENTS.md (rules), docs/BUILD_PLAN.md (this file), docs/STATE.md (where we are), docs/DECISIONS.md (why). Then run pnpm verify and confirm it is green before touching anything. If it is red, the first task is to fix that or report it.
4.2 AGENTS.md (created in slice 1.0) must contain
The principles in section 2, verbatim.
The rule: work on exactly one slice; stop at the STOP marker; never start the next slice.
The rule: if an API response, field, or library behavior is not verified by a fixture or the library's installed types, say so and probe it. Do not guess.
The rule: no TODO stubs that return fake data. An unimplemented path throws NotImplementedError.
The rule: never edit applied migrations; add a new one.
The rule: never commit secrets; .env.local is gitignored; .env.example is kept current.
The rule: dependencies are added deliberately; each new dependency is justified in the commit message.
The exact commands: pnpm verify, pnpm test, pnpm db:migrate, pnpm probe, pnpm ingest:once.
4.3 docs/STATE.md template (updated at every STOP)
# STATELast completed slice: 1.x (tag p1-s1x-done)Current branch / commit:verify status: green | red (details)What exists now (3–6 bullets, factual):Known issues / tech debt (with file paths):Open questions for the human:Next slice: 1.yNotes for the next agent (traps, quirks, things I verified):
4.4 Switching models
Switch only at a STOP, never mid-slice.
The new agent's first message: "Read AGENTS.md, BUILD_PLAN.md, STATE.md, DECISIONS.md. Run pnpm verify. Summarise the state in 5 lines. Then begin slice X and stop at its STOP marker."
Optional but recommended: at each STOP, run a cross-model review (a different model reviews the diff against the slice's acceptance list and reports defects; it does not edit).
4.5 Suggested model routing
This is a suggestion, not a rule. The slice gates keep quality consistent regardless of model.
| Work type   | Better fit   |
| Architecture, ingestion logic, rate limiting, idempotency, schema design (1.3, 1.4, 1.6)   | Strongest reasoning model (Opus-class)   |
| Scaffolding, config, CI, boilerplate, test expansion, docs (1.0, 1.1, 1.7, 1.9)   | Fast model (Flash-class)   |
| Cross-model review at STOP   | A different model than the one that wrote the slice   |
5. Pre-flight checklist (you do these, not the agent)
☐ GitHub repository created (private).
☐ Vercel account and project linked to the repo; decide Hobby vs Pro (Pro is needed for per-minute or hourly cron).
☐ CoinGecko account and API key; note whether it is Demo or paid. Add the key to local .env.local and Vercel environment variables (Development, Preview, Production).
☐ Postgres: add via Vercel Marketplace (Neon); keep the pooled and unpooled connection strings.
☐ Generate a CRON_SECRET (long random string) for protecting cron endpoints.
☐ Docker installed for local Postgres.
☐ Decide: do you want ingestion hourly (needs Pro and a paid CoinGecko plan) or daily (works on Hobby and Demo)? Phase 1 supports both through configuration.
6. Target repository layout
flux/  AGENTS.md  docs/ BUILD_PLAN.md  STATE.md  DECISIONS.md  api-probes/  runbooks/  apps/    web/                 # Next.js; Phase 1: /api routes only      app/api/health/route.ts      app/api/cron/ingest/route.ts      app/api/status/route.ts  packages/    core/                # pure domain logic, types, errors, config schema    coingecko/           # typed API client, rate limiter, ledger hooks    db/                  # drizzle schema, migrations, repositories    ingest/              # snapshot pipeline, backfill, quality checks  scripts/               # probe, ingest:once, seed, dev tools  .github/workflows/ci.yml  docker-compose.yml  vercel.json
PHASE 1 — Foundation & Data Spine
Goal: a deployed, scheduled, observable pipeline that stores validated CoinGecko category, coin, trending, and on-chain data as time-series snapshots, with a curated opportunity registry on top. When Phase 1 ends, Flux has a trustworthy data layer and has started accumulating the history that scoring depends on.
Out of scope in Phase 1: scoring, plan generation, auth, UI, LLM calls, notifications.
Slice 1.0 — Repo bootstrap and agent harness
Build
pnpm workspace with the layout in section 6; TypeScript strict (noUncheckedIndexedAccess, exactOptionalPropertyTypes); path aliases.
Biome (or ESLint and Prettier), Vitest, .editorconfig, .nvmrc (Node 22), engines field.
Root scripts: verify = typecheck, lint, test, build. This single command is the gate for every slice.
GitHub Actions CI running pnpm verify on PRs and main.
Pre-commit hook (lint-staged) for format and lint.
AGENTS.md, docs/STATE.md, docs/DECISIONS.md (ADR-001: stack choices from section 3), .env.example.
Next.js app with only GET /api/health returning { ok: true, version, commit }.
Acceptance
Fresh clone, pnpm install, pnpm verify is green.
CI is green on a PR.
/api/health responds locally.
At least one trivial test exists per package so the test runner is proven.
⛔ STOP. Update STATE.md, commit, tag p1-s10-done. Do not touch the CoinGecko API yet.
Slice 1.1 — Core runtime: config, logging, errors
Build
packages/core: Zod env schema (COINGECKO_API_KEY, COINGECKO_PLAN = demo or pro, COINGECKO_BASE_URL derived from plan, DATABASE_URL, DATABASE_URL_UNPOOLED, CRON_SECRET, LOG_LEVEL, ingestion limits). Fail fast at startup with a readable error listing every missing or invalid variable.
Typed error hierarchy: ConfigError, ExternalApiError (status, endpoint, retryable flag), SchemaDriftError (endpoint, zod issues, sample), RateLimitError, NotImplementedError.
pino logger factory with run id and job name bindings; redaction of API keys and connection strings.
A small Result<T, E> helper or consistent throw conventions (pick one, document in an ADR).
Acceptance
Unit tests: env parsing valid and invalid cases; keys never appear in log output (assert on redaction).
Starting the app with a missing variable gives one clear, complete error.
⛔ STOP. Tag p1-s11-done.
Slice 1.2 — API reality probes (the anti-hallucination slice)
This slice exists so that no later code is written against imagined responses.
Build
scripts/probe.ts (pnpm probe <name>): calls a real endpoint with the real key, saves the raw JSON response, request URL (key redacted), HTTP status, response headers (especially any rate-limit headers), and timestamp to docs/api-probes/<endpoint>/<timestamp>.json.
Probe at minimum:
Category list with market data (current figures, which timeframes exist).
Coins by category with market data, with the multi-timeframe price-change parameter (7d, 30d).
Trending search results.
Historical market chart for one coin (daily granularity, how many days the plan allows).
On-chain: networks list; trending pools and top pools for two networks; pool detail with liquidity and volume fields.
Error cases: missing key, wrong host for key type, deliberately invalid parameter.
Write docs/api-probes/FINDINGS.md: for each endpoint, the exact URL and parameters, the fields actually returned, nullable fields, units and timeframes, pagination limits, rate-limit headers, credit cost per call, and whether it works on the current plan. Also record the measured request rate before a 429.
Commit redacted fixtures (small, representative) under packages/coingecko/fixtures/.
Acceptance
Every endpoint named in the plan has a recorded fixture or a documented "not available on this plan" finding.
FINDINGS.md explicitly answers: Can 7d and 30d category volume and market-cap change be fetched directly, or must they be derived from snapshots? and Which on-chain endpoints are available on this plan?
If the answer to the second question is "none", the agent stops and reports. The Liquidity Reality dimension depends on it, and you decide the next move (upgrade the plan or change the dimension).
⛔ STOP. Tag p1-s12-done. Review FINDINGS.md yourself; it determines the rest of the phase. This is the best place to switch to a strong reasoning model.
Slice 1.3 — CoinGecko client package
Build (packages/coingecko)
Thin typed client with one method per endpoint actually used. Zod schemas derived from the fixtures, not from memory. Unknown extra fields are tolerated and logged at debug; missing or mistyped required fields throw SchemaDriftError.
Auth handling by plan (correct host and header per key type).
Rate limiter: token bucket honoring a configurable per-minute ceiling (default to the conservative measured number from slice 1.2), concurrency cap, and jitter.
Retry policy: retry only on 429 and 5xx and network errors, with exponential backoff and jitter, honoring a Retry-After header if present, with a hard attempt cap. Because failed calls also consume rate limit, retries are budgeted.
Timeouts on every request (AbortSignal.timeout).
Credit ledger hook: every call (endpoint, status, latency, estimated credits) is reported to an injected onCall callback, which the DB layer persists in slice 1.4. The client itself has no database dependency.
Pagination helpers where the endpoints paginate.
Acceptance
Contract tests run every schema against the committed fixtures.
Tests with a mock HTTP server: 429 then success, 500 then success, timeout, malformed body producing SchemaDriftError, wrong key type, retry cap exceeded.
Rate limiter test proves no more than N calls per window under concurrent load (fake timers).
One opt-in live smoke test (pnpm test:live, skipped in CI) hits the real API once per endpoint.
⛔ STOP. Tag p1-s13-done.
Slice 1.4 — Database foundation
Build (packages/db)
docker-compose.yml for local Postgres; pnpm db:up, db:migrate, db:reset.
Drizzle schema and versioned migrations (never edited after applied). Use the unpooled URL for migrations and the pooled URL at runtime.
Tables (names indicative; the agent may refine via ADR):
ingest_runs (id, job, started_at, finished_at, status, steps_total, steps_done, error, plan_tier)
api_call_log (id, run_id, endpoint, params_hash, status, latency_ms, credits, called_at)
categories (cg_category_id, name, first_seen_at, active)
category_snapshots (cg_category_id, captured_at, market_cap, market_cap_change_24h, volume_24h, source, raw_ref) with a unique key on (category, captured_at bucket, source) so re-runs upsert rather than duplicate
coins and category_coin_membership (as of capture time)
coin_snapshots (coin id, captured_at, price, market_cap, volume_24h, pct_change_7d, pct_change_30d)
trending_snapshots (captured_at, rank, coin id or category id, score fields as returned)
onchain_pool_snapshots (network, pool address, captured_at, liquidity_usd, volume_24h_usd, fields actually verified in 1.2)
schema_drift_events (endpoint, error, sample, seen_at)
Indexes for the access patterns Phase 2 will need: "latest snapshot per category" and "series for category over N days".
Repository layer with typed functions; no raw SQL in route handlers.
Retention policy decided and documented (what is kept forever, what is pruned and when).
Acceptance
Migrations apply to an empty database and are reproducible; CI runs them against a Postgres service container.
Integration tests (real Postgres, not mocks) prove: upsert idempotency, unique constraints, "latest per category" query correctness, series query correctness.
pnpm db:reset && pnpm db:migrate works from scratch.
⛔ STOP. Tag p1-s14-done.
Slice 1.5 — Opportunity registry (curated taxonomy)
CoinGecko categories are market labels, not build opportunities. The registry is the bridge, and it is curated data, not LLM output.
Build
Schema opportunities: slug, display name, one-line description, linked CoinGecko category ids (one or many), dominant tech stack tags (e.g. Solidity/EVM, Rust/Solana, Move, ZK circuits, off-chain/backend), typical chains, archetype tags, reviewed_at, reviewed_by.
Seed 20–30 opportunity archetypes from categories actually present in the stored category list (verified, not remembered). Examples of the kind of thing to cover: perp DEXs, liquid staking, restaking, stablecoin infrastructure, real-world assets, DePIN, AI agents, prediction markets, wallets and account abstraction, L2 tooling, oracle and data infrastructure, gaming infrastructure.
A mapping report command listing: categories with no opportunity (unmapped), opportunities whose category ids no longer exist (dangling), and opportunities not reviewed recently.
The seed is a reviewed JSON/TS file in the repo; the agent proposes it and you approve the stack and chain tags before they are treated as authoritative. Skill Fit in Phase 2 depends on these tags being right.
Acceptance
Seed loads idempotently.
Every linked category id exists in the latest category snapshot (test).
Unmapped-category report runs and is committed as a baseline.
⛔ STOP. Tag p1-s15-done. Human review of the seed file is required before moving on.
Slice 1.6 — Ingestion pipeline
The heart of Phase 1. Highest-risk slice; use a strong reasoning model.
Build (packages/ingest)
A pipeline of steps, each a small idempotent unit: fetchCategories, fetchCategoryCoins(categoryId), fetchTrending, fetchOnchainPools(network), finalize. A run executes as many steps as fit in a time budget (configured below the function duration limit, with safety margin), persists progress to ingest_runs, and resumes from where it stopped on the next invocation instead of restarting.
Credit budgeting: before a run, compute the planned number of calls; refuse to start if it would exceed the configured daily or monthly budget; log planned vs actual. The tracked-category count is a config value so you can fit the Demo cap (10,000 credits/month) in development and scale up on a paid plan.
Snapshot bucketing: captured_at is rounded to the configured interval (daily or hourly), so a duplicate invocation by the scheduler overwrites, not duplicates.
Partial failure policy: one failed category does not fail the run; it is recorded and retried next invocation. A run is succeeded, partial, or failed, and the status is explicit.
Locking: prevent two overlapping runs (Postgres advisory lock or a lease row with expiry).
Historical backfill command (pnpm ingest:backfill): reconstruct up to the plan's allowed history for constituent coins of tracked categories from daily market charts, written with source = 'backfill'. Backfilled category-level numbers are approximations (derived from constituents) and must stay distinguishable from live snapshots forever. Phase 2 will treat them with lower weight.
Derived metrics module (pure functions, heavily tested): 7d and 30d change in category market cap and volume computed from stored snapshots, with explicit handling of missing days (return null plus a coverage ratio; never interpolate silently).
pnpm ingest:once runs one full run locally against real data and prints a run summary.
Acceptance
Integration tests with the HTTP layer faked at the client boundary: full run, mid-run timeout then resume, duplicate invocation producing no duplicates, one-step failure producing a partial run, overlapping-run lock rejection, budget refusal.
Derived-metric tests on hand-computed fixtures including gaps.
Manual: pnpm ingest:once on a clean database populates all snapshot tables; row counts and a spot check against the live CoinGecko site are recorded in STATE.md.
Ledger totals match the number of HTTP calls made.
⛔ STOP. Tag p1-s16-done. Run the cross-model review here.
Slice 1.7 — Scheduling and Vercel wiring
Build
GET /api/cron/ingest: verifies Authorization: Bearer $CRON_SECRET (constant-time compare), runs one time-budgeted ingestion invocation, returns a small JSON summary. Declares runtime = 'nodejs', dynamic = 'force-dynamic', and an explicit maxDuration set to the plan's limit.
vercel.json cron entry whose schedule is valid for your plan (daily on Hobby; more frequent only on Pro). Document the choice in an ADR.
Scheduler-independence: a documented GitHub Actions workflow (workflow_dispatch plus cron) that can call the same endpoint if you need a higher frequency than your Vercel plan allows. Note GitHub scheduled runs are best-effort and not exact.
Because Vercel's scheduler may fire late or, on Hobby, anywhere within the hour, correctness must never depend on exact timing. Bucketing (1.6) already ensures that.
Remember Vercel cron runs only against production deployments; previews are exercised manually with the same endpoint and the secret.
Environment variables set for Preview and Production; the DB migration step is a documented manual or CI step, not an implicit side effect of a request.
Acceptance
Unauthenticated call returns 401 with no work done (test).
Deployed to a Vercel preview: calling the endpoint with the secret completes a run within the duration limit; the run is visible in ingest_runs.
Runbook docs/runbooks/ingestion.md: how to trigger, resume, backfill, read the ledger, rotate the key and the secret.
⛔ STOP. Tag p1-s17-done.
Slice 1.8 — Data quality and observability
Build
GET /api/status (protected or limited fields): last successful run time, current freshness per dataset, run history summary, credits used this month vs budget, open drift events.
Quality checks run at the end of each ingestion: row counts within expected bounds, no negative or null-where-required values, market cap and volume jumps beyond a sane multiple flagged as anomalies (flagged, not deleted), snapshot coverage per category over the last 30 days.
A staleness definition (e.g. no successful snapshot in 2× the interval) exposed as a boolean the later API and UI will honor, so Flux never presents stale data as live.
Structured log events for run start, step result, retry, budget refusal, drift, and anomaly; one example log query documented in the runbook.
Alerting hook (webhook or email via a provider you choose later) stubbed behind an interface and tested with a fake, not wired to fake data. Real alerting is finished in Phase 4.
Acceptance
Tests for each quality rule using seeded bad data.
Killing a run mid-way (simulated) leaves /api/status reporting accurately.
Staleness flips to true when the latest snapshot is artificially aged (test).
⛔ STOP. Tag p1-s18-done.
Slice 1.9 — Phase gate
Build
Soak test: run the pipeline on its real schedule for a defined period (at least 3 consecutive scheduled runs; ideally a week) with no manual intervention.
Security pass: secrets audit (git log search), dependency audit (pnpm audit), confirm the cron route and status route cannot leak keys or internals, confirm no CoinGecko key reaches client bundles.
Docs: README (setup in under 10 minutes on a clean machine), updated ADRs, runbooks, an "API contract so far" note for Phase 2 (tables and query functions Phase 2 may rely on).
Final STATE.md with the Phase 2 starting point.
Phase 1 Definition of Done
☐ pnpm verify green locally and in CI; migrations apply from scratch.
☐ Production deployment is live and scheduled, and ingest_runs shows consecutive successful runs.
☐ Snapshots stored for categories, coins, trending, and (if plan allows) on-chain pools, with a credit ledger that reconciles to actual calls.
☐ Derived 7d/30d metrics computed from stored data, with coverage ratios.
☐ Opportunity registry seeded and human-approved; unmapped report committed.
☐ Schema drift is detected, logged, and surfaced in /api/status.
☐ A new engineer, or a new model, can resume the project from the docs alone.
☐ No stub returns fake data anywhere in the repository.
⛔ STOP — end of Phase 1. Tag p1-complete. Do not begin Phase 2 until you review the state.
7. Risks and mitigations
| Risk   | Mitigation   |
| Plan or free tier cannot supply on-chain data   | Found in slice 1.2 before anything depends on it; you decide to upgrade or redefine the dimension   |
| Monthly credit cap exhausted   | Credit ledger, pre-run budgeting, tracked-category cap in config   |
| Hobby cron too infrequent for "durability" data   | Daily snapshots are acceptable for 7d/30d trends; hourly needs Pro or an external scheduler; both supported   |
| Function times out mid-run   | Step-based, resumable pipeline with a time budget below the limit   |
| History does not exist yet   | Start ingestion early; backfill from constituent coins, clearly labelled as approximate   |
| API shape changes   | Zod at the boundary, SchemaDriftError, drift table, contract tests   |
| Agent invents fields or behaviors   | Slice 1.2 probes, fixtures as the only source of shapes, review at every STOP   |
| Free-tier licensing (attribution, no commercial license)   | Treat Demo as development only; budget a paid plan before public launch   |
| Model switching loses context   | AGENTS.md, STATE.md, ADRs, tags at every slice   |
8. Starter prompt for your agent
You are building Flux. Read AGENTS.md, docs/BUILD_PLAN.md, docs/STATE.md, and docs/DECISIONS.md. Run pnpm verify and confirm it is green. Then implement only slice 1.X, exactly as specified, including its acceptance checks. Do not guess API shapes; use recorded fixtures or probe. Do not start the next slice. When the acceptance checks pass, update docs/STATE.md, commit, tag, and stop with a short report: what was built, what you verified and how, what you could not verify, and any decisions that need my approval.
(For slice 1.0 on an empty repo, tell the agent to create the docs/ files from section 4.2 and 4.3 first, copying this plan into docs/BUILD_PLAN.md.)
Final Concrete Product — Flux
One-sentence definition
Flux is a decision and continuity tool that tells crypto builders the best place and timing to launch an idea based on live capital and attention flows, then generates and maintains a realistic 30/60/90-day plan that survives past the first demo.
Core Job-to-be-Done
“Given my idea, skills, and constraints, show me where money and attention are actually moving right now that fits me, score the fit, and give me a plan I can still be executing in 90 days.”
---
First-Session User Flow
1. Entry
   - Landing: “Where should I build next?”
   - Three short inputs:
     - Idea type / one-sentence description (or templates)
     - Current stack / skills
     - Constraints (time, preferred chains or open, risk tolerance)
2. Radar + Scoring
   - Live CoinGecko data (categories, volume, trending durability, on-chain liquidity)
   - Ranked list of 4–6 opportunities with Compatibility score, Durability score, short reason, and recommended chain(s)
   - Top recommendation highlighted
3. Plan Generation
   - User selects an opportunity
   - Flux generates a structured 30/60/90-day timeline with concrete milestones
   - Each milestone has simple status (done / blocked / skip)
4. Save & Monitor
   - Lightweight account
   - Plan is saved and monitored
   - Notifications only when something material changes for that plan
Time to first valuable output: under 90 seconds.
---
Minimum Scoring Dimensions (v1)
| Dimension              | What it measures                          | Weight     |
|------------------------|-------------------------------------------|------------|
| Category Momentum      | 7d / 30d volume & market-cap change       | High       |
| Liquidity Reality      | On-chain DEX volume + pool depth proxies  | High       |
| Durability             | Consistency of the flow                   | High       |
| Skill Fit              | Overlap between user stack and dominant tech | Medium  |
| Narrative Heat vs Substance | Trending vs actual volume/liquidity   | Medium     |
| Crowding Risk          | Current saturation of the category        | Low–Medium |
Core Screens (MVP)
1. Radar — Ranked opportunities with scores
2. Plan — Timeline with progress tracking
3. Changes — What moved since last visit + recommended updates
4. Profile— Saved ideas, skills, past plans
Form Factor
Clean web app only (desktop-first, mobile-responsive).
Explicitly out of scope for v1
- Full on-chain analytics
- Protocol revenue deep-dives
- Social sentiment
- Job board / career matching
- Generic AI chatbot without the scoring + timeline backbone
- Telegram bot or messaging surfaces
Flux = live market reality → scored recommendation → persistent plan that updates.
