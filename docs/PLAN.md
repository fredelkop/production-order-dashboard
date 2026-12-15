# Plan

Delivered in spec phases 1–7. This file is the frozen map; `docs/PROGRESS.md` tracks where we are.

## Stack

| Concern | Choice | Why |
|---|---|---|
| Runtime | Node 22 LTS, ESM everywhere | Current LTS, native ESM matches Vue/Vite tooling |
| API | Express 5 | Stable, minimal, the brief's recommendation |
| DB | better-sqlite3 13 (WAL) | Synchronous SQLite is the fastest fit for a single node; no ORM to hide SQL from review |
| Validation | zod 4 | Declarative request schemas, one source for parsing and error messages |
| Auth | jsonwebtoken 9 + httpOnly refresh cookie | Stateless access token, rotating refresh with replay detection (P1) |
| Passwords | Node `crypto.scrypt` (N=2^17, r=8, p=1, per-user salt) | OWASP minimum parameters, no native build and no extra dependency; constant-time compare plus a dummy hash for unknown emails |
| Google sign-in | `google-auth-library` 11 (ID-token verification) | Google's current library for Identity Services; verifies audience, issuer, expiry and nonce |
| reCAPTCHA | v3 `siteverify`, behind a provider function and the existing circuit breaker | v3 is Google's recommended score-based version for forms; the manual asked for the current one. Enterprise needs a billing/Google Cloud setup the owner has not created, so v3 is the smaller correct choice (see PROGRESS 2026-12-15) |
| Mail | `nodemailer` 10, file outbox when SMTP is unset | One transport for Gmail app passwords or any SMTP relay; the outbox keeps local development verifiable without secrets |
| Security | helmet, cors, express-rate-limit, double-submit CSRF | Standard, small, well-audited |
| Tests | Jest 30 + Supertest (API), Vitest 5 + Vue Test Utils (UI) | Matches the brief and the Vite stack |
| UI | Vue 3.5 SPA, Pinia 4, Vue Router 5, Vite 8 | Brief requires Vue 3 + Pinia |
| HTTP client | axios | Interceptors for token refresh, timeout, error envelope in one place |

Versions are pinned to `npm view <pkg> version` on 2026-12-14. Lockfile committed. `npm audit` clean at `--audit-level=high` (dev-only moderates remain, see PROGRESS).

## Module map

```text
backend/src
  errors.js        AppError and QueueOverflowError shared by every layer
  envelope.js      success/created response envelopes
  schemas.js       zod request schemas
  config/          env.js (validated env), db.js (connection, pragmas, migrations), seed.js
  middleware/      authMiddleware, rbacMiddleware, csrfMiddleware, rateLimiter,
                   idempotency, validateRequest, errorHandler
  infrastructure/  eventBus, jobQueue, circuitBreaker, mesDispatch, healthMonitor
  repositories/    orderRepository, managementRepository, dlqRepository,
                   authRepository (sessions), userRepository, passwordResetRepository,
                   notificationRepository, idempotencyRepository, auditRepository  (all SQL)
  services/        authService, passwordService, mailService, recaptchaService,
                   googleAuthService, notificationService,
                   orderService (priority engine, saga, workflows), managementService, dlqService
  controllers/     auth, order, management, dlq, health, event, notification      (HTTP only)
  routes/          apiRoutes.js        /api/v1 canonical, /api alias
  migrations/      001_init.sql, 002_security.sql, 003_resilience.sql, 004_auth_users.sql
  app.js           factory, exported for Supertest
  server.js        listen + graceful shutdown
frontend/src
  api/client.js    axios instance, envelope unwrap, 401 refresh
  stores/          auth, order, management, dlq, ui
  composables/     useRealtimeSync, useDebounce, useFeedback
  components/      AppHeader, KpiSummaryBar, OrderForm, OrderTable,
                   SkeletonLoader, FlashAlertContainer
  views/           DashboardView, ManagementsView, FailedJobsDlqView
  styles/          tokens.css, main.css
  App.vue, main.js
```

Rule: controllers never touch SQL, components never build URLs, services never touch `req`/`res`.

## Tier order

1. **P0** (Task.txt): schema + seed → `GET/POST/PATCH /api/orders` with validation → Vue dashboard (table, form, status button) → 2+ backend tests, 1 frontend test → schema export, testing strategy.
2. **P1**: JWT + RBAC, priority engine + tier UI, clone, optimistic locking, `Idempotency-Key`, rate limit, CSRF, light/dark theme, KPI bar, flash alerts.
3. **P2**: SSE + long-poll, job queue with retry/backoff + DLQ, circuit breaker, deep health + monitor, Management CRUD, DLQ admin page, chaos test, confirmations, notification drawer.
4. Documentation and audit: README, AI Usage Log, diagrams, final audit.

A tier is finished (lint, tests, build green) before the next starts. Anything that cannot fit is written into the README "Deferred / Roadmap" section with a reason — never left as a stub.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| `better-sqlite3` native build on a clean clone | Node 22 prebuilds exist; CI runs `ubuntu-latest` with the same pin. Verified locally. |
| Jest on ESM (`import` in tests) | `NODE_OPTIONS=--experimental-vm-modules` in the backend test script, `transform: {}`. |
| Priority engine boundary drift | Table-driven tests for days ∈ overdue/0/2/3/17/30 and qty ∈ 1/12/13/1000/5000 against spec §7. |
| Timezone bugs (UTC vs `Asia/Kuala_Lumpur`) | All day maths through one helper in `orderService`; store UTC, format `en-MY`; `X-Server-Time` for client skew. |
| Auth making the demo hard to inspect | `AUTH_ENABLED=false` documented with a `curl` walkthrough in the README. |
| Concurrent edits clobbering each other | `version` column, `UPDATE ... WHERE version = ?`, 409 returns the latest record. |
| SQLite write contention under SSE + queue | WAL, `busy_timeout=5000`, writes batched per job; circuit breaker isolates slow paths. |
| Scope creep into P2 killing polish | Tier gate above; P2 items are individually droppable to the README roadmap. |
