# Phase 8B: curl access, idle timeout, order delete, seed and cleanup

Saved 2026-12-15.

## Prompt received

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

`PROGRESS.md` said "Next: Phase 8B", and the session table in
`docs/spec/08-auth-admin-polish.md` lists 8B as 3.6, 3.7, order delete/restore, the sort whitelist,
section 6 (seed and cleanup) and the remaining 3.9 tests. The one skill listed for 8B,
`antislop-code`, was loaded. No new dependency was added, so there was nothing to pin with
`npm view`.

Baseline recorded before any edit: `cd backend && npm test` → 7 suites, 112 tests, 25.7 s.

## What was built

| Section | Files | Behaviour |
|---|---|---|
| 3.6 Curl access | `services/authService.js`, `controllers/authController.js`, `routes/apiRoutes.js`, `schemas.js`, `middleware/rateLimiter.js` | `POST /api/auth/token` returns `{user, accessToken, refreshToken, expiresIn}` in the body with no cookie, so CSRF cannot apply. `POST /api/auth/token/refresh` rotates the pair. Both share the browser login's credential check, per-account lockout, per-IP window and approved-only rule; `pending`, `rejected` and `suspended` return their own code. |
| 3.7 Idle timeout | `middleware/authMiddleware.js`, `services/authService.js`, `controllers/eventController.js`, `config/env.js`, `.env.example` | The access token now carries `sid`, so each request can find its session. After `SESSION_IDLE_TIMEOUT_MIN` (30) without activity the request and both refresh paths fail with `401 SESSION_IDLE_TIMEOUT`. Activity is written at most once a minute. `backgroundTraffic` marks SSE, long-poll, the stream ticket and the notification feed, so they never keep a session alive. The SSE heartbeat closes a stream whose session is idle or gone. |
| 3.8 Order delete/restore | `repositories/orderRepository.js`, `services/orderService.js`, `controllers/orderController.js`, `routes/apiRoutes.js`, `schemas.js` | `DELETE /api/orders/:id` soft deletes (Admin and Production Manager), bumps the version, writes an audit row and publishes `order.deleted`; an optional stale `version` returns 409 with the live record; a repeat returns 404 because every read excludes deleted rows. `POST /api/orders/:id/restore` brings it back and returns 400 for a live order. |
| 3.8 Sort whitelist | `sort.js`, `schemas.js`, `repositories/{order,management,dlq,notification}Repository.js`, services and controllers | `sort=field:dir` for orders, managements, the DLQ and notifications. One module holds the per-resource column map, so the zod schema and the ORDER BY read the same list; anything else is a 400 `sort` field error and no user string ever reaches SQL. Every explicit sort ends with an `id` tiebreak, and the defaults keep the ordering each list already had. |
| 6 Seed | `config/seed.js`, `config/env.js` | 14 orders with today-relative due dates (5 Critical, 5 High, 4 Normal; 3 overdue; all three statuses), 6 managements, 12 notifications (8 unread) and 8 users: the bootstrap admin, a demo Admin, Manager and Operator, two pending applicants, one rejected and one suspended. Every row is keyed by a natural key and re-running adds nothing. Demo accounts exist only when `SEED_DEMO_USERS=true`, which a production build forces off. |
| 6 Cleanup | `services/maintenanceService.js`, `scripts/db-cleanup.js`, `scripts/db-reset.js`, `config/db.js`, `app.js`, `package.json` | `npm run db:cleanup` clears expired sessions and reset tokens, idempotency keys older than a day, read notifications older than 90 days and soft-deleted rows older than 30 days, then `PRAGMA optimize` and `VACUUM`. `npm run db:reset` deletes the file, migrates and seeds, and refuses under `NODE_ENV=production`. The same cleanup runs daily through the job queue. |
| 3.9 Tests | `tests/sessions.test.js` (10), `tests/orderDeleteAndSort.test.js` (10), `tests/seedAndCleanup.test.js` (6) | Curl token pair and lockout, status codes, refresh rotation and replay, idle refusal on both paths, activity reset, background routes not counting, the one-write-per-minute throttle, instant revocation on suspend and delete, order delete and restore with RBAC, 404 and 409, sort ordering and three rejected sort values, seed counts and coverage, seed idempotency, `db:reset` leaving no duplicates, and the retention boundaries. |

## Evidence

```text
$ cd backend && npm test
Test Suites: 10 passed, 10 total
Tests:       141 passed, 141 total
Time:        ~40 s

$ cd frontend && npm test         2 files, 16 tests passed
$ cd frontend && npm run build    built in 180 ms
$ npm run lint                    exit 0 (eslint . --max-warnings=0)
$ npm run format:check            All matched files use Prettier code style!

$ cd backend && npm run db:reset
Reset C:\laragon\www\production-order-dashboard\backend\data\production-orders.sqlite
orders 14, managements 6, users 8, notifications 12

$ cd backend && npm run db:cleanup
Retention cleanup finished: { sessions: 0, passwordResets: 0, idempotencyKeys: 0,
  notifications: 0, deletedNotifications: 0, deletedOrders: 0 }

Seed shape read back from the file database:
tiers     Critical 5, High 5, Normal 4
statuses  Completed 2, In Progress 4, Pending 8
users     approved 4, pending 2, rejected 1, suspended 1
overdue   3        unread notifications 8
```

Curl flow against the running API (`curl.exe`, real HTTP, one command per step):

```text
1 POST /auth/token -> success=True role=Production Manager expiresIn=900
2 GET /orders -> total=14 first=Aluminium Heat Sink Extrusion 120 mm
3 POST /orders -> PO-000015 version 1
4 PATCH /orders/15 -> status=In Progress version=2
5 GET /orders?sort=product_name:asc -> first=100 W LED Driver Module
6 DELETE /orders/15 -> deleted=True
7 GET /orders after delete -> total=14
8 POST /orders/15/restore -> PO-000015 version 4
9 POST /auth/token/refresh -> success=True expiresIn=900
10 POST /auth/token (pending applicant) -> code=ACCOUNT_PENDING
11 GET /orders?sort=password:asc -> message=The request contains invalid values field=sort
```

The database was reset again afterwards, so the local demo sits at the 14 seeded orders.

## Human changes

The user supplied no edits to this session's output at the time of writing. Add a line here when
reviewing the diff.

## Left for later sessions

- The Users page and its sort whitelist are 8D; the endpoint does not exist yet.
- The auth screens, the client idle-timeout dialog and the router guards are 8C. Until then the SPA
  still signs in with the demo accounts on load.
- README sections for the token flow, the idle timeout, the two database scripts and the new
  retention windows are 8G.
