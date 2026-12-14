# Progress

| Phase | Status | Commit | Notes |
|---|---|---|---|
| 1 Scaffold | done (2026-12-14) | 2c83d49 | Plan, traceability, workspaces, lint, CI. Versions verified current. |
| 2 Backend core (A P0, B P1, C P2) | not started | | |
| 3 Backend tests | not started | | |
| 4a Frontend build | not started | | |
| 4b Motion pass | not started | | |
| 5 Verify and review | not started | | |
| 6 README and AI log | not started | | |
| 7 Final audit | not started | | |

## Decisions

- 2026-12-14 — Phase naming: the prompt left the phase file as `<phase file>`; `PROGRESS.md` said "Next: Phase 1", so phase 1 was done. No phase 2 work.
- 2026-12-14 — npm workspaces (backend, frontend) instead of two independent installs, so one lockfile and one `npm ci` cover the repo and CI stays short.
- 2026-12-14 — Kept the phase-1 scaffold as found on disk (Express 5, better-sqlite3 13, Vue 3.5, Vite 8, Jest 30, Vitest 5); every pin matched `npm view <pkg> version` on 2026-12-14.
- 2026-12-14 — `.agents/` is excluded from ESLint and Prettier: it is vendored third-party skill content, not project source, and it alone produced 694 lint errors.
- 2026-12-14 — `npm run test` and `npm run build` are intentionally strict (no `--passWithNoTests`). They go green when phase 2 adds backend tests and phase 4a adds the SPA, so a missing test file can never look like a pass.
- 2026-12-14 — `.agents/` stays in the repo (it was already on disk and `AGENTS.md` treats it as a readable resource); it is excluded only from our lint/format passes.
- 2026-12-14 — Seed data lives in `backend/src/config/seed.js`, not a migration, so it can stay idempotent and skip `NODE_ENV=test` (a SQL migration would run in tests too).

## Known issues

- `npm run test` fails at this commit: Jest has no test files (phase 3) and Vitest has none (phase 4a). `npm run build` fails: no `index.html` yet. Both are phase-ordered, not defects.
- `npm audit` reports 21 moderate findings, all dev-only and transitive (`jest` → `glob`/`minimatch`/`babel-plugin-istanbul`, `@vue/test-utils` → `js-beautify`). `npm audit --audit-level=high` passes, which is what CI gates on. npm's "fix" would downgrade Jest 30.5 → 30.4 and Vue Test Utils 2.6 → 2.4; not taken. Revisit when upstream releases patched transitives.
- Native install scripts are blocked by this machine's npm policy for `@parcel/watcher` (Vite file watcher fallback only). Polling watch still works; not needed for build or test.

## Next

Phase 2 (`docs/spec/02-backend-core.md`): config/env + db, migration 001, order repository/service/controller/routes, priority engine, then tier B and C.
