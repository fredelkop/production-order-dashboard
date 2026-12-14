# Phase 2 — Backend core, in tier order

Skills: `antislop-code`. Spec: `00-overview.md` sections 6–8.

## Step A — P0
- `config/env.js` (validated env, defaults), `config/db.js` (pragmas, migrations runner, seed), `migrations/001_init.sql`, export `docs/schema.sql`.
- `orderRepository` (explicit columns, pagination, filter, sort), `orderService` (create, list, updateStatus), `orderController`, `apiRoutes`, `validateRequest`, `errorHandler` (envelope, correlation id, status codes 400/404/409/429/500), `app.js` factory, `server.js` with graceful shutdown.
- Validation: product name trimmed, 1–120 chars; quantity positive integer with an upper bound; due date valid `YYYY-MM-DD`; status in enum. Postel's Law: tolerate extra whitespace, lowercase codes, numeric strings.
- Status flow: Pending ↔ In Progress, In Progress → Completed. Completed is final unless an Admin overrides.
- Run tests for this step (write the P0 tests of phase 3 now if quicker). Commit.

## Step B — P1
- `calculatePriority` exactly as in overview section 7, stored on write. `X-Server-Time` header.
- `authService`, `authMiddleware` (JWT, `kid`), `rbacMiddleware`, demo users, refresh rotation with replay detection, httpOnly refresh cookie, `csrfMiddleware` on cookie routes, `AUTH_ENABLED` flag.
- `rateLimiter`, `idempotency` (on `POST /api/orders`), optimistic `version` on PATCH (409 when supplied and stale), `POST /api/orders/:id/clone`.
- Commit.

## Step C — P2
- `eventBus`, SSE stream with ticket auth, long-poll endpoint with heartbeat and cleanup of listeners on close.
- `jobQueue` (MAX_QUEUE_SIZE 1000, 3 retries, `500ms * 2^attempt + jitter`, 429 on overflow), `dlqRepository` + `dlqService` + `dlqController` + admin routes, `circuitBreaker` (CLOSED/OPEN/HALF_OPEN, 3000ms timeout) around a simulated ERP→MES dispatch.
- `createOrderSaga`: persist → enqueue MES scheduling and audit → broadcast `order.created`; irrecoverable failure → compensate or DLQ without data loss.
- `healthMonitor` + `healthController` (DB latency, WAL, queue depth, DLQ count, heap, clock skew) and a scheduled monitor that pushes an alert event on degradation.
- `managementRepository` / `managementService` / `managementController` with RBAC.
- Commit.

## Exit criteria
Server starts with zero errors, seed appears, every endpoint in the contract responds with the envelope. Update `PROGRESS.md` and traceability, save `docs/ai-log/phase-2.md`.
