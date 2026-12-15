# Requirements traceability

Status values: planned → built → verified. Evidence means a command that was actually run.

## Task.txt and optional features

| ID | Source line (Task.txt) | Tier | File(s) | Test or command | Status |
|---|---|---|---|---|---|
| T1 | Vue 3 single-page dashboard | P0 | `frontend/src/App.vue`, `main.js`, `views/DashboardView.vue` | `npm run build -w frontend` (113 modules, exit 0); routes loaded in the browser | verified |
| T2 | Order list columns: Order ID, Product Name, Quantity, Status, Due Date | P0 | `frontend/src/components/OrderTable.vue` | `frontend/tests/OrderTable.spec.js` (8 tests: headers, `scope="col"`, captions, badges, tabular cells, actions, clone emit) | verified |
| T3 | Create form: Product Name, numeric Quantity, date picker | P0 | `frontend/src/components/OrderForm.vue` | `frontend/tests/OrderForm.spec.js` (8 tests: labels, payload, errors, blur validation, ready indicator, disabled, optimistic retry, clone) | verified |
| T4 | Button to update status (Pending ↔ In Progress, advance to Completed) | P0 | `components/OrderTable.vue`, `stores/order.js`, `controllers/orderController.js` | `frontend/tests/OrderTable.spec.js` (action labels and emitted status) + `backend/tests/orders.test.js` (PATCH cases); manual PO-000001 → In Progress | verified |
| T5 | Responsive UI | P0 | `styles/tokens.css`, `styles/main.css` | `npm run build`; manual 390 px, 900 px, 1024 px, 1440 px. `scrollWidth 375 = clientWidth 375`, targets 44×44 | verified |
| T6 | Accessibility: keyboard navigation, ARIA labels | P0 | `components/*.vue`, `views/*.vue` | `npm run verify:ui -w frontend`: axe-core WCAG A+AA 0 violations on 7 scans (3 views × 2 themes, one at 375 px); keyboard `n` → product → quantity → due date → Esc; focus visible, skip link. `npm run lint` | verified |
| T7 | Pinia state management | P0 | `frontend/src/stores/order.js`, `stores/ui.js`, `stores/auth.js`, `stores/management.js`, `stores/dlq.js` | `npm run build`; five `defineStore` calls; the clean-clone create and status change both ran through `stores/order.js` | verified |
| T8 | Express REST API: GET, POST, PATCH /api/orders | P0 | `routes/apiRoutes.js`, `controllers/orderController.js`, `services/orderService.js` | `backend/tests/orders.test.js` | verified |
| T9 | Input validation (quantity positive integer, due date valid) | P0 | `middleware/validateRequest.js`, `services/orderService.js` | `backend/tests/orders.test.js` (400 cases) | verified |
| T10 | SQLite storage | P0 | `config/db.js`, `migrations/001_init.sql`, `repositories/orderRepository.js` | `backend/tests/orders.test.js` (`:memory:`) | verified |
| T11 | Error handling with status codes and messages | P0 | `middleware/errorHandler.js`, `config/env.js` | `backend/tests/orders.test.js` (404/409/500) | verified |
| T12 | At least 2 backend unit tests | P0 | `backend/tests/orders.test.js`, `tests/priority.test.js`, `securityAndResilience.test.js`, `chaos.test.js`, `auth.test.js`, `googleAndRecaptcha.test.js`, `notifications.test.js`, `sessions.test.js`, `orderDeleteAndSort.test.js`, `seedAndCleanup.test.js` | `cd backend && npm test` (10 suites, 141 tests) | verified |
| T13 | Frontend test (order list render) | P0 | `frontend/tests/OrderTable.spec.js`, `OrderForm.spec.js` | `npm test -w frontend` (2 files, 16 tests) | verified |
| T14 | Testing strategy in docs | P0 | `README.md` (Testing strategy) | Phase 6 review; the suite table and commands are in `README.md` section 8 and `docs/ai-log/phase-6.md` | verified |
| T15 | Scalability for thousands of orders | P0 | `repositories/orderRepository.js` (indexes, pagination), `README.md` | `docs/schema.sql` index review; `README.md` section 6 names the current limit and the keyset, PostgreSQL and replica next steps | verified |
| T16 | Docs: microservices / distributed extension | P0 | `README.md` (Architecture, Roadmap) | `README.md` section 7: bounded context, gateway, broker, outbox, saga, idempotent consumers and migration steps | verified |
| T17 | README: setup instructions | P0 | `README.md` | `npm run setup`, `cp .env.example backend/.env`, `npm run dev`, `npm test`, `npm run build`, `npm run lint` all run from the root | verified |
| T18 | README: technical choices and library justification | P0 | `README.md` (Tech choices table), `docs/PLAN.md` | Phase 6 review; every direct dependency has a reason and a rejected alternative, versions re-checked with `npm view` on 2026-12-15 | verified |
| T19 | README: architecture overview | P0 | `README.md`, `docs/PLAN.md` (module map) | `README.md` section 4: ASCII diagram, layer table, data model, seed note, link to `docs/schema.sql` | verified |
| T20 | README: scalability approach and improvements | P0 | `README.md` | `README.md` section 6: indexes, pagination, stateless API, PostgreSQL, replicas, caching, partitioning, deploys and recovery | verified |
| T21 | README: assumptions | P0 | `README.md` | `README.md` section 10: SQLite, demo users, timezone, status flow, priority formula, order codes | verified |
| T22 | Stakeholder paragraph (80% automation) | P0 | `README.md` | `README.md` section 12; the 80% figure is stated as the company goal, not a measured result | verified |
| T23 | Database schema and seed data | P0 | `docs/schema.sql`, `migrations/001_init.sql`, `migrations/002_security.sql`, `migrations/003_resilience.sql`, `migrations/004_auth_users.sql`, `config/seed.js` | `seedAndCleanup.test.js` (14 orders, 5 Critical / 5 High / 4 Normal, all statuses, 6 managements, 12 notifications, 8 users, idempotent); `npm run db:reset` prints the same counts; `docs/schema.sql` regenerated from all four migrations | verified |
| T24 | AI Usage Log (prompt, output, how used) | P0 | `README.md`, `docs/ai-log/phase-*.md` | `README.md` section 13 quotes each phase prompt verbatim, links the phase log and states what was hand-edited | verified |
| T25 | Clean, modular, consistent code | P0 | whole repo (layer rule below) | `npm run lint` | verified |
| T26 | Public repo, README link, live URL | P0 | `README.md` | README is in the repo; the public push and any live URL are user-owned. No URL is claimed | built (README); push and URL user-owned |
| T27 | Optional: JWT auth + RBAC | P1 | `services/authService.js`, `middleware/authMiddleware.js`, `rbacMiddleware.js`, `repositories/userRepository.js`, `repositories/authRepository.js` | `backend/tests/securityAndResilience.test.js` (401, login, refresh replay, CSRF, RBAC), `auth.test.js` (DB users, status codes, lockout, reset), `googleAndRecaptcha.test.js` | verified |
| T28 | Optional: AI priority score | P1 | `services/orderService.js` (`calculatePriority`) | `backend/tests/priority.test.js` | verified |
| T29 | Optional: deployment and live URL | P1 | `README.md` (Deferred / Roadmap) | Not deployed: SQLite needs a persistent volume and no deployment target or credentials were supplied. The smallest next step is recorded | deferred |
| E1 | Clone order | P1 | `controllers/orderController.js`, `services/orderService.js` | `backend/tests/orders.test.js` (clone cases) | verified |
| E2 | Optimistic locking, idempotency | P1 | `middleware/idempotency.js`, `repositories/orderRepository.js` | `backend/tests/orders.test.js` (409 stale version, idempotent replay) | verified |
| E3 | Light and dark theme | P1 | `styles/tokens.css`, `stores/ui.js`, `components/AppHeader.vue`, `index.html` (pre-paint script) | `npm run build`; manual toggle persisted across reload in both themes, no flash | verified |
| E4 | SSE and long-poll | P2 | `infrastructure/eventBus.js`, `controllers/eventController.js`, `routes/apiRoutes.js`, `composables/useRealtimeSync.js` | `backend/tests/securityAndResilience.test.js` (single-use ticket, poll); manual: order events reached the drawer with no reload | verified |
| E5 | Job queue, backoff, DLQ, DLQ page | P2 | `infrastructure/jobQueue.js`, `dlqRepository.js`, `views/FailedJobsDlqView.vue` | `backend/tests/chaos.test.js`, `securityAndResilience.test.js` (DLQ CRUD); manual: inspect payload, purge with confirm, empty state | verified |
| E6 | Circuit breaker, chaos test | P2 | `infrastructure/circuitBreaker.js` | `backend/tests/chaos.test.js` (open, half-open, recover, overflow 429) | verified |
| E7 | Deep health and monitor | P2 | `controllers/healthController.js`, `infrastructure/healthMonitor.js` | `backend/tests/securityAndResilience.test.js` (health shape) | verified |
| E8 | Management CRUD page, RBAC | P2 | `controllers/managementController.js`, `views/ManagementsView.vue` | `backend/tests/securityAndResilience.test.js` (CRUD + RBAC); manual create/edit/delete with the themed confirm | verified |
| E9 | Design-system craft rules (spec 04a) | P1 | `docs/DESIGN-RULES.md`, `styles/*.css`, `index.html` | `npm run build`; axe AA on both themes; Lighthouse accessibility 100; 375/1280 no horizontal scroll; `anti-slop/audit-001-2026-12-15.md` (7 findings, all fixed) | verified |
| E10 | Motion rules (spec 04b) | P2 | `styles/main.css` (motion block), `tokens.css` (motion tokens), `components/StatusBadge.vue`, `FlashAlertContainer.vue`, `AppHeader.vue`, `KpiSummaryBar.vue`, `OrderTable.vue`, `main.js` (view transitions) | `frontend/tests/OrderTable.spec.js` (touch long press); browser: entrance/dialog/toast transitions measured, reduced motion at 0.01 ms and an instant dialog, card long press changed status, 158 frames mean 6.3 ms | verified |
| R1 | Phase 8: Login, register (rate limited), forgot password pages | P1 | `controllers/authController.js`, `services/authService.js`, `schemas.js`, `config/seed.js` | `backend/tests/auth.test.js` (19 tests: register 202 uniformity, honeypot, policy, status codes, lockout, forgot/reset, bootstrap) | built (API); pages in 8C |
| R2 | Phase 8: Slow elegant gradient background | P1 | | | planned |
| R3 | Phase 8: Animated entry into dashboard | P1 | | | planned |
| R4 | Phase 8: Reward early, punish late | P1 | | | planned |
| R5 | Phase 8: Inline validation, common password caught at once | P1 | `shared/commonPasswords.js`, `services/passwordService.js` (server half) | `auth.test.js` (common list, email local part, 10-character floor) | built (server); inline UI in 8C |
| R6 | Phase 8: Password continuity (monospace dot-to-letter morph) | P1 | | | planned |
| R7 | Phase 8: Optimistic updates | P1 | | | planned |
| R8 | Phase 8: Google OAuth (latest) | P1 | `services/googleAuthService.js`, `controllers/authController.js`, `routes/apiRoutes.js` | `backend/tests/googleAndRecaptcha.test.js` (valid, nonce mismatch, unverified email, invalid token, role ticket single use, link-and-clear-password) | built (backend); button in 8C |
| R9 | Phase 8: reCAPTCHA (latest) and rate limits on login, register, forgot | P1 | `services/recaptchaService.js`, `middleware/rateLimiter.js`, `infrastructure/rateLimitStore.js`, `infrastructure/loginThrottle.js` | `googleAndRecaptcha.test.js` (low score, wrong action, hostname, fail closed, disabled); `auth.test.js` (429 + Retry-After, progressive lockout) | built (backend); widget in 8C |
| R10 | Phase 8: Email syazwanmarzuki7103@gmail.com wired in | P1 | `services/mailService.js`, `config/env.js` (`MAIL_FROM`, `ADMIN_BOOTSTRAP_EMAIL`), `.env.example` | `auth.test.js` reads the `.eml` outbox: registration to the bootstrap address, reset and password-changed mail | built (backend); SMTP keys are an owner step |
| R11 | Phase 8: Role choice, Awaiting Confirmation page, admin-only approval | P1 | `services/authService.js` (pending token, status), `middleware/authMiddleware.js`, `config/seed.js` | `auth.test.js` (pending/rejected/suspended codes, `/auth/status`, role whitelist); `notifications.test.js` (admin registration notice) | built (registration backend); approval in 8D, page in 8C |
| R12 | Phase 8: Full CRUD users page | P1 | | | planned |
| R13 | Phase 8: Admin App Header | P1 | | | planned |
| R14 | Phase 8: Approved accounts usable with curl | P1 | `routes/apiRoutes.js` (`/auth/token`, `/auth/token/refresh`), `services/authService.js`, `middleware/rateLimiter.js`, `schemas.js` | `sessions.test.js` (token pair in the body with no cookie, `expiresIn` 900, shared lockout, pending/rejected/suspended refused, rotation and replay); live `curl.exe` flow login → list → create → patch → delete → restore → refresh | verified (README example in 8G) |
| R15 | Phase 8: 30-minute idle timeout to auth page | P1 | `middleware/authMiddleware.js`, `services/authService.js` (session `sid`, `isIdle`, `idleState`), `controllers/eventController.js`, `config/env.js`, `.env.example` | `sessions.test.js` (401 `SESSION_IDLE_TIMEOUT` on access and refresh, activity resets the window, one write per minute, notification and event polling do not count) | built (server); client timer, dialog and redirect in 8C |
| R16 | Phase 8: Animated sorting on every table | P1 | `sort.js` (whitelist per resource), `schemas.js`, `repositories/{order,management,dlq,notification}Repository.js` | `orderDeleteAndSort.test.js` (order/managements/DLQ/notification ordering, three rejected sort values return 400 on `sort`) | built (server sort); table UI and motion in 8D/8E |
| R17 | Phase 8: Mobile friendly at 320px | P1 | | | planned |
| R18 | Phase 8: CTA pill morphs into modal | P1 | | | planned |
| R19 | Phase 8: Spring 400/28 drags and toggles; delete and mark-as-read | P1 | | | planned |
| R20 | Phase 8: Action button morph incl. SweetAlert | P1 | | | planned |
| R21 | Phase 8: 40ms stagger | P1 | | | planned |
| R22 | Phase 8: Layout animation on removal | P1 | | | planned |
| R23 | Phase 8: Rolling numbers | P1 | | | planned |
| R24 | Phase 8: Modal exit 150ms fade and scale | P1 | | | planned |
| R25 | Phase 8: DB cleanup and 14 realistic demo records | P1 | `services/maintenanceService.js`, `scripts/db-cleanup.js`, `scripts/db-reset.js`, `config/db.js` (`resetDatabase`), `config/seed.js`, `app.js` (daily job) | `seedAndCleanup.test.js` (seed counts and coverage, idempotency, `db:reset` twice leaves no duplicates, retention boundaries keep a recent row and an unread notification); `npm run db:reset` → orders 14, managements 6, users 8, notifications 12; `npm run db:cleanup` → 0/0/0/0/0/0 on a fresh database | verified |

## Spec rules beyond Task.txt

| ID | Rule (00-overview / phase spec) | Tier | File(s) | Test or command | Status |
|---|---|---|---|---|---|
| S1 | Response envelope `{success,data,meta,message}` / error `{success:false,message,errors,correlationId}` | P0 | `controllers/*`, `middleware/errorHandler.js` | `backend/tests/orders.test.js` (envelope shape) | verified |
| S2 | `Asia/Kuala_Lumpur` business time, UTC storage, `X-Server-Time` header | P0 | `services/orderService.js` (day helper), `app.js` | `backend/tests/priority.test.js` (TZ cases), header check | verified |
| S3 | WCAG AA, `prefers-reduced-motion`, motion < 300 ms | P0 | `styles/tokens.css`, `styles/main.css` (reduced-motion block) | axe 0 violations on 7 scans; `--badge-warning-text` moved to `#92400E` (6.11:1 on the composited tint); reduced motion emulated (0.01 ms, dialogs and view transitions off), dialog 260 ms with motion on; `review-animations` verdict Approve | verified |
| S4 | Layers: no SQL in controllers, no URL building in components | P0 | `repositories/*`, `controllers/*`, `frontend/src/api/client.js` | `npm run lint` (exit 0); API calls only through `api/client.js` | verified |
| S5 | `/api/v1` canonical with `/api` alias; `AUTH_ENABLED=false` escape hatch | P1 | `routes/apiRoutes.js`, `config/env.js` | `backend/tests/orders.test.js` (alias), `securityAndResilience.test.js` (bypass) | verified |
| S6 | Priority formula and tiers from spec §7 | P1 | `services/orderService.js` | `backend/tests/priority.test.js` | verified |
| S7 | Phase 8 §3.8 order soft delete: Admin/Production Manager only, optional version, audit row, 404 on repeat, restore for Undo, list and KPI ignore deleted rows | P1 | `repositories/orderRepository.js` (`softDelete`, `restore`, `findAnyById`), `services/orderService.js` (`deleteOrder`, `restoreOrder`), `routes/apiRoutes.js` | `orderDeleteAndSort.test.js` (delete hides the row, 404 on repeat, audit row written, 409 on a stale version, operator 403 / manager 200, restore bumps the version, 400 on a live order) | verified |
| S8 | Phase 8 §3.8 sort whitelist: `sort=field:dir`, never interpolates user input, stable `id` tiebreak | P1 | `sort.js`, `schemas.js` | `orderDeleteAndSort.test.js` (ascending and descending order, `password:asc` / `id; DROP TABLE users;--` / `product_name` all 400 with field `sort`) | verified (server) |

## Deferred (README roadmap, not built)

Distributed lock / leader election, encryption at rest, list virtualisation, PostgreSQL partitioning, read replicas — all meaningless on a single SQLite node. See `README.md` → Deferred / Roadmap.
