# Progress

| Phase | Status | Commit | Notes |
|---|---|---|---|
| 1 Scaffold | done (2026-12-14) | c61eb41 | Plan, traceability, workspaces, lint, CI. Versions verified current. |
| 2 Backend core (A P0, B P1, C P2) | done (2026-12-14) | 3474a9f | Steps A, B and C all built. 41 backend tests pass; every contract endpoint smoke-tested against a file database. |
| 3 Backend tests | done (2026-12-15) | 0528b26 | 78 tests, 4 suites: orders (clone, idempotency, sort, paging, 409), security/resilience (auth, refresh replay, CSRF, RBAC, managements, DLQ, health, SSE ticket, 429), chaos (retry, DLQ landing, breaker, queue overflow). |
| 4a Frontend build | done (2026-12-15) | pending | Vue 3 SPA against the live API: tokens + styles, stores, api client, order table/form, KPI bar, search and filters, clone, theme, notification drawer, Managements CRUD, DLQ, SSE + long-poll. 10 frontend tests, build 113 modules in 179 ms. |
| 4b Motion pass | not started | | |
| 5 Verify and review | not started | | |
| 6 README and AI log | not started | | |
| 7 Final audit | not started | | |

## Decisions

- 2026-12-15 — Phase 4a distilled the eight design skills into `docs/DESIGN-RULES.md` before writing components; the file is now the contract and the skills are not needed again this phase.
- 2026-12-15 — The Critical KPI needs a real count, so `GET /api/orders` gained a `tier` filter (schema, repository, service, one test assertion). The four KPI figures are four `limit=1` calls reading `meta.total`, in parallel.
- 2026-12-15 — Cards start below 1024px, not 640px: at 900px the six-column table clipped the action column while the product name truncated to 13 characters. Desktop keeps the table, and 1024–1279px trims cell padding to keep every column on screen.
- 2026-12-15 — AA adjustments recorded in `DESIGN-RULES.md`: badge text darkens to `#047857` / `#B45309` / `#B91C1C` / `#1D4ED8` on light tints, and dark-mode primary `#3B82F6` pairs with `--on-primary: #0B0F19`, because white would be 3.67:1.
- 2026-12-15 — The notification drawer is fed only by the live feed. Notifying from the action handler as well produced two entries for one create, because the SSE broadcast comes back to the author too.
- 2026-12-15 — SweetAlert2 is themed from the tokens through `.swal2-container …` rules (three-class specificity beats the library's runtime stylesheet), so the confirm follows light and dark instead of shipping its own light palette.
- 2026-12-15 — `ManagementsView` waits for the session before its first fetch. Fetching on mount raced the demo sign-in and produced a 401 console error on a direct page load.
- 2026-12-15 — Fonts are the IBM Plex woff2 files from `@fontsource` 5.2.6 copied into `frontend/public/fonts/` with the OFL licence, not a font CDN: no third-party request, no render-blocking CSS.
- 2026-12-15 — Vitest specs import `describe/it/expect` explicitly instead of adding test globals to the root ESLint config.
- 2026-12-15 — Demo accounts are listed in `stores/auth.js` so the role switcher can log in with the documented passwords. That is an evaluation-only affordance and must be removed with the demo login before any real deployment.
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

- The `Managements` page starts empty: the seed creates orders only. Create a record from the page; the API and RBAC are fully wired.
- The demo login is automatic on boot (Admin) and the role switcher ships the three documented passwords in the bundle. Evaluation-only; see the decision above.
- The table's product column truncates at two lines and the order code never wraps, so a very long name is clamped rather than shown in full outside the dialog.
- `npm run test` at the repo root now runs backend (79 tests) then frontend (10 tests) and passes.
- The 429 case in `securityAndResilience.test.js` must stay the last describe in that file: the login limiter is a per-IP singleton for the whole suite, so any test added after it would see 429.
- Unique order codes come from `MAX(order_code)` inside a synchronous transaction. Correct on one process; a second writer would need a retry on the unique index. Fine for a single-node SQLite deployment, and the index catches it if not.
- The SSE/long-poll history is a 100-event in-memory ring buffer per process. A client reconnecting after more than 100 events, or a second API process, falls back to a full refresh; no cross-process fan-out.
- The rate limiter uses the default in-memory store, so limits are per process. A second instance would double the effective allowance.
- `npm audit` reports 21 moderate findings, all dev-only and transitive (`jest` → `glob`/`minimatch`/`babel-plugin-istanbul`, `@vue/test-utils` → `js-beautify`). `npm audit --audit-level=high` passes, which is what CI gates on. npm's "fix" would downgrade Jest 30.5 → 30.4 and Vue Test Utils 2.6 → 2.4; not taken. Revisit when upstream releases patched transitives.
- Native install scripts are blocked by this machine's npm policy for `@parcel/watcher` (Vite file watcher fallback only). Polling watch still works; not needed for build or test.

## Next

Phase 4b (`docs/spec/04b-frontend-motion.md`): the motion pass over the components that now exist —
reduced-motion is already honoured and the press feedback is in place, so the work is entrance,
feedback and interruption for the table, dialogs, toasts and drawer, guided by the 4b skills.

