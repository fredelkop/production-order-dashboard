# Progress

| Phase | Status | Commit | Notes |
|---|---|---|---|
| 1 Scaffold | done (2026-12-14) | c61eb41 | Plan, traceability, workspaces, lint, CI. Versions verified current. |
| 2 Backend core (A P0, B P1, C P2) | done (2026-12-14) | 3474a9f | Steps A, B and C all built. 41 backend tests pass; every contract endpoint smoke-tested against a file database. |
| 3 Backend tests | done (2026-12-15) | 0528b26 | 78 tests, 4 suites: orders (clone, idempotency, sort, paging, 409), security/resilience (auth, refresh replay, CSRF, RBAC, managements, DLQ, health, SSE ticket, 429), chaos (retry, DLQ landing, breaker, queue overflow). |
| 4a Frontend build | done (2026-12-15) | b55ffaf | Vue 3 SPA against the live API: tokens + styles, stores, api client, order table/form, KPI bar, search and filters, clone, theme, notification drawer, Managements CRUD, DLQ, SSE + long-poll. 10 frontend tests, build 113 modules in 179 ms. |
| 4b Motion pass | done (2026-12-15) | c9a4cc4 | Tokens + press, KPI/row entrances, badge arc and check, dialog/drawer via `@starting-style`, toast `<TransitionGroup>`, icon swap, route view transitions, 550ms card long press. 11 frontend tests; browser checks for both reduced-motion states. |
| 5 Verify and review | done (2026-12-15) | a4f129d | 16 frontend tests; lint, build; browser pass on the production build: 0 console errors, create/status/theme/keyboard flows, axe 0 serious or critical on 7 scans, no horizontal scroll at 375/1280, CLS 0.000 throttled; Lighthouse 100/100/100. Warning badge AA, CLS, favicon 404 and 7 antislop findings fixed. |
| 6 README and AI log | done (2026-12-15) | c51de33 | README with the 13 required sections in order: no live URL (SQLite needs a persistent volume), quick start, tier features, API table, architecture, dependency table, scalability, microservices plan, testing, security, assumptions, deferred items, stakeholder paragraph and the AI Usage Log. Every README command rerun: 79 backend and 16 frontend tests, lint, build (113 modules), curl login → create → PATCH, and the `AUTH_ENABLED=false` path. |
| 7 Final audit | done (2026-12-15) | f114e73 | Task.txt audited line by line against source and command output. Clean clone into an empty folder: `npm run setup`, 79 backend + 16 frontend tests, build (113 modules, 363 ms), `npm run dev`, then login → create → PATCH → list. Repo hygiene: no tracked `node_modules`, `.env` or `*.sqlite*`; one root lockfile; `.env.example` covers every key; `docs/schema.sql` matches the three migrations; no TODO or stub in source. Fixed: a README "sign-in screen" claim that the code does not support, and Pinia marked built instead of verified. |
| 8A Auth backend, mail, notifications | done (2026-12-15) | COMMIT_HASH | Migration 004: `users`, `sessions`, `password_resets`, `user_audit`, `notifications`, `production_orders.deleted_at` + partial live index; `refresh_tokens` dropped. DB-backed auth (register/approve status codes, scrypt, progressive lockout, reCAPTCHA v3, Google ID tokens, forgot/reset), Nodemailer with file outbox, notification feed plus `notification.created` events, bootstrap admin. 112 backend tests pass (33 new). |
| 8B Curl token, idle timeout, order delete, seed and cleanup | not started | | |
| 8C Auth UI | not started | | |
| 8D Users page, admin header, DataTable, 320px | not started | | |
| 8E Motion | not started | | |
| 8F Tests, e2e, review | not started | | |
| 8G README and AI log | not started | | |
| 8H Final audit | not started | | |

## Decisions

- 2026-12-15 — Phase 8A kept to the session table: backend sections 3.1–3.5 and 3.8 (mail, notifications), migrations and the bootstrap admin. Order delete/restore, `/auth/token`, the 30-minute idle timeout and the sort whitelist are 8B, even though 3.8 names the first three, because the 8B row lists them explicitly.
- 2026-12-15 — Passwords use Node `crypto.scrypt` at the OWASP minimum (N=2^17, r=8, p=1) with a per-user salt and the parameters stored in the hash string. It needs no native build on Windows and no new dependency. `maxmem` is raised because Node defaults to 32 MiB and these parameters need more; unknown emails run a dummy hash so response time does not reveal whether an account exists.
- 2026-12-15 — The old `refresh_tokens` table is replaced by `sessions` (hashed refresh token, `family_id`, `last_activity_at`). A replayed refresh token revokes the whole family, so a stolen token cannot be rotated alongside the real user. Existing dev databases lose their sessions on migrate and users sign in again.
- 2026-12-15 — reCAPTCHA v3 `siteverify` is verified from the server, behind one provider function and the existing circuit breaker (3-second timeout, fail closed). v3 is what the spec points at; Enterprise needs a Google Cloud billing setup the owner has not created. The action and hostname are both checked, not just the score.
- 2026-12-15 — Google ID tokens are verified with `google-auth-library` 11 and the nonce is compared separately in `authService`, because the library checks audience, issuer and expiry but not the nonce. Tests replace the verifier through `setVerifier`, so no test signs a real Google token.
- 2026-12-15 — Mail goes through `nodemailer`; without `SMTP_HOST` it writes `.eml` files to `backend/.mail-outbox/` (git-ignored). That keeps registration, approval and reset flows verifiable locally with no SMTP secret, and the owner only supplies a password later.
- 2026-12-15 — The bootstrap admin is created approved with no password unless `ADMIN_BOOTSTRAP_PASSWORD` is set, because the owner signs in with Google. A generated password would have had to be printed to a log, and the phase forbids secrets in logs.
- 2026-12-15 — The top-999 common-password list lives in `shared/commonPasswords.js` so 8C can import the same list into the client without a second copy drifting. The server enforces it now; the client is a later session.
- 2026-12-15 — `AppError` gained optional `code` and `retryAfter`. The code is what the client switches on (`ACCOUNT_PENDING`, `ACCOUNT_REJECTED`, `ACCOUNT_SUSPENDED`, `RECAPTCHA_FAILED`, `RESET_INVALID`), so the Awaiting Confirmation page never has to match message text.
- 2026-12-15 — Login lockout is progressive per account+IP (5 failures in 15 minutes) and per IP (20), both env-tunable, with `Retry-After`. The store is an in-memory module behind a small interface; Redis stays a roadmap item.
- 2026-12-15 — Backend tests now seed their own users instead of relying on hard-coded demo accounts. The `AUTH_ENABLED=false` bypass still signs in as a demo Admin, so the P0 suite is unchanged.
- 2026-12-15 — The frontend was not touched in 8A: it still auto-signs in as the demo Admin and will not work against real auth until 8B seeds demo accounts and 8C ships the auth screens.
- 2026-12-15 — Prettier was run on the files this phase touched. It also reformatted `frontend/src/views/ManagementsView.vue`, whose working tree already carried the user's copy edit; the change is whitespace only.

- 2026-12-15 — Phase 7 audited every Task.txt line against the source rather than the traceability table. Two claims did not survive: the README described a sign-in screen with a role switcher, but the app signs in as Admin on load and the switcher lives in the header, and Pinia was marked `built` where the code and the clean-clone flow verify it. Both were corrected.
- 2026-12-15 — The clean-clone test ran from an empty folder with no `.env`, no `node_modules` and no database, because a checkout that only works on the author's machine is not a deliverable. Install, tests, build, dev server and the demo flow all passed there.
- 2026-12-15 — `.agents/skills/` stays tracked. It is 304 of 437 files and about 11 MB of vendored authoring-tool documentation, not product code. Removing it is a one-line `.gitignore` change the user can make before the public push; deleting it unasked would break the documented phase workflow this repo was built with. The trade-off is in `docs/ai-log/phase-7.md` and the README's Deferred section is unchanged.
- 2026-12-15 — The audit did not re-run the browser verification, axe or Lighthouse, because those need a display and a browser and were measured in phase 5. The phase log says which numbers come from that run instead of implying they were measured again.

- 2026-12-15 — Phase 6 wrote `README.md` in the order the spec lists, with evaluator-first wording. The AI Usage Log quotes each phase prompt verbatim and links the phase log in `docs/ai-log/`. No product code changed.
- 2026-12-15 — The README puts `.env` at `backend/.env`, not the repo root, because npm runs each workspace in its own directory and the API loads `.env` from its cwd. The development defaults work with no file; both paths were run.
- 2026-12-15 — The curl demo reads JSON with a Node one-liner instead of `jq`, because `jq` is not installed here and Node is already a prerequisite. It uses POSIX command substitution, so the README says Git Bash, WSL, macOS or Linux. The full login → create → PATCH flow and the `AUTH_ENABLED=false` shortcut were run against the live API.
- 2026-12-15 — No live URL is claimed. SQLite needs a persistent volume and no deployment target or credentials were supplied. The reason and the smallest next step (a Render or Fly.io volume) are in the README Deferred section.
- 2026-12-15 — All 30 direct dependencies were re-checked with `npm view` on 2026-12-15 and none had moved. Test counts are 79 backend and 16 frontend; the build still produces 113 modules. Lint and `format:check` are green.
- 2026-12-15 — The stakeholder paragraph quotes 80% as SuDu AI's stated goal, not as a measured result of this build. No adoption, time-saving or uptime figure is claimed anywhere in the README.
- 2026-12-15 — No antislop mode was saved on this machine. The copy rules were applied while writing the README and the text was self-audited for em dashes, invented claims and filler. This is a documentation phase; the README is the only copy surface it ships.
- 2026-12-15 — The dependency table names `playwright-core` and `axe-core` as dev-only verification tools and `@fontsource` as the source of the self-hosted woff2 files. Lighthouse is described as a one-off measurement, not a dependency.
- 2026-12-15 — The README says the browser verification is outside `npm test` because CI has no browser. That matches the phase 5 setup and keeps the CI job honest.

- 2026-12-15 — Phase 5 added dev-only tooling: `playwright-core@1.66.0` and `axe-core@4.14.1` (versions checked with `npm view`), driven by `frontend/scripts/verify-ui.mjs` and `npm run verify:ui -w frontend`. It launches the Brave/Edge already on the machine instead of downloading Chromium. Lighthouse ran once through `npx lighthouse@13.8.0` and was not added to `package.json`: it is a measurement, not a dependency of the product.
- 2026-12-15 — The browser pass waits for `document.getAnimations()` to settle before every axe scan. A scan taken 0–260 ms after an action reported 30 false contrast failures, because axe composites a mid-transition element's opacity into the ratio.
- 2026-12-15 — Throttled CLS fell from 0.400 to 0.000 with two changes: the KPI value and its skeleton share one fixed-height slot, and the pagination only renders when there are rows. A skeleton cannot match content-driven card heights, so the page stops moving existing content instead.
- 2026-12-15 — `--badge-warning-text` moved `#B45309` → `#92400E`. The 4a audit measured it against white, but the badge background is `rgb(217 119 6 / .14)` over white (`#FAECDC`), where it is 4.33:1; the new value is 6.11:1. `DESIGN-RULES.md` now names the composited colours.
- 2026-12-15 — `OrderForm` validates a field on blur once the user has typed in it, and shows "Ready to create" when every field is valid. A field the user never touched waits for submit (reward early, punish late).
- 2026-12-15 — The status badge arc and check are gated on an actual status change. On first paint the row entrance already carries the eye, so a badge sweeping then is motion for a change that did not happen.
- 2026-12-15 — No favicon asset was invented. `<link rel="icon" href="data:," />` stops the automatic `/favicon.ico` 404; a real mark is a branding decision the user has not made (antislop R-23).
- 2026-12-15 — antislop ran in **after** mode (asked; the user chose it). The numbered audit is `anti-slop/audit-001-2026-12-15.md`; all 7 findings were fixed and re-verified.
- 2026-12-15 — `npm run format` was run repo-wide (12 files) so `format:check` is green; the changes are Prettier's own wrapping of lines over 100 characters, no logic. It had been failing since phase 2 and is a whitespace-only diff, so it rides with this commit rather than a separate one.

- 2026-12-15 — Phase 4b animates only `transform`, `opacity` and `filter`, so hover colour changes still land instantly; the phase spec's "never `linear`" and "no colour" rules beat the nicer-looking crossfade a colour transition would give.
- 2026-12-15 — Motion tokens live in `tokens.css` (`--motion-press` 140 ms, `--motion-ui` 180 ms, `--motion-overlay` 260 ms, `--ease-out`, `--ease-overshoot`). The old `--ease-press` token was unused and was replaced, not kept alongside.
- 2026-12-15 — The modal scales from centre and the drawer slides from the right edge. The phase rule says dialogs grow from their trigger, but a `<dialog>` in the top layer is not anchored to one; the skill's exemption for modals applies, and the drawer is the case the rule actually describes.
- 2026-12-15 — Table rows animate `opacity` only. A `translateY` on a `<tr>` distorts the collapsed borders mid-animation, and the rows already arrive as a group behind the KPI stagger.
- 2026-12-15 — Dialog entrance and exit need no JS: `@starting-style` plus `display`/`overlay` `allow-discrete` transitions handle the native `<dialog>`, and `BaseDialog` still closes the way it did. Verified open and close in the browser.
- 2026-12-15 — View transitions are wired by wrapping `router.push` in `main.js`, because `RouterLink` navigates through `router.push` and Vue Router has no first-class hook. The wrapper keeps the promise contract, catches a skipped transition, and is bypassed under reduced motion.
- 2026-12-15 — Reduced motion still uses the 0.01 ms global override, but dialogs additionally get `transition: none`: at 0.01 ms the dialog was invisible for two frames after `showModal()`.
- 2026-12-15 — The phone gesture is a 550 ms long press on an order card, not a swipe: a swipe would need a drag surface, rubber-banding and a dismissal direction the card does not have, while the primary action is a single tap-equivalent. Cancelled by an 8 px move or a press that starts on a button.
- 2026-12-15 — No haptics on the long press. `navigator.vibrate` logs a console intervention until the frame has been tapped, which breaks the zero-console-error rule for a 10 ms effect.
- 2026-12-15 — Rejected motion, from the `find-animation-opportunities` sweep: skeleton shimmer, row hover lift, KPI count-up, toast badge bounce, hover colour transitions. Each failed the frequency or purpose gate.
- 2026-12-15 — Phase 4a distilled the eight design skills into `docs/DESIGN-RULES.md` before writing components; the file is now the contract and the skills are not needed again this phase.
- 2026-12-15 — The Critical KPI needs a real count, so `GET /api/orders` gained a `tier` filter (schema, repository, service, one test assertion). The four KPI figures are four `limit=1` calls reading `meta.total`, in parallel.
- 2026-12-15 — Cards start below 1024px, not 640px: at 900px the six-column table clipped the action column while the product name truncated to 13 characters. Desktop keeps the table, and 1024–1279px trims cell padding to keep every column on screen.
- 2026-12-15 — AA adjustments recorded in `DESIGN-RULES.md`: badge text darkens to `#047857` / `#B45309` / `#B91C1C` / `#1D4ED8` on light tints, and dark-mode primary `#3B82F6` pairs with `--on-primary: #0B0F19`, because white would be 3.67:1.
- 2026-12-15 — The notification drawer is fed only by the live feed. Notifying from the action handler as well produced two entries for one create, because the SSE broadcast comes back to the author too.
- 2026-12-15 — SweetAlert2 is themed from the tokens through `.swal2-container …` rules (three-class specificity beats the library's runtime stylesheet), so the confirm follows light and dark instead of shipping its own light palette.
- 2026-12-15 — `ManagementsView` waits for the session before its first fetch. Fetching on mount raced the demo sign-in and produced a 401 console error on a direct page load.
- 2026-12-15 — Fonts are the IBM Plex woff2 files from `@fontsource` 5.2.6 copied into `frontend/public/fonts/` with the OFL licence, not a font CDN: no third-party request, no render-blocking CSS.
- 2026-12-15 — Vitest specs import `describe/it/expect` explicitly instead of adding test globals to the root ESLint config.
- 2026-12-15 — Demo accounts are listed in `stores/auth.js` so the role switcher can log in with the documented passwords. That is an evaluation-only affordance and must be removed with the demo login before any real deployment.
- 2026-12-15 — Phase 3 keeps its original two suites plus `chaos.test.js`; the extra `priority.test.js` from phase 2 already covers every boundary in overview §7, so it was not duplicated.
- 2026-12-15 — `securityAndResilience.test.js` logs in once per role in `beforeAll` because the login limiter allows 20 requests per minute per IP. The 429 case is the last describe in the file and loops until the limiter trips instead of assuming a request count.
- 2026-12-15 — The SSE single-use ticket is exercised over a real loopback `fetch` (aborted after the headers) because Supertest waits for a stream to end. The ticket is deleted before the first byte, so the replay 401 cannot race the abort.
- 2026-12-15 — Chaos tests use Jest modern fake timers (`advanceTimersByTimeAsync`) so retry backoff and breaker reset run in milliseconds, and set `env.mesFailureRate = 0` to keep the random MES stub out of every suite.
- 2026-12-15 — The illegal-transition 400 is asserted with an Operator token in the security suite: `AUTH_ENABLED=false` signs the caller in as an Admin, who may reopen any order, so the P0 suite cannot see that rule.
- 2026-12-14 — Phase naming: the prompt left `<phase file>`; `PROGRESS.md` said "Next: Phase 2", so phase 2 was done. No phase 3 work.
- 2026-12-14 — Migrations are split (`001_init`, `002_security`, `003_resilience`) instead of one file, because a migration that has run must never be edited; each tier owns its tables.
- 2026-12-14 — `AUTH_ENABLED=false` signs the caller in as a demo Admin. That is why the P0 suite sees the Admin override that can reopen a Completed order; the non-admin 400 is a phase 3 case with auth on.
- 2026-12-14 — `createOrderSaga` parks a rejected hand-off in the DLQ instead of failing the request: the order is already durable, so returning 201 and losing the scheduling job later is the lesser evil. Other enqueue paths still surface `QueueOverflowError` as 429.
- 2026-12-14 — Refresh tokens are stored per `jti` in SQLite; a replayed token revokes every open session for that user. Demo passwords are scrypt-hashed at boot, never stored in plaintext.
- 2026-12-14 — `docs/schema.sql` is generated from the migrations with a shell one-liner and committed as an artifact; no build step added.
- 2026-12-14 — Files added beyond the PLAN map, all justified by the spec's own wording: `errors.js` and `envelope.js` (shared without duplicated literals), `schemas.js` (validation lives outside middleware), `repositories/auditRepository.js` (saga audit step), `infrastructure/mesDispatch.js` (breaker needs something to wrap).
- 2026-12-14 — Jest globals added to `eslint.config.js` for `backend/tests`; phase 1 had no tests, so lint was green without it.
- 2026-12-14 — Phase naming: the prompt left the phase file as `<phase file>`; `PROGRESS.md` said "Next: Phase 1", so phase 1 was done. No phase 2 work.
- 2026-12-14 — npm workspaces (backend, frontend) instead of two independent installs, so one lockfile and one `npm ci` cover the repo and CI stays short.
- 2026-12-14 — Kept the phase-1 scaffold as found on disk (Express 5, better-sqlite3 13, Vue 3.5, Vite 8, Jest 30, Vitest 5); every pin matched `npm view <pkg> version` on 2026-12-14.
- 2026-12-14 — `.agents/` is excluded from ESLint and Prettier: it is vendored third-party skill content, not project source, and it alone produced 694 lint errors.
- 2026-12-14 — `npm run test` and `npm run build` are intentionally strict (no `--passWithNoTests`). They go green when phase 2 adds backend tests and phase 4a adds the SPA, so a missing test file can never look like a pass.
- 2026-12-14 — `.agents/` stays in the repo (it was already on disk and `AGENTS.md` treats it as a readable resource); it is excluded only from our lint/format passes.
- 2026-12-14 — Seed data lives in `backend/src/config/seed.js`, not a migration, so it can stay idempotent and skip `NODE_ENV=test` (a SQL migration would run in tests too).

## Known issues

- Not deployed. There is no live URL; the README says why and lists the deployment step.
- `.agents/skills/` is tracked: 304 of 437 files, about 11 MB of vendored authoring-tool docs. Harmless to the app, noisy for a reader. Add it to `.gitignore` before the public push if that matters; the files stay on disk.
- The README curl demo assumes a POSIX shell (Git Bash, WSL, macOS or Linux) and Node for JSON parsing. PowerShell users can run the app but need the PowerShell form of the `AUTH_ENABLED` line.
- The `Managements` page starts empty: the seed creates orders only. Create a record from the page; the API and RBAC are fully wired.
- The demo login is automatic on boot (Admin) and the role switcher ships the three documented passwords in the bundle. Evaluation-only; it stays until 8C replaces it with real sign-in, 8B seeds matching database accounts, and no deployment should ship it.
- Real auth is backend-only in 8A. The SPA cannot sign in against it yet; 8B seeds the three demo accounts with `DEMO_PASSWORD` and 8C adds the login, register and reset screens.
- Mail has no SMTP credentials. Registration, approval and reset messages are written to `backend/.mail-outbox/` as `.eml` files until the owner sets `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS`.
- reCAPTCHA is off by default (`RECAPTCHA_ENABLED=false`) and the production start-up guard refuses an enabled setting with no secret. The owner must create the keys; until then the only human check is rate limiting.
- Google sign-in needs `GOOGLE_CLIENT_ID`. Without it the endpoint returns `503 GOOGLE_NOT_CONFIGURED`. The bootstrap admin signs in with Google, or with a password only if `ADMIN_BOOTSTRAP_PASSWORD` was set.
- The bootstrap administrator is created once at boot from `ADMIN_BOOTSTRAP_EMAIL`. Changing that variable later creates a second admin instead of renaming the first.
- `npm run test` at the repo root now runs backend (112 tests) then frontend (16 tests) and passes.
- The table's product column truncates at two lines and the order code never wraps, so a very long name is clamped rather than shown in full outside the dialog.
- `npm run verify:ui -w frontend` needs the API on :3001 and `vite preview` on :4173 plus a Chromium-family browser (BROWSER_PATH overrides discovery). It is deliberately outside `npm test`: CI has no browser.
- Axe only sees what a scan can see: hidden dialog content is skipped, and a scan taken mid-transition lies about contrast (the script waits for animations to finish). It is a floor, not a substitute for a manual pass.
- Lighthouse scores are lab data from one machine (Brave, mobile form factor, simulated throttling). Not field data.
- The browser pass created a handful of "Phase 5 verify …" orders in the local `backend/data` database. It is git-ignored dev data.
- The mobile long press fires the first status action (Start, or Complete from In Progress). An Operator cannot reopen a Completed order, so an accidental hold is only reversible as an Admin; moving the finger 8 px cancels, and the visible buttons stay the primary control.
- Entrance animations replay whenever a page mounts, and the 25 ms stagger only covers the first seven rows. Pagination and filter results that share a row key keep their DOM, so they do not re-animate.
- The first visit to Dead letters also evaluates its lazily imported chunk; the browser pass showed one 48.4 ms frame there, mean frame time 6.3 ms across 158 frames. A real mid-range phone was not available, so the throttled-device check rests on the fact that only composite-only properties animate.
- The 429 case in `securityAndResilience.test.js` must stay the last describe in that file: the login limiter is a per-IP singleton for the whole suite, so any test added after it would see 429.
- Unique order codes come from `MAX(order_code)` inside a synchronous transaction. Correct on one process; a second writer would need a retry on the unique index. Fine for a single-node SQLite deployment, and the index catches it if not.
- The SSE/long-poll history is a 100-event in-memory ring buffer per process. A client reconnecting after more than 100 events, or a second API process, falls back to a full refresh; no cross-process fan-out.
- The rate limiter uses the default in-memory store, so limits are per process. A second instance would double the effective allowance.
- `npm audit` reports 21 moderate findings, all dev-only and transitive (`jest` → `glob`/`minimatch`/`babel-plugin-istanbul`, `@vue/test-utils` → `js-beautify`). `npm audit --audit-level=high` passes, which is what CI gates on. npm's "fix" would downgrade Jest 30.5 → 30.4 and Vue Test Utils 2.6 → 2.4; not taken. Revisit when upstream releases patched transitives.
- Native install scripts are blocked by this machine's npm policy for `@parcel/watcher` (Vite file watcher fallback only). Polling watch still works; not needed for build or test.

## Next
Phase 8B.

