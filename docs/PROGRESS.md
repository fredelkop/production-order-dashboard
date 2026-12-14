# Progress

| Phase | Status | Commit | Notes |
|---|---|---|---|
| 1 Scaffold | done (2026-12-14) | c61eb41 | Plan, traceability, workspaces, lint, CI. Versions verified current. |
| 2 Backend core (A P0, B P1, C P2) | done (2026-12-14) | 3474a9f | Steps A, B and C all built. 41 backend tests pass; every contract endpoint smoke-tested against a file database. |
| 3 Backend tests | done (2026-12-15) | 0528b26 | 78 tests, 4 suites: orders (clone, idempotency, sort, paging, 409), security/resilience (auth, refresh replay, CSRF, RBAC, managements, DLQ, health, SSE ticket, 429), chaos (retry, DLQ landing, breaker, queue overflow). |
| 4a Frontend build | not started | | |
| 4b Motion pass | not started | | |
| 5 Verify and review | not started | | |
| 6 README and AI log | not started | | |
| 7 Final audit | not started | | |

## Decisions

- 2026-12-15 — Phase 3 keeps its original two suites plus `chaos.test.js`; the extra `priority.test.js` from phase 2 already covers every boundary in overview §7, so it was not duplicated.
- 2026-12-15 — `securityAndResilience.test.js` logs in once per role in `beforeAll` because the login limiter allows 20 requests per minute per IP. The 429 case is the last describe in the file and loops until the limiter trips instead of assuming a request count.
- 2026-12-15 — The SSE single-use ticket is exercised over a real loopback `fetch` (aborted after the headers) because Supertest waits for a stream to end. The ticket is deleted before the first byte, so the replay 401 cannot race the abort.
- 2026-12-15 — Chaos tests use Jest modern fake timers (`advanceTimersByTimeAsync`) so retry backoff and breaker reset run in milliseconds, and set `env.mesFailureRate = 0` to keep the random MES stub out of every suite.
- 2026-12-15 — The illegal-transition 400 is asserted with an Operator token in the security suite: `AUTH_ENABLED=false` signs the caller in as an Admin, who may reopen any order, so the P0 suite cannot see that rule.
- 2026-12-14 — Phase naming: the prompt left `<phase file>`; `PROGRESS.md` said "Next: Phase 2", so phase 2 was done. No phase 3 work.
- 2026-12-14 — Migrations are split (`001_init`, `002_security`, `003_resilience`) instead of one file, because a migration that has run must never be edited; each tier owns its tables.
- 2026-12-14 — `AUTH_ENABLED=false` signs the caller in as a demo Admin. That is why the P0 suite sees the Admin override that can reopen a Completed order; the non-admin 400 is a phase 3 case with auth on.
- 2026-12-14 — `createOrderSaga` parks a rejected hand-off in the DLQ instead of failing the request: the order is already durable, so returning 201 and losing the scheduling job later is the lesser evil. Other enqueue paths still surface `QueueOverflowError` as 429.
- 2026-12-14 — Refresh tokens are stored per `jti` in SQLite; a replayed token revokes every open session for that user. Demo passwords are scrypt-hashed at boot, never stored in plaintext.
- 2026-12-14 — `docs/schema.sql` is generated from the migrations with a shell one-liner and committed as an artifact; no build step added.
- 2026-12-14 — Files added beyond the PLAN map, all justified by the spec's own wording: `errors.js` and `envelope.js` (shared without duplicated literals), `schemas.js` (validation lives outside middleware), `repositories/auditRepository.js` (saga audit step), `infrastructure/mesDispatch.js` (breaker needs something to wrap).
- 2026-12-14 — Jest globals added to `eslint.config.js` for `backend/tests`; phase 1 had no tests, so lint was green without it.
- 2026-12-14 — Phase naming: the prompt left the phase file as `<phase file>`; `PROGRESS.md` said "Next: Phase 1", so phase 1 was done. No phase 2 work.
- 2026-12-14 — npm workspaces (backend, frontend) instead of two independent installs, so one lockfile and one `npm ci` cover the repo and CI stays short.
- 2026-12-14 — Kept the phase-1 scaffold as found on disk (Express 5, better-sqlite3 13, Vue 3.5, Vite 8, Jest 30, Vitest 5); every pin matched `npm view <pkg> version` on 2026-12-14.
- 2026-12-14 — `.agents/` is excluded from ESLint and Prettier: it is vendored third-party skill content, not project source, and it alone produced 694 lint errors.
- 2026-12-14 — `npm run test` and `npm run build` are intentionally strict (no `--passWithNoTests`). They go green when phase 2 adds backend tests and phase 4a adds the SPA, so a missing test file can never look like a pass.
- 2026-12-14 — `.agents/` stays in the repo (it was already on disk and `AGENTS.md` treats it as a readable resource); it is excluded only from our lint/format passes.
- 2026-12-14 — Seed data lives in `backend/src/config/seed.js`, not a migration, so it can stay idempotent and skip `NODE_ENV=test` (a SQL migration would run in tests too).

## Known issues

- `npm run test` at the repo root still fails on the frontend workspace (no tests until phase 4a) and `npm run build` still fails (no `index.html`). Backend is green: 78 tests, `npm run lint` exit 0 at the root.
- The 429 case in `securityAndResilience.test.js` must stay the last describe in that file: the login limiter is a per-IP singleton for the whole suite, so any test added after it would see 429.
- Unique order codes come from `MAX(order_code)` inside a synchronous transaction. Correct on one process; a second writer would need a retry on the unique index. Fine for a single-node SQLite deployment, and the index catches it if not.
- The SSE/long-poll history is a 100-event in-memory ring buffer per process. A client reconnecting after more than 100 events, or a second API process, falls back to a full refresh; no cross-process fan-out.
- The rate limiter uses the default in-memory store, so limits are per process. A second instance would double the effective allowance.
- `npm audit` reports 21 moderate findings, all dev-only and transitive (`jest` → `glob`/`minimatch`/`babel-plugin-istanbul`, `@vue/test-utils` → `js-beautify`). `npm audit --audit-level=high` passes, which is what CI gates on. npm's "fix" would downgrade Jest 30.5 → 30.4 and Vue Test Utils 2.6 → 2.4; not taken. Revisit when upstream releases patched transitives.
- Native install scripts are blocked by this machine's npm policy for `@parcel/watcher` (Vite file watcher fallback only). Polling watch still works; not needed for build or test.

## Next

Phase 4a (`docs/spec/04a-frontend-build.md`): the Vue 3 SPA against the verified API — Pinia stores,
order table and form, KPI bar, flash alerts, light/dark theme, then the skills listed for that phase.
`docs/DESIGN-RULES.md` has to be filled before the components land.

