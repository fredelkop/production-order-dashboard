# SuDu AI Production Order Dashboard

A production order queue for a manufacturing shop floor. A Vue 3 single-page app sits over an
Express API and a SQLite database. Planners create orders, rank them by an explainable priority
score, move them through Pending, In Progress and Completed, and see live updates from other
sessions. Failed hand-offs to the MES land in a dead-letter queue that an administrator can retry or
clear.

## Contents

1. [Overview and live URL](#1-overview-and-live-url)
2. [Quick start](#2-quick-start)
3. [Features by tier and API reference](#3-features-by-tier-and-api-reference)
4. [Architecture overview](#4-architecture-overview)
5. [Technical choices and library justification](#5-technical-choices-and-library-justification)
6. [Scalability](#6-scalability)
7. [Extending to microservices](#7-extending-to-microservices)
8. [Testing strategy](#8-testing-strategy)
9. [Security](#9-security)
10. [Assumptions and trade-offs](#10-assumptions-and-trade-offs)
11. [Deferred / Roadmap](#11-deferred--roadmap)
12. [Stakeholder paragraph](#12-stakeholder-paragraph)
13. [AI Usage Log](#13-ai-usage-log)

## 1. Overview and live URL

**Live URL: not deployed.** The API keeps its data in a SQLite file on the local disk. That needs a
persistent volume, and no deployment target or credentials were supplied for this pre-task. The
repository and the local run are the deliverable. Deployment notes sit in
[Deferred / Roadmap](#11-deferred--roadmap).

What runs locally:

- `frontend/` is a Vue 3 SPA with Pinia, Vue Router and Vite.
- `backend/` is an Express 5 API with Zod validation, JWT auth, RBAC, a priority engine, an event
  bus for SSE and long-poll, a retrying job queue, a circuit breaker and a dead-letter queue.
- `docs/schema.sql` is the generated schema. Six seed orders load on the first run when the
  database is empty (never in tests).

## 2. Quick start

### Prerequisites

- Node 22.12 or later and npm 10 or later (`node -v`, `npm -v`).
- Ports 3001 (API) and 5173 (SPA) free.
- `better-sqlite3` is a native module. A prebuilt binary is normally available for current Node
  versions; if one is missing for your platform, its installer needs a C++ build toolchain and the
  Node headers.

### Install and run

From the repository root:

```bash
npm run setup
cp .env.example backend/.env    # optional, the development defaults work with no file
npm run dev
```

Open <http://localhost:5173>. The API answers on <http://localhost:3001/api>.

The API reads `.env` from `backend/` because npm runs each workspace in its own directory. With no
file, the defaults in `backend/src/config/env.js` apply: port 3001, auth on, SQLite at
`backend/data/production-orders.sqlite`, CORS for `http://localhost:5173`.

### Verify

```bash
npm test        # backend Jest suites, then frontend Vitest suites
npm run build   # production SPA in frontend/dist
npm run lint    # ESLint over the repo
```

`npm test` runs 79 backend tests and 16 frontend tests. `npm run build` builds the SPA with Vite.

### Demo accounts

The app signs in as the Admin demo user on load, and the header has a role switcher for the other
two. Every switch is a real `POST /auth/login`, so the API verifies the password like any other
login. These accounts are an evaluation affordance and must be removed before any real deployment.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@sudo.ai` | `Admin123!` |
| Production Manager | `manager@sudo.ai` | `Manager123!` |
| Shop Floor Operator | `operator@sudo.ai` | `Operator123!` |

### API demo with curl

Run this from Git Bash, WSL, macOS or Linux while `npm run dev` is running. It logs in, creates an
order, then advances it to In Progress. Node reads the JSON because Node is already a prerequisite;
substitute `jq` if you have it.

```bash
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@sudo.ai","password":"Admin123!"}' \
  | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).data.accessToken')

ORDER=$(curl -s -X POST http://localhost:3001/api/orders \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: demo-$(date +%s)" \
  -d '{"productName":"Demo Aluminum Bracket","quantity":24,"dueDate":"2030-06-30"}')

ID=$(echo "$ORDER" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).data.id')
echo "$ORDER" | node -pe 'JSON.stringify(JSON.parse(require("fs").readFileSync(0,"utf8")).data, null, 2)'

curl -s -X PATCH "http://localhost:3001/api/orders/$ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"In Progress"}' \
  | node -pe 'JSON.stringify(JSON.parse(require("fs").readFileSync(0,"utf8")).data, null, 2)'
```

### Skip auth for a quick inspection

Set `AUTH_ENABLED=false` before the API starts. Every request is then signed in as a demo Admin and
CSRF checks are off. Restart the API after changing the flag; it is read at boot.

```bash
AUTH_ENABLED=false npm run dev -w backend
```

```bash
curl -s -X POST http://localhost:3001/api/orders \
  -H 'Content-Type: application/json' \
  -d '{"productName":"No-auth demo","quantity":5,"dueDate":"2030-06-30"}'
```

On PowerShell, use `$env:AUTH_ENABLED='false'; npm run dev -w backend`.

## 3. Features by tier and API reference

### P0: the brief

- Vue 3 SPA with Pinia for order state and Vue Router for the three views.
- Order table with Order ID, Product Name, Quantity, Status and Due Date. Status is a labelled
  badge, never colour alone. Quantity and dates use tabular figures. Below 1024px each row becomes a
  labelled card.
- Create dialog with Product Name, numeric Quantity and the native `<input type="date">`. Errors
  appear per field, the first invalid field receives focus, and the submit button stays disabled
  until the payload is valid.
- Status button per row: Pending to In Progress, In Progress to Pending or Completed. Completed is
  terminal for non-admins; an Admin can correct a mistaken transition.
- Responsive layout from 375px up, keyboard operation, visible focus, skip link, ARIA labels and
  live regions. Axe reports no serious or critical WCAG A or AA violation on the three views in
  both themes.
- Express API with `GET /api/orders`, `POST /api/orders` and `PATCH /api/orders/:id`. Zod validates
  every request. Errors use one envelope and the right HTTP status code, with a correlation id.
- SQLite with WAL, an idempotent seed of six realistic orders, and the schema exported to
  [`docs/schema.sql`](docs/schema.sql).
- 79 backend tests and 16 frontend tests. Strategy and gaps are in
  [Testing strategy](#8-testing-strategy).

### P1: security, priority and editing

- JWT auth with three roles and RBAC. Operators may update status only. Admin and Production
  Manager may create, clone and edit management records. Only Admin may use the dead-letter
  endpoints.
- Access token 15 minutes in memory, refresh token 7 days in an httpOnly cookie, rotation with
  replay detection that revokes the whole session family.
- Explainable priority score and tier (Critical, High, Normal) from quantity and due date in
  `Asia/Kuala_Lumpur`. This is the brief's optional mock AI feature, and the formula is in
  [Assumptions and trade-offs](#10-assumptions-and-trade-offs).
- Clone order, optimistic locking with `version` and a 409 that returns the latest record, and
  `Idempotency-Key` replay for creates.
- Rate limiting on the API and the login route, with `Retry-After` on 429. Double-submit CSRF on the
  cookie-authenticated refresh and logout routes.
- Light and dark theme, chosen from `prefers-color-scheme` on first visit, persisted, with a
  pre-paint script so there is no flash.
- KPI bar with total, pending, in progress and critical counts. Search, status tabs, tier filter and
  pagination. Flash alerts for actions that succeed or fail.

### P2: resilience and operations

- SSE stream with a single-use, 30-second ticket (an EventSource cannot send an Authorization
  header), plus a long-poll endpoint for clients that cannot hold a stream. The header shows the
  connection state and a notification drawer lists incoming order events.
- Job queue with a 1000-job cap, 3 retries, exponential backoff with jitter, and a dead-letter
  record when retries run out or the queue overflows.
- Circuit breaker around the simulated ERP to MES hand-off: 5 failures open it, a 10-second reset
  window allows one half-open probe, and a 3-second timeout bounds each call.
- Dead letters admin page with payload inspection, retry and purge, behind a themed confirmation.
- Managements CRUD page for production lines with code, name, site, daily capacity and active
  state.
- Deep health endpoint with database latency, WAL mode, queue depth, DLQ count, heap use, clock
  skew, the configured timezone, subscriber count and uptime. A 30-second monitor publishes
  `health.degraded` when a threshold is crossed.
- Chaos tests drive retry, DLQ landing, breaker open and recovery, and queue overflow.
- Reduced motion, view transitions, a 550ms long press on phone cards, and a toast system with an
  `aria-live` region.

### API reference

`/api/v1` is the canonical router and `/api` is an alias. Send JSON. A successful response is
`{ "success": true, "data": ..., "meta": ... }`; an error is
`{ "success": false, "message": "...", "errors": [], "correlationId": "..." }`.

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/health` | public | Database, queue, DLQ, heap, clock and subscriber snapshot |
| POST | `/auth/login` | public | Email and password. Rate limited. Sets the refresh and CSRF cookies |
| POST | `/auth/refresh` | refresh cookie + CSRF | Rotates the refresh token and detects replay |
| POST | `/auth/logout` | refresh cookie + CSRF | Revokes the refresh token |
| GET | `/auth/me` | access token | Current user |
| POST | `/events/ticket` | access token | Single-use ticket for the SSE stream, valid 30 seconds |
| GET | `/events/stream?ticket=...` | stream ticket | Server-sent events with a 15-second heartbeat |
| GET | `/events/poll?since=0&timeoutMs=25000` | access token | Long-poll. Returns when an event arrives or the timeout expires |
| GET | `/orders` | access token | `page`, `limit` (max 100), `status`, `tier`, `q`. Sorted by priority, then due date |
| POST | `/orders` | Admin or Production Manager | Validated create. Honours `Idempotency-Key`, returns 201 |
| POST | `/orders/:id/clone` | Admin or Production Manager | Copies product, quantity and due date. Returns 201 |
| PATCH | `/orders/:id` | access token | `status` plus optional `version`. A stale version returns 409 with the latest record |
| GET | `/managements` | access token | `page`, `limit`, `q`, `active` |
| GET | `/managements/:id` | access token | One production line |
| POST | `/managements` | Admin or Production Manager | Code, name, site, daily capacity, active |
| PATCH | `/managements/:id` | Admin or Production Manager | Partial update |
| DELETE | `/managements/:id` | Admin or Production Manager | Deletes the record |
| GET | `/admin/dlq` | Admin | `page`, `limit`, `status` |
| POST | `/admin/dlq/:id/retry` | Admin | Re-enqueues the payload |
| DELETE | `/admin/dlq/:id` | Admin | Purges the record |

Every response carries `X-Correlation-Id`, `X-Server-Time` and `X-Server-Timezone`. The client uses
`X-Server-Time` to correct clock skew when it decides whether an order is overdue or due soon.

## 4. Architecture overview

```text
Browser
  Vue 3 SPA, Pinia stores, Vue Router, axios
  in-memory access token, refresh cookie
        |
        |  JSON over /api/v1, envelope + correlation id
        v
Express 5 API
  routes -> controllers -> middleware -> services -> repositories -> SQLite (WAL)
                                |             |
                          event bus       job queue
                         /    |    \           |
                 SSE stream  long-poll   MES dispatch
                         \    |    /           |
                      notification drawer   circuit breaker
                                                |
                                         dead-letter queue
                                                |
                                         Admin DLQ page
```

### Layers

| Layer | Responsibility |
|---|---|
| `routes/` | Maps HTTP methods and paths to controllers. `/api/v1` is canonical, `/api` is an alias |
| `controllers/` | Reads `req.valid`, calls one service, sends the envelope. No SQL |
| `middleware/` | Auth, RBAC, CSRF, rate limits, idempotency, Zod validation, errors, correlation ids |
| `services/` | Domain rules: priority, status flow, saga hand-off, auth rotation, DLQ, managements |
| `repositories/` | Every SQL statement, explicit column lists, prepared statements |
| `infrastructure/` | Event bus, job queue, circuit breaker, MES stub, health monitor |
| `config/` | Validated environment, database connection and migrations, idempotent seed |

The layer rule is kept by review: no SQL in controllers or services, no `req` or `res` in
`services/`, and no URL building in components (all calls go through `frontend/src/api/client.js`).
Repositories own the domain queries; the health monitor runs one `SELECT 1` probe of its own.

### Data model

| Table | Purpose |
|---|---|
| `production_orders` | The order queue: code, product, quantity, status, due date, priority, version, timestamps |
| `refresh_tokens` | One row per issued refresh token, with `used_at` for replay detection |
| `idempotency_keys` | Stored response per `Idempotency-Key` so a retry replays instead of duplicating |
| `dead_letters` | Failed jobs with payload, error, attempts, status and timestamps |
| `audit_log` | A record per order create, written by a queued job |
| `managements` | Production lines: code, name, site, daily capacity, active |

Indexes: `idx_orders_priority_due (priority_score DESC, due_date ASC)`,
`idx_orders_status_due (status, due_date ASC)`, unique `idx_orders_code`, and
`idx_dlq_status_failed_at (status, failed_at DESC)`. The full DDL is in
[`docs/schema.sql`](docs/schema.sql).

Seed data: six industrial orders (CNC housing, servo actuator, hydraulic manifold, SMT controller,
valve body, EV cooling plate) are inserted when the table is empty and `NODE_ENV` is not `test`.
The order code is `PO-` plus a zero-padded sequence from `MAX(order_code)` inside the insert
transaction.

## 5. Technical choices and library justification

Every direct dependency is listed. Versions were checked with `npm view <pkg> version` on
2026-12-15 and all were current. The lockfile is committed and `engines` pins Node 22.12 or later.

| Concern | Choice | Why | Alternative rejected |
|---|---|---|---|
| Runtime | Node 22 LTS, ESM | Supported LTS line, and the version this repo is verified on; native ESM matches Vue and Vite tooling | Node 20 (leaves LTS sooner) |
| API | Express 5.3.0 | Stable, minimal, the brief's recommendation, familiar middleware model | Fastify (no need for the extra plugin surface here) |
| Database | better-sqlite3 13.2.0 | Synchronous SQLite is fast on one node and keeps SQL visible for review; WAL handles concurrent reads | PostgreSQL (operationally heavy for a prototype), an ORM (hides the SQL the task asks to judge) |
| Validation | zod 4.6.7 | One schema parses input and produces the error messages | Joi (larger), hand-written checks (duplicated and easy to drift) |
| Auth | jsonwebtoken 9.0.3 | Stateless access token, standard HS256 with a `kid` header | Server sessions (extra store and lookup on every request) |
| Cookies | cookie-parser 1.4.7 | Parses the httpOnly refresh cookie | Hand parsing (edge cases around encoding) |
| Headers | helmet 9.0.0 | Sane security headers in one line | Hand-written headers (easy to miss one) |
| CORS | cors 2.8.6 | Allow-list from `CORS_ORIGINS`, credentials enabled | Manual middleware (preflight handling is easy to get wrong) |
| Rate limit | express-rate-limit 8.7.6 | Standard 429 behaviour and `Retry-After` headers | Custom token bucket (reimplements tested behaviour) |
| UI | Vue 3.5.47 | The brief requires Vue 3 | Vue 2 (end of life) |
| State | Pinia 4.1.0 | The brief allows Pinia, and its setup stores fit the composables | Vuex (older API, no reason to add it) |
| Routing | vue-router 5.7.1 | Deep links to `/managements` and `/dlq`, lazy chunks | Hand-rolled history (loses deep links and focus handling) |
| Build | Vite 8.4.3 | Fast dev server, small config, native ESM | webpack (slower and more config for the same result) |
| HTTP client | axios 1.22.0 | Interceptors for token refresh, timeout, envelope unwrap and retry in one place | `fetch` (would rebuild interceptors and abort handling) |
| Confirmations | sweetalert2 11.26.27 | Accessible confirm dialog with focus management, themed from the tokens | `window.confirm` (blocks the thread, unstyled, inconsistent across browsers) |
| SFC compile | @vitejs/plugin-vue 6.1.1 | Compiles `.vue` files for Vite | Hand-written render functions (no reason) |
| Backend tests | Jest 30.5.2 + Supertest 7.3.2 | The brief names Jest, and Supertest drives the real Express app | Vitest for the API (works, but Jest is already specified and configured) |
| Frontend tests | Vitest 5.1.2 + @vue/test-utils 2.6.0 + jsdom 31.3.0 | Vite-native test runner with a DOM and component mounting | Jest with Babel (a second transform pipeline) |
| Env on Windows | cross-env 10.1.0 | Sets `NODE_ENV=test` and the ESM flag on every platform | Shell-specific syntax (breaks on Windows) |
| Dev command | concurrently 10.1.0 | One command starts the API and the SPA with labelled output | Two terminals (easy to forget one) |
| Lint and format | eslint 10.17.0, eslint-plugin-vue 10.13.0, @eslint/js 10.0.1, eslint-config-prettier 10.2.0, globals 17.15.0, prettier 3.10.3 | Flat config, Vue rules, no formatting fights | No lint (the layer rules would drift) |
| Browser verification | playwright-core 1.66.0 + axe-core 4.14.1 | Dev-only. Drives the Brave or Edge already installed and runs axe scans, no browser download | Full Playwright install (downloads Chromium, which CI does not need) |
| Fonts | IBM Plex Sans and Mono woff2 from @fontsource 5.2.6, OFL | Self-hosted, tabular figures, industrial heritage, no third-party request | Google Fonts CDN (render-blocking third-party CSS and a privacy dependency) |

Dev-only tools (`playwright-core`, `axe-core`) are used by `npm run verify:ui -w frontend` and are
not part of the production bundle. Lighthouse 13.8.0 was run once through `npx` as a measurement and
is not a dependency.

## 6. Scalability

The current design targets one node and the demo volume. The indexes and pagination are what carry
it toward thousands of orders, and every choice below has a next step that does not require
rewriting the services.

| Area | Now | Next step at larger scale |
|---|---|---|
| List queries | `LIMIT`/`OFFSET` with `page` and `limit` (max 100), served by the priority and status indexes. The sort already breaks ties on `id` | Keyset pagination on `(priority_score, due_date, id)` once deep offsets get slow. Add `id` to the priority index for the keyset predicate |
| API state | Stateless. The access token is in memory; no server session | Add more instances behind a load balancer. Move refresh-token and idempotency rows to a shared store first |
| Database | SQLite with WAL, `busy_timeout=5000`, one writer | PostgreSQL. All SQL is in `repositories/`, so the driver, migrations and a few dialect details change, not the services |
| Read volume | One database | Read replicas for list and health queries. Route a just-written order to the primary for a short read-your-writes window |
| Caching | None. KPI counts are four small `limit=1` queries | Redis for KPI counts and the first pages, invalidated on `order.created` and `order.updated`. Multi-process invalidation needs a broker or Redis pub/sub, not the in-process bus |
| History growth | One `production_orders` table | Archive Completed orders older than a retention window into `production_orders_archive`, then partition by `created_at` in PostgreSQL. The list query already filters by status |
| Event fan-out | In-process EventEmitter with a 100-event ring buffer | Redis pub/sub or a message broker so every API instance sees every event. SSE connections are pinned to one instance; the broker fans out |
| Deployments | Build, test and run on one machine | Backward-compatible migrations (expand, backfill, contract), rolling or canary deploys, health-gated rollout, drain SSE connections before stopping an instance |
| Rollback | Git revert plus a database backup | Keep the previous image and a forward fix for schema changes. A destructive migration is never part of the same deploy as the code that stops using the column |
| Disaster recovery | Copy the SQLite file, or `VACUUM INTO` for a consistent snapshot | PostgreSQL point-in-time recovery with offsite backups. Define RPO and RTO before choosing the schedule |
| Cost | One small VM and a disk | Managed PostgreSQL, Redis and a load balancer cost more than one VM. Start with the single node and move a tier at a time when the load justifies it |

Consistency: SQLite gives one writer and serialisable writes, so the current system is closer to CP
for order changes. Replicas and caches move reads toward AP: a stale list for a few seconds is
acceptable for a queue, while a stale status write is not, which is why writes stay on the primary
and use the `version` check.

The SPA is static. A CDN can serve `frontend/dist` and the fonts; the API stays uncached because
every response depends on the caller's role and the current data.

## 7. Extending to microservices

The modular monolith already has the seams: HTTP at the edge, domain logic in services, SQL in
repositories, and events on a bus. Extracting the Order bounded context is the first move because
it owns the queue and the priority rules.

1. Give the Order Service its own database and schema. Copy the order tables, point the repository
   layer at the new connection, and keep the same service tests.
2. Put an API gateway in front. Terminate TLS, validate the access token at the edge, pass the user
   and role as trusted headers or a signed token, and route `/orders` to the Order Service.
3. Replace the in-process event bus with Kafka or RabbitMQ. Publish `order.created` and
   `order.updated` to a topic. Keep the payload shape the UI already consumes.
4. Use the transactional outbox pattern so the database commit and the event publish cannot
   disagree. A relay reads committed outbox rows and publishes them at least once.
5. Add a Saga for the cross-service flow. Order creates a pending record, Scheduling reserves
   capacity, Notification informs the floor. Each step has a compensation, and the saga state is
   durable.
6. Make every consumer idempotent. A consumer stores the event id or uses a natural key, so a
   redelivery does not create a second order or a second audit row.
7. Authenticate service to service with short-lived tokens or mTLS, not a shared static secret.
   The user token stays at the edge; internal calls carry their own identity.
8. Add observability before the split: structured logs with the correlation id that already exists,
   OpenTelemetry traces across gateway, services and broker, and metrics for queue depth, retry
   count, breaker state and DLQ size.
9. Migrate in steps: run the monolith and the new service side by side behind the gateway, mirror
   reads, compare results, move traffic by percentage, then remove the old route. Keep the ability
   to route back until the new service has run cleanly for a release.

Notification stays a separate consumer of order events. The MES hand-off becomes its own service
with the circuit breaker and retry policy it already has. The dead-letter queue stays an operational
tool for every consumer, not a hidden side effect of one.

## 8. Testing strategy

The pyramid is small and deliberate: pure rules first, the HTTP contract second, the UI third, and a
browser pass for what only a browser can prove.

| Suite | What it proves | Command |
|---|---|---|
| `backend/tests/priority.test.js` | Every boundary in the priority formula: overdue, 0, 2, 3, 17 and 30 days; quantities 1, 12, 13, 1000 and 5000; Kuala Lumpur day maths | `npm test -w backend` |
| `backend/tests/orders.test.js` | Create, validation, list filters, sort, pagination, clone, `Idempotency-Key` replay, stale `version` 409, 404, seed and the test guard | `npm test -w backend` |
| `backend/tests/securityAndResilience.test.js` | 401 and 403 paths, login, refresh rotation, replay revocation, CSRF, logout, RBAC, managements CRUD, DLQ CRUD, health shape, SSE ticket, 429 | `npm test -w backend` |
| `backend/tests/chaos.test.js` | Retry backoff, DLQ landing, breaker open and recovery, queue overflow on DLQ retry with 429 | `npm test -w backend` |
| `frontend/tests/OrderTable.spec.js` | Headers, `scope="col"`, caption, badges, tabular cells, action labels, clone emit, phone long press | `npm test -w frontend` |
| `frontend/tests/OrderForm.spec.js` | Labels, payload, field errors, blur validation, ready indicator, disabled state, optimistic retry, clone seed | `npm test -w frontend` |
| `frontend/scripts/verify-ui.mjs` | Real browser: console errors, create and status flows, theme, keyboard, axe on three views in both themes, 375px and 1280px widths, CLS | `npm run verify:ui -w frontend` |

The browser pass needs the API on port 3001, `npm run preview -w frontend` on port 4173, and a
Chromium-family browser. Set `BROWSER_PATH` if discovery fails. It is outside `npm test` because CI
has no browser.

Coverage is not enforced and no percentage is claimed. The suites target the contract and the
failure paths: invalid input, illegal transitions, stale writes, replay, retry exhaustion and
partial infrastructure failure. Axe is a floor, not a substitute for a manual keyboard pass.

What is not covered:

- cross-process behaviour: the event history, rate limiter and refresh store are per process;
- a real MES, real hardware and a real phone;
- load, soak and multi-writer contention tests;
- PostgreSQL behaviour, because the tests run on SQLite `:memory:`;
- field Web Vitals. The Lighthouse and CLS numbers in the phase logs are lab measurements from one
  machine, not field data.

CI (`.github/workflows/ci.yml`) runs `npm ci`, `npm audit --audit-level=high`, `npm run lint`,
`npm test` and `npm run build` on Node 22 for every push to `main` and every pull request.

## 9. Security

| Control | Implementation |
|---|---|
| Access token | HS256, 15 minutes, `kid` header, held in memory by the SPA, sent as `Bearer` |
| Refresh token | HS256, 7 days, httpOnly, SameSite=Lax, `secure` in production, rotated on every refresh |
| Replay detection | A used refresh token revokes every open session for that user and returns 401 |
| CSRF | Double-submit cookie and `X-CSRF-Token` on `POST /auth/refresh` and `/auth/logout`. Bearer requests carry no ambient credential and are not CSRF-exposed |
| Rate limits | 300 requests per minute per IP on `/api`, 20 per minute on login. 429 carries `Retry-After` |
| Validation | Zod at the boundary: quantity is a positive whole number up to 1,000,000, due date is a real `YYYY-MM-DD` calendar date, status is one of three values, names are trimmed and bounded |
| Headers | helmet defaults, `x-powered-by` disabled, CORS allow-list from `CORS_ORIGINS` |
| SQL | Prepared statements and explicit column lists for domain queries. No string-built SQL. The health probe is a single `SELECT 1` |
| RBAC | Operators update status only. Admin and Production Manager write orders and managements. Admin owns the DLQ |
| Integrity | `version` check on status updates, `Idempotency-Key` on creates, unique order codes and management codes |
| Secrets | Development fallbacks only outside production; `NODE_ENV=production` refuses a secret shorter than 32 characters or missing |
| Errors | One envelope, a correlation id on every response, no stack trace or SQL in the body |

Two deliberate evaluation choices are not production security: the demo accounts and automatic
Admin sign-in in the UI, and `AUTH_ENABLED=false`. Both are documented above and must go before a
real deployment. The project makes no compliance claim (no SOC 2, ISO 27001 or similar).

## 10. Assumptions and trade-offs

| Assumption | Choice and reason |
|---|---|
| Deployment | One node with a local SQLite file. The brief recommends SQLite for simplicity, and the task is a prototype |
| Identity | Three fixed demo users with hashed passwords generated at boot. Real user management, SSO and password reset are out of scope |
| Time | Business dates and audit times use `Asia/Kuala_Lumpur` (`en-MY`). Timestamps are stored as UTC ISO-8601. Responses carry `X-Server-Time` so the client can correct skew |
| Due date | A calendar date, not a time. The priority engine compares whole days in Kuala Lumpur, so a due date never depends on the server's local timezone |
| Status flow | Pending to In Progress; In Progress to Pending or Completed; Completed is terminal. The Admin override exists to correct mistakes, and every change increments `version` |
| Priority | `urgency = clamp(60 - 4 * (days - 2), 0, 60)`, `volume = min(40, round(quantity / 25))`, `score = clamp(urgency + volume, 1, 100)`. Tier is Critical at 75 or more, High at 45 to 74, Normal below 45. It is deterministic and explainable, not a trained model |
| Editing | `PATCH /orders/:id` changes status (and checks `version`), as the brief asks. Other fields are immutable after create; clone copies them into a new order |
| Order codes | `PO-` plus a sequence from `MAX(order_code)` inside a synchronous transaction, protected by a unique index. Correct for one writer; a second writer would need a retry on the index |
| Seed data | Six orders load only when the table is empty and `NODE_ENV` is not `test`, so a seed can never make a test pass |
| Live updates | In-process bus with a 100-event history. A client that misses more than 100 events, or a second API process, falls back to a full refresh |
| Scope | The brief's required features are P0. Auth, priority, clone, locking, idempotency, theme, KPI and alerts are P1. SSE, queue, DLQ, breaker, health, managements and the DLQ page are P2. Nothing is stubbed |

## 11. Deferred / Roadmap

These are deliberately not built. Each one is meaningless or disproportionate on a single SQLite
node, and the reason is recorded instead of a stub.

| Item | Why it is deferred |
|---|---|
| Live deployment URL | Needs a persistent volume for SQLite and hosting credentials. The local run is complete; a Render or Fly.io deploy with a mounted disk is the smallest next step |
| Distributed lock and leader election | One API process and one writer. Adding a lock service would be a second source of truth without a second writer |
| Encryption at rest | SQLite has no native page encryption. It belongs in the platform disk or volume encryption, not in application code. Application-level field encryption would break SQL search and sorting |
| List virtualization | The table paginates at 100 rows and the card layout is cheap. Virtualisation would add scroll and focus complexity before there is a measured need |
| PostgreSQL partitioning | A single SQLite table handles the seed and demo volume. Partitioning is a PostgreSQL migration step, not a prototype feature |
| Read replicas | No read pressure and no replication to configure on SQLite. Revisit with the PostgreSQL migration |
| Redis cache | Invalidation across processes needs the broker or Redis pub/sub that comes with horizontal scaling. A cache on one process would only hide the real query cost |
| Real MES integration and real AI model | The MES hand-off is a stub behind the breaker so retries and DLQ can be exercised honestly. A trained model would make the priority score unexplainable and untestable at the boundaries |
| SSO, password reset, user administration | The demo accounts are an evaluation affordance. A real identity provider is a product decision and a separate security review |
| Coverage gate | The suites target contract and failure paths. A percentage gate before the test set stabilizes would reward shallow tests |

## 12. Stakeholder paragraph

SuDu AI's goal is to automate 80% of routine operations, and this dashboard takes the routine part
of production order handling off a planner's desk. It ranks every open order by how soon it is due
and how much work it carries, so the floor can see what to run next without rebuilding a schedule by
hand. Moving an order to In Progress or Completed is one action, and the status is visible to every
signed-in manager at the same time instead of living in a spreadsheet or a radio call. The ranking
uses a published formula rather than a black box, so a planner can explain why an order is at the
top. When the hand-off to the MES stutters, the system retries it, and if it still fails it files the
job in a dead-letter list an administrator can retry or clear, so nothing disappears silently. The
time saved is the repetitive sorting, status chasing and failure cleanup: exactly the work the 80%
goal is aimed at, while people keep the judgement calls.

## 13. AI Usage Log

Tool: OpenCode Desktop. Model: DeepSeek V4.1 Flash through TokenRouter. Each phase ran in its own
session with `AGENTS.md`, the overview and one phase spec loaded, and ended with lint, tests, a build
and a commit. The phase log for each session (prompt, relevant output, evidence and the human
confirmation) is in [`docs/ai-log/`](docs/ai-log/). The prompts below are verbatim. Where a phase
name was left as a placeholder, `docs/PROGRESS.md` named the next phase and that phase spec was used.

What was hand-edited: the phase logs record no manual source edits. The human supplied the prompt
skeleton, chose the antislop mode in phase 5 (`after`), and confirmed each phase export. The user
supplies the final output export.

### Phase 1: scaffold

Exact prompt:

```text
Switch to ponytail lite Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding. mode. With no level, keep the current level, or switch on at the default level if ponytail was off. Lazy senior dev mode, before any code: does it need to exist at all (YAGNI)? Does the standard library do it? A native platform feature? Can it be one line? Build the minimum that works. No unrequested abstractions, no avoidable dependencies, no boilerplate. Mark deliberate simplifications that cut a real corner with a known ceiling using a shortcut: comment that names the ceiling and upgrade path.
```

Relevant output: the workspace layout, `docs/PLAN.md`, the traceability table, package pins,
ESLint and Prettier config, CI workflow and the `.env.example`. Every pin matched `npm view` on
2026-12-14. Incorporated as-is; the human confirmed the phase with no edits. Transcript:
[`docs/ai-log/phase-1.md`](docs/ai-log/phase-1.md).

### Phase 2: backend core

Exact prompt:

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

Relevant output: the Express app factory, environment validation, migrations, repositories, the
priority engine, JWT auth, RBAC, refresh rotation, CSRF, idempotency, the job queue, breaker, DLQ,
health endpoint and the event bus. 41 backend tests passed at the end of the phase. Incorporated
as-is; no hand edits. Transcript: [`docs/ai-log/phase-2.md`](docs/ai-log/phase-2.md).

### Phase 3: backend tests

Exact prompt:

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

Relevant output: `orders.test.js` gained clone, replay, sort, filter, pagination and 409 cases.
`securityAndResilience.test.js` covered auth, CSRF, RBAC, managements, DLQ, health, the SSE ticket
and the 429 limiter. `chaos.test.js` covered retry, DLQ landing, breaker recovery and queue
overflow. 78 tests passed. Incorporated as-is; no hand edits. Transcript:
[`docs/ai-log/phase-3.md`](docs/ai-log/phase-3.md).

### Phase 4a: frontend build

Exact prompt:

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Continue work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

Relevant output: `docs/DESIGN-RULES.md` distilled from eight design skills, the tokens, the SPA
shell, five Pinia stores, the API client with refresh, the order table and form, KPI bar, filters,
theme, notification drawer, managements page, DLQ page and the realtime composable. 10 frontend
tests passed, and the build produced 113 modules. Incorporated as-is; no hand edits. Transcript:
[`docs/ai-log/phase-4a.md`](docs/ai-log/phase-4a.md).

### Phase 4b: motion pass

Exact prompt:

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

Relevant output: motion tokens, press feedback, entrances, badge and check, `@starting-style` dialog
and drawer transitions, toast transitions, icon swap, view transitions and the 550ms phone long
press. The opportunity sweep rejected more motion than it added. 11 frontend tests passed, and the
browser checks covered both reduced-motion states. Incorporated as-is; no hand edits. Transcript:
[`docs/ai-log/phase-4b.md`](docs/ai-log/phase-4b.md).

### Phase 5: verify and review

Exact prompt:

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

Relevant output: 16 frontend tests, lint and build green, a production-build browser pass with zero
console errors, axe reporting no serious or critical violation on seven scans, no horizontal scroll
at 375px or 1280px, throttled CLS 0.000, and Lighthouse 100 for performance, accessibility and best
practices. The pass fixed the warning badge contrast, the CLS from the KPI skeleton and pagination,
the favicon 404 and seven antislop findings. The human chose antislop mode `after`. Transcript:
[`docs/ai-log/phase-5.md`](docs/ai-log/phase-5.md). The numbered audit is
[`anti-slop/audit-001-2026-12-15.md`](anti-slop/audit-001-2026-12-15.md).

### Phase 6: README and AI log

Exact prompt:

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

Relevant output: this README, the phase log, and the progress and traceability updates. Every
command in the Quick start was run from a clean `npm run setup`. Incorporated as written; no hand
edits. Transcript: [`docs/ai-log/phase-6.md`](docs/ai-log/phase-6.md).

### Phase 7: final audit

Exact prompt:

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Continue work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

Relevant output: a line-by-line pass over Task.txt with the file and command behind every claim, a
clean clone that installed, tested (79 backend and 16 frontend tests), built and served the demo
flow, and the repository hygiene checks. Two findings were fixed: the README described a sign-in
screen that does not exist, and traceability listed Pinia as built rather than verified. The phase
log also lists the risks that remain, including the tracked `.agents/skills/` folder and the absent
live URL. Transcript: [`docs/ai-log/phase-7.md`](docs/ai-log/phase-7.md).
