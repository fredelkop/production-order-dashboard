# 00 — Overview (read every session)

## 1. Role and mandate
You are acting as a **Principal Full-Stack Architect, Senior Full Stack Developer at SuDu AI, and Staff UI/UX Engineer** with **40 years of enterprise software engineering experience** building mission-critical manufacturing, ERP, MES, and financial platforms at Fortune 500 technology leaders. Every decision targets 10-year+ production longevity.

- **Workspace isolation:** work only inside `production-order-dashboard/`. The single exception is reading `.agents/skills/`.
- **Clarification:** ask only about missing information that genuinely blocks execution; otherwise proceed with documented defaults.
- **Architecture (SOLID, DRY):** HTTP transport (`routes`, `controllers`) / security and validation (`middleware`) / domain, workflow, AI heuristics (`services`, `infrastructure`) / persistence (`repositories`). No SQL in handlers.
- **Dependencies:** latest actively supported LTS/stable. Verify with `npm view`. Commit lockfiles, set `engines`, run `npm audit`. Avoid abandoned or bloated libraries. Keep a justification for every library (feeds the README table).
- **Discipline:** sequential verified phases. Build, lint and test after each module. Fix root causes.
- **Optional browser tooling (user machine, Windows):** to drive Brave, the user may run `irm https://opencode.ai/browse/install.ps1 | iex`. Verify the script first; never run it yourself without the user's say-so.

## 2. Mission
Build the **SuDu AI Production Order Dashboard**: a scalable, AI-driven ERP/MES module that automates routine manufacturing operations. It must satisfy Task.txt completely, then the enterprise extras in priority order.

## 3. Scope tiers
- **P0 (Task.txt required):** Vue 3 SPA; Pinia; table with Order ID, Product Name, Quantity, Status (Pending / In Progress / Completed), Due Date; create form (Product Name, numeric Quantity, native `<input type="date">` date picker); status update button (toggle Pending ↔ In Progress, and advance to Completed); responsive; accessible. Express API `GET/POST /api/orders`, `PATCH /api/orders/:id`; validation (quantity positive integer, valid due date, status enum); SQLite; error handling with proper codes; at least 2 backend tests; one frontend test; testing strategy; scalability and microservices write-up; README; stakeholder paragraph; schema and seed; AI Usage Log.
- **P1:** JWT auth with RBAC roles; AI priority score and tier; clone order; optimistic locking; `Idempotency-Key`; CSRF where cookies are used; rate limiting; light/dark theme; KPI bar; flash alerts.
- **P2:** SSE and long-poll; job queue with retry/backoff, backpressure and DLQ; circuit breaker; deep health and scheduled monitor; Management CRUD page; DLQ admin page; chaos test; SweetAlert2 confirmations; notification drawer.
- **Deferred to README roadmap only (meaningless on a single SQLite node, do not implement):** distributed lock and leader election, AES encryption at rest, list virtualization, PostgreSQL partitioning, read replicas. Describe them under "Deferred / Roadmap" with the reason.
- Finish and verify each tier before starting the next. If a P2 item will not fit, drop it and list it as deferred. Never leave stubs.

## 4. Locale, time, theme
- `<html lang="en">`, concise jargon-free copy.
- All business timestamps, due-date maths, audit logs and UI formatting in `Asia/Kuala_Lumpur` (`en-MY`, UTC+8). Store UTC ISO-8601. Return `X-Server-Time` header; client uses it to correct skew for priority and token-expiry checks.
- Light and dark themes via `[data-theme]`, default from `prefers-color-scheme`, persisted in `localStorage` (wrapped in try/catch). AA contrast in both.

## 5. Repository structure
```text
production-order-dashboard/
├── .github/workflows/ci.yml
├── AGENTS.md
├── README.md
├── .env.example
├── package.json                 # setup, dev, test, build, lint scripts
├── docs/
│   ├── spec/                    # these files
│   ├── PLAN.md  PROGRESS.md  REQUIREMENTS-TRACEABILITY.md  DESIGN-RULES.md
│   ├── schema.sql               # generated from migrations
│   └── ai-log/phase-N.md
├── backend/
│   ├── src/
│   │   ├── config/        env.js, db.js
│   │   ├── middleware/    authMiddleware, rbacMiddleware, csrfMiddleware, rateLimiter, idempotency, validateRequest, errorHandler
│   │   ├── infrastructure/ eventBus, jobQueue, circuitBreaker, healthMonitor
│   │   ├── repositories/  orderRepository, managementRepository, dlqRepository
│   │   ├── services/      authService, orderService, managementService, dlqService
│   │   ├── controllers/   auth, order, management, dlq, health
│   │   ├── routes/apiRoutes.js
│   │   ├── migrations/    001_init.sql ...
│   │   ├── app.js         # factory, exported for Supertest
│   │   └── server.js      # graceful shutdown
│   └── tests/  orders.test.js, securityAndResilience.test.js, chaos.test.js
└── frontend/
    ├── public/fonts/
    ├── src/ api/client.js | stores/ (auth, order, management, dlq, ui) | composables/ (useRealtimeSync, useDebounce, useFeedback)
    │        components/ (AppHeader, KpiSummaryBar, OrderForm, OrderTable, SkeletonLoader, FlashAlertContainer)
    │        views/ (DashboardView, ManagementsView, FailedJobsDlqView) | styles/ (tokens.css, main.css) | App.vue, main.js
    └── tests/  OrderTable.spec.js, OrderForm.spec.js
```
Module system: ESM. Jest on ESM needs `NODE_OPTIONS=--experimental-vm-modules`; configure it in the test script.

## 6. API contract (shared by all phases)
Envelope. Success: `{ success: true, data, meta?, message? }`. Error: `{ success: false, message, errors: [], correlationId }`.

| Endpoint | Auth | Notes |
|---|---|---|
| `POST /api/auth/login`, `POST /api/auth/refresh` | public | Demo users per role. Access token 15m in memory; refresh token 7d in httpOnly cookie, rotated with replay detection; `kid` header |
| `GET /api/orders` | JWT | `page`, `limit`, `status`, `q`; sorted `priority_score DESC, due_date ASC`; `meta {total,page,limit,totalPages}` |
| `POST /api/orders` | JWT | Validated; `Idempotency-Key` honoured; returns 201 |
| `POST /api/orders/:id/clone` | JWT | 201 |
| `PATCH /api/orders/:id` | JWT | Updates status. `version` optional: if supplied and stale, 409 with latest record. 404 on missing id |
| `GET/POST/PATCH/DELETE /api/managements` | JWT; writes Admin or Production Manager | |
| `GET /api/admin/dlq`, `POST /api/admin/dlq/:id/retry`, `DELETE /api/admin/dlq/:id` | Admin | paginated |
| `GET /api/events/stream` (SSE), `GET /api/events/poll` | stream ticket / JWT | SSE cannot send `Authorization`; use short-lived single-use stream ticket from `POST /api/events/ticket` |
| `GET /api/health` | public | DB latency, WAL, queue depth, DLQ count, heap, clock skew, Malaysian server time |

`/api/v1` is the canonical router; `/api` is an alias. `AUTH_ENABLED=false` env flag disables auth and CSRF for evaluator convenience (default true; README shows a `curl` login → create → patch flow). Roles: `Admin`, `Production Manager`, `Shop Floor Operator`. Operators may update status only.

CSRF: required only on cookie-authenticated routes (`/auth/refresh`) via double-submit token. Bearer-authenticated requests are not CSRF-exposed. Rate limit returns 429 with `Retry-After`. CORS allow-list from env.

## 7. Priority engine (deterministic, in `orderService`)
`calculatePriority(quantity, dueDate, nowMYT)`
- days = whole calendar-day delta in `Asia/Kuala_Lumpur`.
- `urgency = clamp(60 - 4 * (days - 2), 0, 60)`; days <= 2 (including overdue) gives 60; overdue also sets `urgent: true`.
- `volume = min(40, round(quantity / 25))`.
- `score = urgency + volume` (1–100, minimum 1).
- Tier: `>= 75` Critical, `45–74` High, `< 45` Normal.
- Boundary tests: days = overdue, 0, 2, 3, 17, 30; qty = 1, 12, 13, 1000, 5000.

## 8. Database
`better-sqlite3`; `PRAGMA journal_mode=WAL; synchronous=NORMAL; foreign_keys=ON; busy_timeout=5000`; `:memory:` when `NODE_ENV=test`. `schema_migrations(version,name,applied_at)`. Explicit column lists only. Indexes: `idx_orders_priority_due (priority_score DESC, due_date ASC)`, `idx_orders_status_due (status, due_date ASC)`, unique `idx_orders_code (order_code)`, `idx_dlq_status_failed_at (status, failed_at DESC)`. `production_orders` columns: `id, order_code (PO-XXXXXX), product_name, quantity, status, due_date, priority_score, priority_tier, version, created_at, updated_at`. Optimistic update: `UPDATE ... SET version = version + 1 WHERE id = ? AND version = ?`. Idempotent seed of 6 realistic Malaysian/global industrial orders when empty and not in test (CNC Aerospace Aluminum Housing, 5-Axis Servo Actuator, Hydraulic Manifold Block, SMT PCB Controller Rev-D, plus two more). Export `docs/schema.sql`.

## 9. Constraints
Zero stubs or TODOs in shipped scope. Clean git hygiene. Zero runtime errors. Evidence before "done".
