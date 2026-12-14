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
| T12 | At least 2 backend unit tests | P0 | `backend/tests/orders.test.js`, `tests/priority.test.js`, `securityAndResilience.test.js`, `chaos.test.js` | `npm test` at root (79 passing) | verified |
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
| T23 | Database schema and seed data | P0 | `docs/schema.sql`, `migrations/001_init.sql`, `config/seed.js` | `backend/tests/orders.test.js` (seed + non-test guard) | verified |
| T24 | AI Usage Log (prompt, output, how used) | P0 | `README.md`, `docs/ai-log/phase-*.md` | `README.md` section 13 quotes each phase prompt verbatim, links the phase log and states what was hand-edited | verified |
| T25 | Clean, modular, consistent code | P0 | whole repo (layer rule below) | `npm run lint` | verified |
| T26 | Public repo, README link, live URL | P0 | `README.md` | README is in the repo; the public push and any live URL are user-owned. No URL is claimed | built (README); push and URL user-owned |
| T27 | Optional: JWT auth + RBAC | P1 | `services/authService.js`, `middleware/authMiddleware.js`, `rbacMiddleware.js` | `backend/tests/securityAndResilience.test.js` (401, login, refresh replay, CSRF, RBAC) | verified |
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

## Spec rules beyond Task.txt

| ID | Rule (00-overview / phase spec) | Tier | File(s) | Test or command | Status |
|---|---|---|---|---|---|
| S1 | Response envelope `{success,data,meta,message}` / error `{success:false,message,errors,correlationId}` | P0 | `controllers/*`, `middleware/errorHandler.js` | `backend/tests/orders.test.js` (envelope shape) | verified |
| S2 | `Asia/Kuala_Lumpur` business time, UTC storage, `X-Server-Time` header | P0 | `services/orderService.js` (day helper), `app.js` | `backend/tests/priority.test.js` (TZ cases), header check | verified |
| S3 | WCAG AA, `prefers-reduced-motion`, motion < 300 ms | P0 | `styles/tokens.css`, `styles/main.css` (reduced-motion block) | axe 0 violations on 7 scans; `--badge-warning-text` moved to `#92400E` (6.11:1 on the composited tint); reduced motion emulated (0.01 ms, dialogs and view transitions off), dialog 260 ms with motion on; `review-animations` verdict Approve | verified |
| S4 | Layers: no SQL in controllers, no URL building in components | P0 | `repositories/*`, `controllers/*`, `frontend/src/api/client.js` | `npm run lint` (exit 0); API calls only through `api/client.js` | verified |
| S5 | `/api/v1` canonical with `/api` alias; `AUTH_ENABLED=false` escape hatch | P1 | `routes/apiRoutes.js`, `config/env.js` | `backend/tests/orders.test.js` (alias), `securityAndResilience.test.js` (bypass) | verified |
| S6 | Priority formula and tiers from spec §7 | P1 | `services/orderService.js` | `backend/tests/priority.test.js` | verified |

## Deferred (README roadmap, not built)

Distributed lock / leader election, encryption at rest, list virtualisation, PostgreSQL partitioning, read replicas — all meaningless on a single SQLite node. See `README.md` → Deferred / Roadmap.
