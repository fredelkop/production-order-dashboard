# Phase 2 — prompt and usage

Saved 2026-12-14.

## Prompt (verbatim)

> Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
> Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
> Verify package versions with npm view. Use targeted edits and tail test output.
> Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.

The phase was not named in the prompt. `docs/PROGRESS.md` ended with "Next: Phase 2
(`docs/spec/02-backend-core.md`)", so phase 2 was used, with the `antislop-code` skill it lists.

## What the AI did

Step A (P0): `config/env.js`, `config/db.js` (pragmas, migration runner, seed on first open),
`migrations/001_init.sql`, `orderRepository`, `orderService`, `orderController`, `validateRequest`,
`errorHandler`, `app.js` factory, `server.js` with graceful shutdown, idempotent seed of six orders,
`docs/schema.sql`. Validation follows Postel's Law as the spec asks: names are trimmed, statuses are
matched case-insensitively, numeric strings are coerced.

Step B (P1): `calculatePriority` exactly as in overview section 7 (Kuala Lumpur calendar days),
`X-Server-Time` header, JWT auth with `kid`, RBAC, refresh rotation with replay detection that revokes
the whole session family, double-submit CSRF on the cookie routes, `AUTH_ENABLED` escape hatch,
rate limiting with `Retry-After`, `Idempotency-Key` replay, optimistic `version` with a 409 that
returns the latest record, and `POST /api/orders/:id/clone`.

Step C (P2): event bus with a 100-event ring buffer, SSE with single-use ticket auth and heartbeat,
long-poll with listener cleanup, job queue (1000 max, 3 retries, `500ms * 2^attempt + jitter`),
DLQ repository/service/controller with retry and purge, circuit breaker around the simulated
ERP→MES dispatch, `createOrderSaga` (persist → enqueue MES + audit → broadcast, overflow parked in
the DLQ instead of losing the order), health snapshot with monitor, and Management CRUD with RBAC.

Tests written now because the phase spec allowed it: `tests/orders.test.js` (P0 cases) and
`tests/priority.test.js` (formula boundaries, timezone rollover). 41 tests pass.

## Evidence

```text
Test Suites: 2 passed, 2 total
Tests:       41 passed, 41 total
```

Smoke run against a real file database (development mode, auth on):

```text
login 200
refresh rotation 200 Admin
refresh replay 401 Refresh token was already used, every session for this user was revoked
refresh without csrf 403
create 201 PO-000007
idempotent replay 201 PO-000007 true
clone 201 PO-000008
stale version 409 1
management create 201 LINE-A1
management update 200 1200
long poll idle 200 2
sse 200 "retry: 5000"
sse ticket reuse 401
dlq 200 1 mes.schedule 4
dlq retry 200 retried
health 200 {...} Asia/Kuala_Lumpur
rate limited 429 retry-after 55
```

## Human changes

2026-12-15 — human confirmed "Phase 2 done" with `/export`; no code or copy edits requested. The output above was accepted as-is; commits `3474a9f` (backend P0–P2) and `0089f67` (progress hash) stand.
