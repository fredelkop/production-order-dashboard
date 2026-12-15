# SuDu AI Production Order Dashboard

A production order queue for a manufacturing shop floor. Staff sign in, an administrator approves new
accounts, and planners rank orders by an explainable priority score and move them through Pending,
In Progress and Completed. A Vue 3 single-page app sits over an Express API and a SQLite database, and
every open session sees the others' changes without a reload. Failed hand-offs to the MES land in a
dead-letter queue that an administrator can retry or clear.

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

- `frontend/` is a Vue 3 SPA with Pinia, Vue Router and Vite: sign-in, registration, the approval
  status page, the order dashboard, Managements, Failed jobs and the admin Users page.
- `backend/` is an Express 5 API with Zod validation, database-backed auth (scrypt passwords, Google
  sign-in, reCAPTCHA, sessions with a 30-minute idle limit), RBAC, a priority engine, an event bus
  for SSE and long-poll, a retrying job queue, a circuit breaker, a dead-letter queue, mail and a
  notification feed.
- `docs/schema.sql` is the generated schema. The seed loads 14 orders, 6 managements, 12
  notifications and 8 users on the first run when the tables are empty (never in tests, and the
  demo users never in production).

Three roles: Admin, Production Manager and Shop Floor Operator. An Operator may change an order's
status. A Production Manager may also create, clone, edit and delete orders and managements. Admin
adds user management, account approval and the dead-letter queue.

## 2. Quick start

### Prerequisites

- Node 22.12 or later and npm 10 or later (`node -v`, `npm -v`).
- Ports 3001 (API) and 5173 (SPA) free.
- `better-sqlite3` is a native module. A prebuilt binary is normally available for current Node
  versions; if one is missing for your platform, its installer needs a C++ build toolchain and the
  Node headers.

Google sign-in, reCAPTCHA and SMTP are optional. The app runs without any of them; the accounts,
keys and mail steps are in [Owner setup](#owner-setup-google-recaptcha-and-mail).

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

The first boot creates the database, runs the four migrations and seeds the demo data. `npm run
db:reset -w backend` deletes the file, migrates and seeds again; `npm run db:cleanup -w backend`
applies the retention rules.

### Verify

```bash
npm test              # 156 backend tests, then 56 frontend tests
npm run build         # production SPA in frontend/dist
npm run lint          # ESLint over the repo
npm run format:check  # Prettier
npm run test:e2e      # Playwright journey and the 320px sweep
```

`npm run test:e2e` is the one command that needs extra setup: start the API on port 3001 and
`npm run preview -w frontend` on port 4173 first, with a Chromium-family browser installed. The
browser passes are described in [Testing strategy](#8-testing-strategy).

### Sign in

The app opens on `/login`. Sign in with a demo account, or register and wait for an administrator to
approve the account. New registrations appear on `/admin/users` with a pending badge, and an Admin
approves or rejects them there.

| Role | Email | Password (demo mode) |
|---|---|---|
| Admin (bootstrap) | `syazwanmarzuki7103@gmail.com` | `Demo123!` |
| Admin | `admin@sudo.ai` | `Demo123!` |
| Production Manager | `manager@sudo.ai` | `Demo123!` |
| Shop Floor Operator | `operator@sudo.ai` | `Demo123!` |

The seed also creates two pending applicants, one rejected account and one suspended account, so the
Users page has every status to show. `SEED_DEMO_USERS=false` removes those examples and the three
demo roles, and a production start never seeds them. The bootstrap admin takes
`ADMIN_BOOTSTRAP_PASSWORD` when it is set and `DEMO_PASSWORD` in demo mode; with no password at all
it signs in with Google.

### Owner setup (Google, reCAPTCHA and mail)

These need credentials that only the owner can create. All of them are read from `backend/.env`
(or the host's environment settings), and the app skips each feature while its key is empty.

1. Google Cloud console, signed in as `syazwanmarzuki7103@gmail.com`: create a project, configure the
   OAuth consent screen and create an OAuth client ID of type Web. Add `http://localhost:5173` and
   the deployed origin as authorised JavaScript origins. Copy the client ID into `GOOGLE_CLIENT_ID`
   and `VITE_GOOGLE_CLIENT_ID`.
2. Create a reCAPTCHA v3 key for `localhost` and the deployed domain. Put the secret in
   `RECAPTCHA_SECRET_KEY`, the site key in `VITE_RECAPTCHA_SITE_KEY`, and set
   `RECAPTCHA_ENABLED=true`. The API checks the score and the action server-side, plus the hostname
   when `RECAPTCHA_HOSTNAMES` lists the allowed domains. A production start refuses to run with the
   flag on and no secret.
3. Optional mail: set `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS` (a Gmail app password works). With no
   SMTP host, every message is written to `backend/.mail-outbox/` as an `.eml` file and a one-line
   notice is logged.
4. Keep every secret out of the repository. `.env.example` lists the keys with their defaults.

### API demo with curl

Run this from Git Bash, WSL, macOS or Linux while `npm run dev` is running. It gets a token pair from
`/auth/token`, lists pending orders, creates one, moves it to In Progress, deletes it and restores
it. Node reads the JSON because Node is already a prerequisite; substitute `jq` if you have it.

```bash
PAIR=$(curl -s -X POST http://localhost:3001/api/auth/token \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@sudo.ai","password":"Demo123!"}')

TOKEN=$(echo "$PAIR" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).data.accessToken')
REFRESH=$(echo "$PAIR" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).data.refreshToken')

curl -s "http://localhost:3001/api/orders?status=Pending&limit=3" \
  -H "Authorization: Bearer $TOKEN" \
  | node -pe 'JSON.stringify(JSON.parse(require("fs").readFileSync(0,"utf8")).data, null, 2)'

ORDER=$(curl -s -X POST http://localhost:3001/api/orders \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -H "Idempotency-Key: demo-$(date +%s)" \
  -d '{"productName":"Demo Aluminum Bracket","quantity":24,"dueDate":"2030-06-30"}')

ID=$(echo "$ORDER" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).data.id')

curl -s -X PATCH "http://localhost:3001/api/orders/$ID" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"status":"In Progress"}'

curl -s -X DELETE "http://localhost:3001/api/orders/$ID" -H "Authorization: Bearer $TOKEN"
curl -s -X POST "http://localhost:3001/api/orders/$ID/restore" -H "Authorization: Bearer $TOKEN"

REFRESH=$(curl -s -X POST http://localhost:3001/api/auth/token/refresh \
  -H 'Content-Type: application/json' \
  -d "{\"refreshToken\":\"$REFRESH\"}" \
  | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).data.refreshToken')
```

`expiresIn` in the token response is 900 seconds, and `POST /auth/token/refresh` rotates the pair.
A pending or rejected account gets a 403 with a `code` such as `ACCOUNT_PENDING` instead of a token:

```bash
curl -s -X POST http://localhost:3001/api/auth/token -H 'Content-Type: application/json' \
  -d '{"email":"farah.nadia@example.com","password":"Demo123!"}'
```

### Skip auth for a quick inspection

Set `AUTH_ENABLED=false` before the API starts. Every request is then signed in as a demo Admin and
CSRF checks are off. Restart the API after changing the flag; it is read at boot. A production start
refuses this setting, so the flag cannot reach a deployment.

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

- Vue 3 SPA with Pinia for order state and Vue Router for the pages.
- Order table with Order ID, Product Name, Quantity, Status and Due Date. Status is a labelled
  badge, never colour alone. Quantity and dates use tabular figures. Below 1024px each row becomes a
  labelled card.
- Create dialog with Product Name, numeric Quantity and the native `<input type="date">`. Errors
  appear per field, the first invalid field receives focus, and the submit button stays disabled
  until the payload is valid.
- Status button per row: Pending to In Progress, In Progress to Pending or Completed. Completed is
  terminal for non-admins; an Admin can correct a mistaken transition.
- Responsive layout from 320px up, keyboard operation, visible focus, skip link, ARIA labels and
  live regions. Axe reports no serious or critical WCAG A or AA violation on any page in both
  themes.
- Express API with `GET /api/orders`, `POST /api/orders` and `PATCH /api/orders/:id`. Zod validates
  every request. Errors use one envelope and the right HTTP status code, with a correlation id.
- SQLite with WAL, an idempotent seed of 14 realistic orders, and the schema exported to
  [`docs/schema.sql`](docs/schema.sql).
- 156 backend tests and 56 frontend tests. Strategy and gaps are in
  [Testing strategy](#8-testing-strategy).

### P1: accounts, security, priority and editing

- Real accounts in SQLite. Registration asks for a role (Production Manager or Shop Floor Operator,
  never Admin) and waits for an administrator. Sign-in answers a pending, rejected or suspended
  account with its own code, and the awaiting page polls `GET /auth/status` until the decision
  lands.
- Passwords hashed with Node `scrypt` at the OWASP minimum (N=2^17, r=8, p=1), a per-user salt, and
  a constant-time compare. Policy: 10 to 128 characters, NFKC-normalised, no composition rules, a
  bundled common-password list and the email local part rejected. A failed sign-in costs a
  progressive lockout, 5 per 15 minutes per account and IP, 20 per IP, with `Retry-After`.
- Google sign-in (Google Identity Services, ID token verified server-side with the nonce and
  `email_verified`) and reCAPTCHA v3, both optional and keyed from env. An unknown Google email
  picks a role and joins the approval queue.
- Access token 15 minutes in memory, refresh token 7 days in an httpOnly cookie, rotation with
  replay detection that revokes the whole session family. A session with no activity for 30 minutes
  is refused on the client and on the server, and the tab warns at 29 minutes.
- `POST /auth/token` gives an approved account the same pair in the body for curl, with no cookie
  and no CSRF surface.
- Admin Users page: create, search, filter, sort, approve, reject, suspend, reactivate, send a reset
  link, edit and delete. Bulk approve and reject, a live pending count, an audit trail per account,
  and guards for self-demotion and the last Admin.
- JWT auth with three roles and RBAC. Operators may update status only. Admin and Production
  Manager may create, clone and edit management records. Only Admin may use the dead-letter and
  users endpoints.
- Explainable priority score and tier (Critical, High, Normal) from quantity and due date in
  `Asia/Kuala_Lumpur`. This is the brief's optional mock AI feature, and the formula is in
  [Assumptions and trade-offs](#10-assumptions-and-trade-offs).
- Clone order, optimistic locking with `version` and a 409 that returns the latest record,
  `Idempotency-Key` replay for creates, and soft delete with an Undo toast.
- Rate limiting on the API and every auth route, with `Retry-After` on 429. Double-submit CSRF on
  the cookie-authenticated refresh and logout routes.
- Light and dark theme, chosen from `prefers-color-scheme` on first visit, persisted, with a
  pre-paint script so there is no flash.
- KPI bar with total, pending, in progress and critical counts. Search, status tabs, tier filter and
  pagination. Flash alerts for actions that succeed or fail.

### P2: resilience and operations

- SSE stream with a single-use, 30-second ticket (an EventSource cannot send an Authorization
  header), plus a long-poll endpoint for clients that cannot hold a stream. The header shows the
  connection state.
- Notification feed with per-user rows: mark as read, read all, soft delete and restore, a sort
  control and an unread badge on the bell. Order and account events create the rows.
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
- Server-side sort on every table through `?sort=field:dir` and a per-resource whitelist, driven by
  one `DataTable` with `aria-sort`, keyboard buttons and a phone-sized select.
- Motion: a modal that grows out of the button that opened it and leaves in 150ms, a 40ms stagger
  capped at 12 rows, an action button that morphs through a spinner and a check, rolling digits on
  counters, and `TransitionGroup` FLIP when a row is removed. All of it respects
  `prefers-reduced-motion`.
- Layout from 320px up: tables become cards, the header becomes a drawer, targets are 44px and
  inputs are 16px so iOS does not zoom.
- Retention: `npm run db:cleanup -w backend` removes expired sessions and reset tokens, stale
  idempotency keys, read notifications older than 90 days and soft-deleted rows older than 30 days.
  The job queue runs it daily.

### API reference

`/api/v1` is the canonical router and `/api` is an alias. Send JSON. A successful response is
`{ "success": true, "data": ..., "meta": ... }`; an error is
`{ "success": false, "message": "...", "errors": [], "correlationId": "..." }`.

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/health` | public | Database, queue, DLQ, heap, clock and subscriber snapshot |
| POST | `/auth/register` | public | Name, email, password and role. Always 202, so an existing email cannot be enumerated. Rate limited |
| POST | `/auth/login` | public | Email and password, optional reCAPTCHA token. Sets the refresh and CSRF cookies |
| GET | `/auth/status` | pending token | Status and role for the Awaiting Confirmation page |
| POST | `/auth/google` | public | Google ID token. A known account signs in; an unknown email gets `needsRole` and a signup ticket |
| POST | `/auth/google/complete` | signup ticket | Completes the Google sign-up with a role and queues it for approval |
| POST | `/auth/forgot` | public | Always 202. Mails a single-use reset link that expires in 30 minutes |
| POST | `/auth/reset` | public | Applies the password policy, revokes every session and mails a notice |
| POST | `/auth/refresh` | refresh cookie + CSRF | Rotates the refresh token and detects replay |
| POST | `/auth/logout` | refresh cookie + CSRF | Revokes the session |
| POST | `/auth/token` | public | The same pair in the body for curl, approved accounts only, strictly rate limited |
| POST | `/auth/token/refresh` | refresh token in body | Rotates the curl pair. A session idle for 30 minutes is refused |
| GET | `/auth/me` | access token | Current user |
| POST | `/events/ticket` | access token | Single-use ticket for the SSE stream, valid 30 seconds |
| GET | `/events/stream?ticket=...` | stream ticket | Server-sent events with a 15-second heartbeat |
| GET | `/events/poll?since=0&timeoutMs=25000` | access token | Long-poll. Returns when an event arrives or the timeout expires |
| GET | `/notifications` | access token | `unread`, `page`, `limit`, `sort`. The caller's own rows |
| PATCH | `/notifications/:id/read` | access token | Marks one row read |
| POST | `/notifications/read-all` | access token | Marks every unread row read |
| DELETE | `/notifications/:id` | access token | Soft delete. `POST /notifications/:id/restore` undoes it |
| GET | `/orders` | access token | `page`, `limit` (max 100), `status`, `tier`, `q`, `sort`. Deleted rows are excluded |
| POST | `/orders` | Admin or Production Manager | Validated create. Honours `Idempotency-Key`, returns 201 |
| POST | `/orders/:id/clone` | Admin or Production Manager | Copies product, quantity and due date. Returns 201 |
| PATCH | `/orders/:id` | access token | `status` plus optional `version`. A stale version returns 409 with the latest record |
| DELETE | `/orders/:id` | Admin or Production Manager | Soft delete with an optional `version`. A repeat is 404 |
| POST | `/orders/:id/restore` | Admin or Production Manager | Undo for the delete toast |
| GET | `/managements` | access token | `page`, `limit`, `q`, `active`, `sort` |
| GET | `/managements/:id` | access token | One production line |
| POST | `/managements` | Admin or Production Manager | Code, name, site, daily capacity, active |
| PATCH | `/managements/:id` | Admin or Production Manager | Partial update |
| DELETE | `/managements/:id` | Admin or Production Manager | Deletes the record |
| GET | `/admin/users` | Admin | `search`, `status`, `role`, `page`, `limit`, `sort` |
| POST | `/admin/users` | Admin | Creates an account and can send an invite |
| GET | `/admin/users/:id` | Admin | One account with its audit history |
| PATCH | `/admin/users/:id` | Admin | Name, role or status with a `version` check. A stale version is 409 |
| POST | `/admin/users/:id/reset-password` | Admin | Mails a reset link |
| DELETE | `/admin/users/:id` | Admin | Hard delete, with the audit row kept |
| GET | `/admin/dlq` | Admin | `page`, `limit`, `status`, `sort` |
| POST | `/admin/dlq/:id/retry` | Admin | Re-enqueues the payload |
| DELETE | `/admin/dlq/:id` | Admin | Purges the record |

Every response carries `X-Correlation-Id`, `X-Server-Time` and `X-Server-Timezone`. The client uses
`X-Server-Time` to correct clock skew when it decides whether an order is overdue or due soon.

## 4. Architecture overview

```text
Browser
  Vue 3 SPA, Pinia stores, Vue Router, axios
  in-memory access token, refresh cookie, idle timer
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
                      notification feed   circuit breaker
                                                |
                                         dead-letter queue
                                                |
                                         Admin DLQ page
  mail service -> SMTP, or .eml files in .mail-outbox/
```

### Layers

| Layer | Responsibility |
|---|---|
| `routes/` | Maps HTTP methods and paths to controllers. `/api/v1` is canonical, `/api` is an alias |
| `controllers/` | Reads `req.valid`, calls one service, sends the envelope. No SQL |
| `middleware/` | Session lookup, RBAC, CSRF, rate limits, idempotency, Zod validation, errors, correlation ids |
| `services/` | Domain rules: priority, status flow, saga hand-off, accounts and sessions, mail, notifications, users, DLQ, managements, retention |
| `repositories/` | Every SQL statement, explicit column lists, prepared statements |
| `infrastructure/` | Event bus, job queue, circuit breaker, MES stub, health monitor |
| `config/` | Validated environment, database connection and migrations, idempotent seed |

The layer rule is kept by review: no SQL in controllers or services, no `req` or `res` in
`services/`, and no URL building in components (all calls go through `frontend/src/api/client.js`).
Repositories own the domain queries; the health monitor runs one `SELECT 1` probe of its own.

### Data model

| Table | Purpose |
|---|---|
| `production_orders` | The order queue: code, product, quantity, status, due date, priority, version, `deleted_at`, timestamps |
| `users` | Accounts: email, name, password hash, Google subject, role, requested role, status and version |
| `sessions` | One row per sign-in family: hashed refresh token, `last_activity_at`, expiry and revocation |
| `password_resets` | Hashed reset tokens, single use, 30-minute expiry |
| `user_audit` | Approval, role, status, delete and reset events, with the actor |
| `notifications` | Per-user feed rows with type, severity, link, read and delete timestamps |
| `idempotency_keys` | Stored response per `Idempotency-Key` so a retry replays instead of duplicating |
| `dead_letters` | Failed jobs with payload, error, attempts, status and timestamps |
| `audit_log` | A record per order create and delete, written by a queued job |
| `managements` | Production lines: code, name, site, daily capacity, active |

Indexes: `idx_orders_live_priority_due` (a partial index over live rows), `idx_orders_status_due`,
unique `idx_orders_code`, `idx_users_status_created`, `idx_users_role`, `idx_sessions_user_revoked`,
`idx_sessions_family`, `idx_notifications_user` and `idx_dlq_status_failed_at`. The full DDL is in
[`docs/schema.sql`](docs/schema.sql).

Seed data: 14 industrial orders, 6 managements, 12 notifications and 8 accounts are inserted when the
tables are empty and `NODE_ENV` is not `test`. Due dates are offsets from today in
`Asia/Kuala_Lumpur`, so a fresh demo always looks current. The order code is `PO-` plus a zero-padded
sequence from `MAX(order_code)` inside the insert transaction.

## 5. Technical choices and library justification

Every direct dependency is listed. Versions were re-checked with `npm view <pkg> version` on
2026-12-15. Every pin is the latest release except `sweetalert2`, whose 11.26.28 patch landed after
phase 8E and is not yet in this lockfile. The lockfile is committed and `engines` pins Node 22.12 or
later.

| Concern | Choice | Why | Alternative rejected |
|---|---|---|---|
| Runtime | Node 22 LTS, ESM | Supported LTS line, and the version this repo is verified on; native ESM matches Vue and Vite tooling | Node 20 (leaves LTS sooner) |
| API | Express 5.3.0 | Stable, minimal, the brief's recommendation, familiar middleware model | Fastify (no need for the extra plugin surface here) |
| Database | better-sqlite3 13.2.0 | Synchronous SQLite is fast on one node and keeps SQL visible for review; WAL handles concurrent reads | PostgreSQL (operationally heavy for a prototype), an ORM (hides the SQL the task asks to judge) |
| Validation | zod 4.6.7 | One schema parses input and produces the error messages | Joi (larger), hand-written checks (duplicated and easy to drift) |
| Auth | jsonwebtoken 9.0.3 + Node `crypto` | Access and pending tokens are HS256 with a `kid` header; passwords use `crypto.scrypt`, so no native build or extra dependency | argon2 (a native build for no gain over scrypt on Node) |
| Sessions | SQLite `sessions` table | Refresh rotation, replay detection, the 30-minute idle limit and instant revocation each need a row | A separate session store (another service to run on one node) |
| Google sign-in | google-auth-library 11.4.1 | The official verifier for ID tokens (audience, issuer, expiry); the service checks the nonce separately | Hand-rolled JWKS verification (easy to get wrong) |
| Mail | nodemailer 10.6.7 | SMTP from env, with a file outbox when no host is set, so no secret is needed to run | Hand-written SMTP (a protocol nobody should reimplement) |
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
| Table and sort | In-house `DataTable.vue` + `useTableSort` | Vue-native, keyboard and `aria-sort` built in, one table for the orders, managements, users and DLQ views | jQuery DataTables (a jQuery dependency and its own DOM) |
| SFC compile | @vitejs/plugin-vue 6.1.1 | Compiles `.vue` files for Vite | Hand-written render functions (no reason) |
| Backend tests | Jest 30.5.2 + Supertest 7.3.2 | The brief names Jest, and Supertest drives the real Express app | Vitest for the API (works, but Jest is already specified and configured) |
| Frontend tests | Vitest 5.1.2 + @vue/test-utils 2.6.0 + jsdom 31.3.0 | Vite-native test runner with a DOM and component mounting | Jest with Babel (a second transform pipeline) |
| Env on Windows | cross-env 10.1.0 | Sets `NODE_ENV=test` and the ESM flag on every platform | Shell-specific syntax (breaks on Windows) |
| Dev command | concurrently 10.1.0 | One command starts the API and the SPA with labelled output | Two terminals (easy to forget one) |
| Lint and format | eslint 10.17.0, eslint-plugin-vue 10.13.0, @eslint/js 10.0.1, eslint-config-prettier 10.2.0, globals 17.15.0, prettier 3.10.3 | Flat config, Vue rules, no formatting fights | No lint (the layer rules would drift) |
| Browser verification | playwright-core 1.66.0 + axe-core 4.14.1 | Dev-only. Drives the Brave or Edge already installed and runs axe scans, no browser download | Full Playwright install (downloads Chromium, which CI does not need) |
| Fonts | IBM Plex Sans and Mono woff2 copied from @fontsource 5.2.6, OFL, into `frontend/public/fonts/` | Self-hosted, tabular figures, industrial heritage, no third-party request. The files are vendored, so the package is not a dependency | Google Fonts CDN (render-blocking third-party CSS and a privacy dependency) |

Dev-only tools (`playwright-core`, `axe-core`) are used by the verification scripts and are not part
of the production bundle. Lighthouse 13.8.0 was run once through `npx` as a measurement and is not a
dependency.

## 6. Scalability

The current design targets one node and the demo volume. The indexes and pagination are what carry
it toward thousands of orders, and every choice below has a next step that does not require
rewriting the services.

| Area | Now | Next step at larger scale |
|---|---|---|
| List queries | `LIMIT`/`OFFSET` with `page` and `limit` (max 100), served by the priority and status indexes. The sort already breaks ties on `id` | Keyset pagination on `(priority_score, due_date, id)` once deep offsets get slow. Add `id` to the priority index for the keyset predicate |
| API state | The access token is held in memory, but refresh rotation, idle tracking and instant revocation live in the `sessions` table, so a request costs one indexed lookup. No shared cache | Add more instances behind a load balancer. Move the session and idempotency rows to a shared store first |
| Auth writes | `last_activity_at` is written at most once a minute, and every refresh adds one row | Batch the activity writes into Redis with the limiter, or write one row per sign-in family with rotation inside it |
| Rate limits | `express-rate-limit` with its in-memory store, inside a limiter factory | A Redis store behind the same factory. Needed before a second instance doubles every allowance |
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

Notification stays a separate consumer of order events. Identity is the second context to extract: the
`users`, `sessions`, `password_resets` and `user_audit` tables move with the login, approval and mail
code, and the gateway validates the token it issues. The MES hand-off becomes its own service with
the circuit breaker and retry policy it already has. The dead-letter queue stays an operational tool
for every consumer, not a hidden side effect of one.

## 8. Testing strategy

The pyramid is small and deliberate: pure rules first, the HTTP contract second, the UI third, and a
browser pass for what only a browser can prove.

| Suite | What it proves | Command |
|---|---|---|
| `backend/tests/priority.test.js` | Every boundary in the priority formula: overdue, 0, 2, 3, 17 and 30 days; quantities 1, 12, 13, 1000 and 5000; Kuala Lumpur day maths | `npm test -w backend` |
| `backend/tests/orders.test.js` | Create, validation, list filters, sort, pagination, clone, `Idempotency-Key` replay, stale `version` 409, 404, seed and the test guard | `npm test -w backend` |
| `backend/tests/securityAndResilience.test.js` | 401 and 403 paths, login, refresh rotation, replay revocation, CSRF, logout, RBAC, managements CRUD, DLQ CRUD, health shape, SSE ticket, 429 | `npm test -w backend` |
| `backend/tests/chaos.test.js` | Retry backoff, DLQ landing, breaker open and recovery, queue overflow on DLQ retry with 429 | `npm test -w backend` |
| `backend/tests/auth.test.js` | Registration uniformity and honeypot, password policy and common list, pending, rejected and suspended codes, lockout windows, forgot and reset single use, session revocation | `npm test -w backend` |
| `backend/tests/googleAndRecaptcha.test.js` | Google ID token and reCAPTCHA outcomes through mocked providers: wrong audience, unverified email, nonce mismatch, low score, wrong action, timeout, disabled | `npm test -w backend` |
| `backend/tests/notifications.test.js` | Feed paging and sort, read, read-all, delete, restore and per-user isolation | `npm test -w backend` |
| `backend/tests/sessions.test.js` | The curl pair with no cookie, rotation and replay, refusal after 30 idle minutes, background routes that do not touch the session | `npm test -w backend` |
| `backend/tests/orderDeleteAndSort.test.js` | Soft delete and restore, audit row, 404 on repeat, 409 on a stale version, sort order and rejected sort input | `npm test -w backend` |
| `backend/tests/seedAndCleanup.test.js` | Seed counts and coverage, idempotency, `db:reset` leaving no duplicates, retention boundaries | `npm test -w backend` |
| `backend/tests/adminUsers.test.js` | Admin-only CRUD, search, filter, sort, invite mail, duplicate email, approve, reject, suspend, stale version, self and last-Admin guards, delete audit | `npm test -w backend` |
| `frontend/tests/*.spec.js` (11 files, 56 tests) | Order table and form, `DataTable` sort and URL state, `BaseDialog` reopen, `PasswordField`, validation timing, `MorphButton`, `RollingNumber`, the stagger, the idle timer and the router guard | `npm test -w frontend` |
| `frontend/scripts/e2e.mjs` | Register, pending, admin approval, sign in, the curl pair, delete with Undo from the visible button, the idle timeout on a fake clock, 44px targets, axe on six pages in both themes, clean console | `npm run test:e2e` |
| `frontend/scripts/check-reflow.mjs` | The 320px sweep across every route and overlay in both themes | part of `npm run test:e2e` |
| `frontend/scripts/verify-ui.mjs` | Real browser: console errors, create and status flows, theme, keyboard, axe, 375px and 1280px widths, CLS | `npm run verify:ui -w frontend` |
| `frontend/scripts/verify-motion.mjs` | The morph, stagger delays, rolling digits, reduced motion, 19 checks | `npm run verify:motion -w frontend` |
| `frontend/scripts/verify-firefox.mjs` | The same row-removal FLIP in Firefox, where a transform on a `<tr>` is the risky part | `npm run verify:firefox -w frontend` |

The browser passes need the API on port 3001, `npm run preview -w frontend` on port 4173, and a
Chromium-family browser. Set `BROWSER_PATH` if discovery fails. They are outside `npm test` because a
unit runner should not need a display; CI runs the e2e in its own job with the Playwright Chromium.
`verify:firefox` needs `npx playwright install firefox` once.

Coverage is not enforced and no percentage is claimed. The suites target the contract and the failure
paths: invalid input, illegal transitions, stale writes, replay, retry exhaustion and partial
infrastructure failure. Axe is a floor, not a substitute for a manual keyboard pass.

What is not covered:

- cross-process behaviour: the event history and the rate limiter are per process, while the session
  rows are shared only because there is one database file;
- Google and reCAPTCHA against real keys, because no owner credentials exist on this machine;
- SMTP delivery. Mail is verified through the file outbox;
- a real 30-minute wait. The idle timeout is tested with fake timers and a faked browser clock;
- a real MES, real hardware and a real phone;
- load, soak and multi-writer contention tests;
- PostgreSQL behaviour, because the tests run on SQLite `:memory:`;
- field Web Vitals. The Lighthouse and CLS numbers in the phase logs are lab measurements from one
  machine, not field data.

CI (`.github/workflows/ci.yml`) has two jobs on Node 22 for every push to `main` and every pull
request. `verify` runs `npm ci`, `npm audit --audit-level=high`, `npm run lint`, `npm test` and
`npm run build`. `e2e` installs the Playwright Chromium, builds, starts the API and the preview
behind a retry loop, then runs `npm run test:e2e`. The split means a browser flake cannot hide a unit
test failure.

## 9. Security

| Control | Implementation |
|---|---|
| Access token | HS256, 15 minutes, `kid` header, held in memory by the SPA, sent as `Bearer` |
| Refresh token | HS256, 7 days, httpOnly, SameSite=Lax, `secure` in production, rotated on every refresh; only its hash is stored |
| Sessions | One row per sign-in family. `last_activity_at` is written at most once a minute, and background traffic does not count |
| Idle timeout | 30 minutes without activity ends the session on both sides. A refresh after that returns `401 SESSION_IDLE_TIMEOUT` |
| Replay detection | A replayed refresh token revokes the whole session family and returns 401 |
| Passwords | `crypto.scrypt` (N=2^17, r=8, p=1, per-user salt), constant-time compare, a dummy hash for unknown emails. Policy is 10 to 128 NFKC characters, with the common-password list and the email local part rejected |
| Lockout | 5 failures per 15 minutes per account and IP, and 20 per IP, progressive, with `Retry-After` |
| Revocation | A role change, suspend, reject or delete revokes that account's sessions at once, and `authMiddleware` reads the account on every request |
| Google | ID token verified by `google-auth-library` (audience, issuer, expiry) plus a nonce check and `email_verified`. Linking a local account whose email was never verified clears its password |
| reCAPTCHA | v3 `siteverify` with score and action checks, and a hostname check when `RECAPTCHA_HOSTNAMES` is set, through a 3-second circuit breaker. Fail closed in production, off by default |
| Approval | Registration always returns the same 202, a pending account cannot sign in, and an Admin approves or rejects with a reason |
| CSRF | Double-submit cookie and `X-CSRF-Token` on `POST /auth/refresh` and `/auth/logout`. Bearer requests carry no ambient credential and are not CSRF-exposed |
| Rate limits | 300 requests per minute per IP on `/api`. Login 5 per account and 20 per IP per 15 minutes; register 5 per hour; forgot 3 per email and 10 per IP; reset 10 per hour. 429 carries `Retry-After` |
| Validation | Zod at the boundary: quantity is a positive whole number up to 1,000,000, due date is a real `YYYY-MM-DD` calendar date, status is one of three values, names are trimmed and bounded |
| Headers | helmet defaults, `x-powered-by` disabled, CORS allow-list from `CORS_ORIGINS` |
| SQL | Prepared statements and explicit column lists for domain queries. No string-built SQL. The health probe is a single `SELECT 1` |
| RBAC | Operators update status only. Admin and Production Manager write orders, managements and soft deletes. Admin owns the Users page and the DLQ |
| Integrity | `version` check on status updates, `Idempotency-Key` on creates, unique order codes and management codes |
| Secrets | Development fallbacks only outside production; `NODE_ENV=production` refuses a secret shorter than 32 characters or missing |
| Errors | One envelope, a correlation id on every response, no stack trace or SQL in the body |

One deliberate evaluation switch is not production security: `AUTH_ENABLED=false`. A production start
refuses it, so it cannot reach a deployment. The demo accounts are a development seed, and production
never creates them. The project makes no compliance claim (no SOC 2, ISO 27001 or similar).

## 10. Assumptions and trade-offs

| Assumption | Choice and reason |
|---|---|
| Deployment | One node with a local SQLite file. The brief recommends SQLite for simplicity, and the task is a prototype |
| Identity | Accounts live in SQLite. Anyone can register for the two non-Admin roles and waits for an administrator; Google sign-in is optional. Only an Admin can grant Admin |
| Passwords | 10 to 128 characters with no composition rules, checked against a bundled common-password list and the email local part, hashed with scrypt. A password reset revokes every session |
| Time | Business dates and audit times use `Asia/Kuala_Lumpur` (`en-MY`). Timestamps are stored as UTC ISO-8601. Responses carry `X-Server-Time` so the client can correct skew |
| Due date | A calendar date, not a time. The priority engine compares whole days in Kuala Lumpur, so a due date never depends on the server's local timezone |
| Status flow | Pending to In Progress; In Progress to Pending or Completed; Completed is terminal. The Admin override exists to correct mistakes, and every change increments `version` |
| Priority | `urgency = clamp(60 - 4 * (days - 2), 0, 60)`, `volume = min(40, round(quantity / 25))`, `score = clamp(urgency + volume, 1, 100)`. Tier is Critical at 75 or more, High at 45 to 74, Normal below 45. It is deterministic and explainable, not a trained model |
| Editing | `PATCH /orders/:id` changes status (and checks `version`), as the brief asks. Other fields are immutable after create; clone copies them into a new order. Delete is a soft delete with an Undo toast, and a restore bumps the version |
| Session length | 30 minutes without activity, not 30 minutes from sign-in, because an active planner should not be thrown out. A slept or throttled tab still times out because the check compares timestamps |
| Order codes | `PO-` plus a sequence from `MAX(order_code)` inside a synchronous transaction, protected by a unique index. Correct for one writer; a second writer would need a retry on the index |
| Seed data | 14 orders, 6 managements, 12 notifications and 8 accounts load only when the tables are empty and `NODE_ENV` is not `test`, so a seed can never make a test pass. The demo accounts never load in production |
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
| Redis-backed rate limiter | The limiter factory takes a store interface and the in-memory store is correct on one node. A Redis store is the first move before a second instance, or every allowance doubles |
| Breached-password check | A Have I Been Pwned k-anonymity lookup needs one outbound request per sign-up and a privacy note. The bundled common-password list covers the offline case; the API check belongs with a deployment that has an egress policy |
| Mail delivery | No SMTP credentials were supplied, so messages are written to `backend/.mail-outbox/` as `.eml` files. The owner sets `SMTP_HOST`, `SMTP_USER` and `SMTP_PASS` |
| Real MES integration and real AI model | The MES hand-off is a stub behind the breaker so retries and DLQ can be exercised honestly. A trained model would make the priority score unexplainable and untestable at the boundaries |
| SSO beyond Google | Google sign-in is built. Another identity provider is a product decision and a separate security review |
| Coverage gate | The suites target contract and failure paths. A percentage gate before the test set stabilizes would reward shallow tests |

## 12. Stakeholder paragraph

SuDu AI's goal is to automate 80% of routine operations, and this dashboard takes the routine part
of production order handling off a planner's desk. It ranks every open order by how soon it is due
and how much work it carries, so the floor can see what to run next without rebuilding a schedule by
hand. Moving an order to In Progress or Completed is one action, and the status is visible to every
signed-in manager at the same time instead of living in a spreadsheet or a radio call. The ranking
uses a published formula rather than a black box, so a planner can explain why an order is at the
top. New accounts wait for an administrator's approval before they can see the queue, so access is
granted by a person rather than by signing up. When the hand-off to the MES stutters, the system
retries it, and if it still fails it files the job in a dead-letter list an administrator can retry
or clear, so nothing disappears silently. The time saved is the repetitive sorting, status chasing
and failure cleanup: exactly the work the 80% goal is aimed at, while people keep the judgement
calls.

## 13. AI Usage Log

Tool: OpenCode Desktop. Model: DeepSeek V4.1 Flash through TokenRouter. Each phase ran in its own
session with `AGENTS.md`, the overview and one phase spec loaded, and ended with lint, tests, a build
and a commit. Phase 8 ran as eight sub-sessions, each with its own commit. Phase 9 was two sessions:
a cleanup that removed the row swipe gesture on the user's instruction, then a dialog bug fix. The
phase log for each
session (prompt, relevant output, evidence and the human confirmation) is in
[`docs/ai-log/`](docs/ai-log/). The prompts below are verbatim. Where a phase name was left as a
placeholder, `docs/PROGRESS.md` named the next phase and that phase spec was used.

What was hand-edited: the phase logs record one manual source edit, the user's copy change in
`ManagementsView.vue`, which was already in the working tree when phase 8A ran Prettier. The human
supplied the prompt skeleton, chose the antislop mode in phase 5 (`after`), and confirmed each phase
export. The user supplies the final output export.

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
log also lists the risks that remained at the time, including the `.agents/skills/` folder, which
phase 8B removed from the index and `.gitignore` still ignores, and the absent live URL. Transcript:
[`docs/ai-log/phase-7.md`](docs/ai-log/phase-7.md).

### Phase 8: accounts, admin, tables, motion and tests

Phase 8 ran as sub-sessions 8A to 8H, each committed on its own. Every one used this prompt, with
"Continue work on this phase only" in 8A and "Work on this phase only" afterwards:

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

The phase added two dependencies, both in 8A: `nodemailer` 10.6.7 and `google-auth-library` 11.4.1.
Every later sub-session added none, and `DataTable`, `MorphButton` and the rolling digits were
written in the repository instead of pulled in.

| Sub-session | Relevant output | Transcript |
|---|---|---|
| 8A | Migration 004 (`users`, `sessions`, `password_resets`, `user_audit`, `notifications`, order `deleted_at`), database auth with registration and approval, scrypt, lockout, reCAPTCHA, Google, forgot and reset, mail with a file outbox, the notification feed and the bootstrap admin. 112 backend tests | [`phase-8A.md`](docs/ai-log/phase-8A.md) |
| 8B | `POST /auth/token` and its refresh, the 30-minute idle timeout, order soft delete and restore, the server sort whitelist, the 14-order seed with 8 accounts, `db:reset` and `db:cleanup`. 141 backend tests and a live curl flow | [`phase-8B.md`](docs/ai-log/phase-8B.md) |
| 8C | The five auth pages, the animated gradient, reward-early validation, the password dot-to-letter field, Google and reCAPTCHA buttons behind env keys, the awaiting page, client idle warning and route guards. 36 frontend tests | [`phase-8C.md`](docs/ai-log/phase-8C.md) |
| 8D | `/api/admin/users` and the Users page, the role-aware header and its drawer, one `DataTable` for four views, and the 320px overflow fixes. 156 backend and 42 frontend tests | [`phase-8d.md`](docs/ai-log/phase-8d.md) |
| 8E | Morphing dialogs out of the tapped button with a 150ms exit, `useSpring` swipe-to-reveal and its row actions, `MorphButton`, the 40ms stagger, `TransitionGroup` removal and rolling numbers. 55 frontend tests and 147 modules | [`phase-8e.md`](docs/ai-log/phase-8e.md) |
| 8F | The Playwright journey (register to approval to sign-in, curl pair, swipe delete with Undo, faked idle timeout), the Firefox FLIP pass, the 320px sweep, axe on six pages, Lighthouse 99/100/100 and the review fixes. 58 frontend tests, 28 e2e checks | [`phase-8F.md`](docs/ai-log/phase-8F.md) |
| 8G | This README, its owner setup and curl flow, the dependency justifications and the deferred list, plus the phase log and the traceability update | [`phase-8G.md`](docs/ai-log/phase-8G.md) |
| 8H | The final audit: every R1 to R25 row walked against the source, the suites, lint, build and format re-run, a live login to create, patch, delete and restore, and four stale claims fixed (the `.agents` folder, a dead `.switch` rule, an em dash in the mail signature and duplicated known issues) | [`phase-8H.md`](docs/ai-log/phase-8H.md) |

At the end of phase 8 the repository ran 156 backend tests and 58 frontend tests, the 28-check
e2e sweep and the 68-case 320px sweep, and built 147 modules. Phase 9 leaves 156 backend and 56
frontend tests and a 145-module build. Where the phase spec named an owner
step (Google, reCAPTCHA keys, SMTP), the code reads it from env and this README documents it instead
of claiming it works.

### Phase 9: row action cleanup

Exact prompt:

```text
Switch to ponytail Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Please do code cleanup carefully regarding removing the spring gesture keep Delete buttons.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding. mode. With no level, keep the current level, or switch on at the default level if ponytail was off. Lazy senior dev mode, before any code: does it need to exist at all (YAGNI)? Does the standard library do it? A native platform feature? Can it be one line? Build the minimum that works. No unrequested abstractions, no avoidable dependencies, no boilerplate. Mark deliberate simplifications that cut a real corner with a known ceiling using a shortcut: comment that names the ceiling and upgrade path.
```

Relevant output: the spring (`useSpring.js`), the swipe gesture (`useSwipeReveal.js`) and the hidden
swipe panels are gone from the order table and the notification drawer. Delete, Mark read, Mark all
read and the Undo toast stay on visible, labelled buttons, and the e2e now deletes from that button.
The unused `.switch`, `.swipe-panel` and `data-swipe-body` CSS went with them, `useMorphModal` kept
the reduced-motion check as a local helper, and the four spring tests went with the spring: 10 files,
54 tests, 145 modules. The trade-off against R19 is recorded in `docs/PROGRESS.md` and the
traceability table. Transcript: [`docs/ai-log/phase-9.md`](docs/ai-log/phase-9.md).

### Phase 9b: the dialog that would not reopen

Exact prompt:

```text
Switch to ponytail Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. In current Phase 9, there is a bug which the edit modal inside the item management page disappear after the second time clicking the edit button. You are acting as a Principal Full-Stack Architect, Senior Full Stack Developer at SuDu AI, and Staff UI/UX Engineer with 40 years of enterprise software engineering experience building mission-critical manufacturing, ERP, MES, and financial platforms at Fortune 500 technology leaders. With 10-year longevity standard, please apply the best fixed for this bug. You may use the Brave browser.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding. mode. With no level, keep the current level, or switch on at the default level if ponytail was off. Lazy senior dev mode, before any code: does it need to exist at all (YAGNI)? Does the standard library do it? A native platform feature? Can it be one line? Build the minimum that works. No unrequested abstractions, no avoidable dependencies, no boilerplate. Mark deliberate simplifications that cut a real corner with a known ceiling using a shortcut: comment that names the ceiling and upgrade path.
```

Relevant output: a root cause and a fix in the shared dialog rather than in the item page. `morphOut`
built the 150 ms exit with `fill: 'forwards'` and never cancelled it, so the closed `<dialog>` kept
opacity 0 and scale 0.96 and the next `showModal()` inherited it: the second Edit click opened an
invisible modal that still trapped focus. `morphOut` now returns the Animation and `BaseDialog`
cancels it after closing and before a reopen, which also covers a reopen mid-exit. Reproduced and
re-verified in Brave; `frontend/tests/baseDialog.spec.js` pins it with two tests that fail against
the old component. Backend 156 and frontend 11 files / 56 tests, 145 modules. Transcript:
[`docs/ai-log/phase-9.md`](docs/ai-log/phase-9.md).
