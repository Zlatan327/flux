# STATE

Last completed slice: 1.0 (tag p1-s10-done)
Current branch / commit: main (merged via PR #1, tag p1-s10-done)
verify status: green (typecheck, lint, test, build all passing locally and in PR CI)

What exists now (3–6 bullets, factual):

- Monorepo scaffolded with pnpm workspaces (`apps/web`, `packages/core`, `packages/coingecko`, `packages/db`, `packages/ingest`, `scripts/`).
- `AGENTS.md`, `docs/BUILD_PLAN.md`, `docs/DECISIONS.md` (ADR-001 through ADR-006), `.env.example`, `.nvmrc` (Node 24), `.editorconfig`, `biome.json`, and `.husky/pre-commit` (`lint-staged`) configured.
- Strict TypeScript (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) and Vitest workspace aliases verified with unit tests across all 5 packages (`@flux/core`, `@flux/coingecko`, `@flux/db`, `@flux/ingest`, `@flux/web`).
- Next.js App Router API shell (`apps/web`) exposes `GET /api/health` returning `{ ok: true, version, commit }`.
- GitHub Actions CI (`.github/workflows/ci.yml`) runs `pnpm verify` on pull requests and pushes to `main`.

Known issues / tech debt (with file paths):

- None recorded.

Open questions for the human:

- None blocking Slice 1.1; `.env.local` with `COINGECKO_API_KEY` will be needed before starting Slice 1.2.

Next slice: 1.1

Notes for the next agent (traps, quirks, things I verified):

- Node 24 LTS (`24.x`) and `pnpm@12.11.2` via Corepack are pinned (ADR-002).
- On Windows without Administrator rights, enable Corepack into a user-writable directory on PATH (e.g., `corepack enable pnpm --install-directory C:\Users\Admin\.local\bin`).
- In `lint-staged` on Windows, invoke Biome directly via `node ./node_modules/@biomejs/biome/bin/biome` rather than bare `biome` so `tinyexec` does not spawn `cmd.exe` with broken caret quoting.
- Next.js 16 generates `apps/web/next-env.d.ts` importing `.next/types/*`; it is gitignored and `apps/web`'s `typecheck` runs `next typegen && tsc -p tsconfig.json --noEmit`.
- `docs/BUILD_PLAN.md` is excluded from Biome formatting so the build plan stays verbatim.
- No Docker / `docker-compose.yml` (ADR-003); no `vercel.json` / cron config until Slice 1.7 (ADR-004).
