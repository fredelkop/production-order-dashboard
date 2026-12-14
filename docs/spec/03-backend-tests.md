# Phase 3 — Backend tests

Skills: `antislop-code`. Jest + Supertest, `:memory:` database, ESM config.

## `tests/orders.test.js` (P0 and P1)
- `POST /api/orders`: 201 with computed priority score and tier; 400 on negative or zero quantity, non-numeric quantity, empty product name, invalid or malformed date; same `Idempotency-Key` twice returns one record.
- `POST /api/orders/:id/clone`: 201, new id and code, same product and quantity.
- `GET /api/orders`: default sort `priority_score DESC, due_date ASC`; `status` filter; `q` search; pagination meta.
- `PATCH /api/orders/:id`: 200 status change; 404 missing id; 400 invalid status or illegal transition; 409 on stale `version` and body contains latest record; works with no `version`.
- Priority boundaries per overview section 7 (overdue, 0, 2, 3, 17, 30 days; quantities 1, 12, 13, 1000, 5000; tier edges 44/45/74/75).

## `tests/securityAndResilience.test.js` (P1 and P2)
- 401 without JWT; login success and failure; refresh rotation and replay rejection; 403 on missing or wrong CSRF for cookie routes; RBAC (Operator cannot create managements, non-Admin gets 403 on `/api/admin/dlq`); 429 with `Retry-After`; `AUTH_ENABLED=false` bypass.
- Managements full CRUD; DLQ list, retry, purge; health shape; SSE ticket is single-use.

## `tests/chaos.test.js` (P2)
- Injected transient worker failure retries with backoff then succeeds; permanent failure lands in DLQ without crashing; circuit breaker opens after threshold, half-opens, recovers; queue overflow returns 429. Use fake timers to keep tests fast.

## Exit criteria
`cd backend && npm test 2>&1 | tail -40` shows all passing. Report counts. Save `docs/ai-log/phase-3.md`, update `PROGRESS.md` and traceability, commit.
