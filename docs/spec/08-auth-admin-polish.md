# Phase 8 — Authentication, admin approval, user management, table and motion polish, data refresh

You are acting as a **Principal Full-Stack Architect, Senior Full Stack Developer at SuDu AI, and Staff UI/UX Engineer** with **40 years of enterprise software engineering experience** building mission-critical manufacturing, ERP, MES, and financial platforms at Fortune 500 technology leaders. Keep this persona and the 10-year longevity standard.

Phases 1–7 are complete. This phase changes a working product, so protect it: run the full test suite before you start (record the baseline in `docs/PROGRESS.md`), work in the sub-sessions below, and commit after each one. Read `AGENTS.md`, `docs/spec/00-overview.md`, `docs/PROGRESS.md`, `docs/DESIGN-RULES.md` and this file at the start of every sub-session. Load only the skills listed for that sub-session.

## 0. Defaults chosen (no blocking questions). Change any that are wrong before you start.
| Topic | Default | Reason |
|---|---|---|
| Registration roles | Applicant picks **Production Manager** or **Shop Floor Operator**. **Admin is never self-selectable**; only an admin can grant it. | A self-chosen Admin role defeats approval. |
| `syazwanmarzuki7103@gmail.com` | (1) Seeded bootstrap **Administrator** (approved), also matched by Google sign-in. (2) Recipient of "new registration pending" mail. (3) `MAIL_FROM` / reply-to. (4) Owner account for the Google Cloud OAuth client and reCAPTCHA keys. It appears in `.env.example`, so it will be public in the GitHub repo. | Your instruction. |
| Google keys, reCAPTCHA keys, SMTP | The build agent **cannot create them**. Everything reads them from env. Section 9 lists the manual steps. | Credentials are owner-only. |
| Email delivery | Nodemailer with SMTP from env. Without SMTP, write mails to `backend/.mail-outbox/` (git-ignored) and log a one-line notice. | Works offline and for evaluators. |
| "Balance" rolling numbers | The product has no money balance. Apply rolling digits to KPI counters, unread-notification badge, pending-users badge, pagination totals and priority score. **Do not invent a currency field.** | No fake data. |
| 30-minute timeout | **Idle** timeout (no user activity for 30 min), enforced on client and server, with a 60-second warning dialog. | Absolute timeouts annoy active users. |
| Curl access | Approved accounts use `POST /api/auth/token` (email + password, no CAPTCHA, strict rate limit). | The browser login needs reCAPTCHA; curl cannot. |
| Delete | Orders and notifications use **soft delete** with an Undo toast; users use hard delete with an audit row. | Safe optimistic UI. |
| Table sorting | In-house `DataTable.vue` (no jQuery DataTables). | Vue-native, smaller, accessible. Justify in README. |
| Spring | Own `useSpring` (stiffness 400, damping 28, mass 1), no new dependency. | About 40 lines, fully controllable. |

## 1. Supersedes earlier specs (this file wins)
- Remove the frontend **auto demo login and role switcher**. Users now sign in for real. Demo accounts are seeded (section 6).
- Hard-coded demo users in `authService` are replaced by database users.
- `POST /api/auth/login` (browser) now also requires a reCAPTCHA token and an approved account. `AUTH_ENABLED=false` stays for dev and tests only. The server must **refuse to start** if `NODE_ENV=production` and it is false.
- Motion limits in `04b`: springs (drags, toggles) are exempt from the 300ms cap and must come to rest by about 400ms. Stagger becomes **40ms per item, capped at 12 items** (a cascade of about 440ms), and applies to initial load, sort, filter and page change, never to a single realtime insert.
- The `Operator` label means `Shop Floor Operator` everywhere.

## 2. Request-to-section map (every item must be verified in the final audit)
| # | Requirement | Section |
|---|---|---|
| R1 | Login, rate-limited register, forgot password pages | 3, 4 |
| R2 | Slow, elegant gradient background matching the dashboard palette | 4.2 |
| R3 | Animated entry into the dashboard | 4.7 |
| R4 | Reward early, punish late | 4.3 |
| R5 | Inline validation, common password caught immediately | 4.3 |
| R6 | Password continuity (monospace, dot morphs into letter) | 4.4 |
| R7 | Optimistic updates | 4.5, 7.6 |
| R8 | Google OAuth, latest version | 3.4 |
| R9 | reCAPTCHA, latest version, and rate limiting on login, register, forgot | 3.3, 3.5 |
| R10 | Email `syazwanmarzuki7103@gmail.com` | 0, 3.8, 6, 9 |
| R11 | Role choice, Awaiting Confirmation page, admin-only approval | 3.2, 4.6 |
| R12 | Full CRUD user management page | 5.1 |
| R13 | Admin App Header | 5.2 |
| R14 | Approved accounts can use the API with curl | 3.6 |
| R15 | 30-minute timeout back to the auth page | 3.7 |
| R16 | Sorting on every table, animated | 5.3 |
| R17 | Mobile friendly down to 320px | 5.4 |
| R18 | CTA pill morphs into the action modal | 7.1 |
| R19 | Spring (400/28) drags and toggles, delete and mark-as-read | 7.2 |
| R20 | Action button morph, including SweetAlert | 7.3 |
| R21 | 40ms stagger | 7.4 |
| R22 | Layout animation when an item is removed | 7.5 |
| R23 | Rolling numbers | 7.7 |
| R24 | Modal exit 150ms fade and scale | 7.1 |
| R25 | Database cleanup and 12–14 realistic demo records | 6 |

## 3. Backend

### 3.1 Data model (new migration `00X_auth_users.sql`; update `docs/schema.sql`)
- `users(id, email UNIQUE COLLATE NOCASE, name, password_hash NULL, google_sub UNIQUE NULL, email_verified_at NULL, role, requested_role, status, status_reason NULL, approved_by NULL, approved_at NULL, last_login_at NULL, version, created_at, updated_at)`. `role` in `Admin | Production Manager | Shop Floor Operator`. `status` in `pending | approved | rejected | suspended`.
- `sessions(id, user_id, family_id, refresh_hash, created_at, last_activity_at, expires_at, revoked_at NULL, ip, user_agent)`.
- `password_resets(id, user_id, token_hash, expires_at, used_at NULL, created_at)`.
- `user_audit(id, actor_id NULL, target_id, action, detail JSON, created_at)`.
- `notifications(id, user_id, type, severity, title, body, link NULL, read_at NULL, deleted_at NULL, created_at)` with an index on `(user_id, deleted_at, created_at DESC)`.
- `production_orders` gains `deleted_at NULL` and a partial index for live rows. Every order query excludes deleted rows.
- Indexes on `users(status, created_at)`, `users(role)`, `sessions(user_id, revoked_at)`. Explicit column lists only.

### 3.2 Registration and approval lifecycle
- `POST /api/auth/register {name, email, password, requestedRole, recaptchaToken, website}`: `website` is a honeypot field (reject silently if filled). Validates, hashes the password, creates `status=pending`, creates an in-app notification for every Admin and emails the bootstrap admin. Always returns `202` with the same body whether or not the email exists, so accounts cannot be enumerated. If the email already exists, email that owner instead of creating anything.
- Login for a `pending` account returns `403 {code: "ACCOUNT_PENDING"}` plus a short-lived `pendingToken` (scope `pending`, accepted only by `GET /api/auth/status`). `rejected` returns `ACCOUNT_REJECTED` with the reason. `suspended` returns `ACCOUNT_SUSPENDED`.
- `GET /api/auth/status` (pending token) returns `{status, role, reason?}` for the Awaiting Confirmation page.
- Admin approval (section 5.1) sets `status=approved`, may change `role`, writes an audit row, creates a notification and emails the user.
- Role, status, delete and password-reset changes bump the user's `version` and revoke their sessions. **`authMiddleware` looks the user up on every request** (indexed) so a suspended or deleted user loses access immediately, not after 15 minutes.

### 3.3 Passwords, rate limiting, reCAPTCHA
- Hash with Node `crypto.scrypt` (per-user salt, current OWASP minimum parameters; verify them) or `argon2` if it installs cleanly on Windows. Justify the choice in the README. Compare in constant time and run a dummy hash for unknown emails to equalise timing.
- Password policy (NIST style): 10–128 characters, NFKC-normalised, no composition rules, rejects the bundled **common-password list (top ~1,000, shared by client and server)** and passwords containing the email local part. The server enforces everything the client shows.
- Rate limiter factory with a store interface (memory store now, Redis noted in the roadmap). Defaults, all env-tunable: login 5 failures per 15 min per account+IP and 20 per 15 min per IP, with progressive lockout; register 5 per hour per IP; forgot password 3 per hour per email and 10 per hour per IP; reset 10 per hour per IP; `/auth/token` same as login. Always return `429` with `Retry-After`. Responses stay generic ("Email or password is incorrect").
- **reCAPTCHA**: use Google's current recommended version. Verify with the official docs first (reCAPTCHA v3 score-based through `siteverify`, or Enterprise assessments if new keys require it) and record the choice in `docs/PLAN.md`. Provider interface plus one implementation. Check `success`, `score >= RECAPTCHA_MIN_SCORE` (default 0.5), `action` equals the endpoint's action (`login`, `register`, `forgot`, `reset`, `google`), and hostname. 3-second timeout through the existing circuit breaker. In production: fail closed. With `RECAPTCHA_ENABLED=false` (dev/test default) or no keys: skip and log one warning. Production refuses to start if enabled without a secret.

### 3.4 Google sign-in
- Use **Google Identity Services** (the current library; the old Google Sign-In platform library is deprecated, so confirm against the docs). Backend verifies the ID token with `google-auth-library` (`verifyIdToken`, audience = `GOOGLE_CLIENT_ID`, issuer, expiry, **nonce**), and requires `email_verified`.
- `POST /api/auth/google {credential, nonce, recaptchaToken}`: known approved user → session. Known pending, rejected or suspended → same codes as password login. Unknown email → `{needsRole: true, signupTicket}` (signed, 10-minute, single-use), then `POST /api/auth/google/complete {signupTicket, requestedRole}` creates a `pending` user (verified email) and notifies admins.
- Linking: Google verifies the email, so an existing local account with that email is linked. **If that local account's email was never verified, clear its password hash and revoke its sessions** (it may have been registered by someone else) and require a password reset. Password-reset completion also sets `email_verified_at`.
- The bootstrap admin email signs in with Google straight away, with no password needed.

### 3.5 Forgot and reset password
- `POST /api/auth/forgot {email, recaptchaToken}`: always `202` with the same message, rate limited, token is 32 random bytes, only its hash stored, 30-minute expiry, single use. `POST /api/auth/reset {token, password}` applies the policy, revokes all sessions, emails a "password changed" notice. Pending and rejected users may reset a password but stay blocked from login.

### 3.6 Curl access
- `POST /api/auth/token {email, password}`: no CAPTCHA, strictly rate limited, **approved accounts only**. Returns `{accessToken, refreshToken, expiresIn}` in the body (no cookie, so no CSRF concern). `POST /api/auth/token/refresh {refreshToken}` rotates it. Idle timeout rules apply. The README shows login → list → create → patch → delete with `curl` and `jq`, and an example of a pending account being refused.

### 3.7 Session idle timeout (30 minutes)
- `SESSION_IDLE_TIMEOUT_MIN=30`. Each session row stores `last_activity_at`. An authenticated request touches it, throttled to one write per minute. **Background traffic (SSE, long-poll, health, notification polling) must not count as activity**; mark those routes `{touchesSession:false}`. Refresh and `/auth/token/refresh` refuse a session idle for longer than the limit with `401 {code: "SESSION_IDLE_TIMEOUT"}`. Close SSE streams when their session expires. Use server time (`X-Server-Time`) for all comparisons.
- Client: `useIdleTimeout` listens for pointer, key, scroll and touch events (passive, throttled) and navigation. At 29:00 show an accessible dialog ("You'll be signed out in 60 seconds", live countdown, **Stay signed in** and **Sign out**). At 30:00 clear in-memory tokens, call logout, and go to `/login?reason=timeout&redirect=<path>` with a calm notice. Sync across tabs with `BroadcastChannel` (fallback `storage` event). The timer survives sleep and throttled tabs by comparing timestamps, not counting ticks.

### 3.8 Mail, notifications, other endpoints
- `mailService` (Nodemailer, templates in plain text plus minimal HTML, `MAIL_FROM`). Mail events: new registration to admin, approved, rejected, password reset, password changed.
- Notifications (replaces the in-memory drawer): `GET /api/notifications?unread&page&limit&sort`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`, `DELETE /api/notifications/:id` (soft delete), `POST /api/notifications/:id/restore`. Event-bus subscribers create per-recipient rows (order created or deleted, status change, DLQ failure, health degradation, registration pending, account approved). SSE pushes `notification.created`.
- Orders: `DELETE /api/orders/:id` (Admin and Production Manager; optional `version`; soft delete; audit; `404` on repeat), `POST /api/orders/:id/restore` (Undo). KPI and list queries ignore deleted rows.
- Sorting API: `sort=field:dir` (whitelist per endpoint, never interpolate user input into SQL, stable tiebreak on `id`) for orders, managements, DLQ, users, notifications.

### 3.9 Backend tests (extend; keep the earlier suites green)
Registration (202 uniformity, honeypot, policy, common-password rejection, role whitelist excludes Admin), login by status (`pending` / `rejected` / `suspended` codes), rate-limit and lockout windows with fake timers, reCAPTCHA (mock: low score, wrong action, timeout, disabled), Google (mock verifier: valid, wrong audience, unverified email, nonce mismatch, link-and-clear-password path), forgot/reset (single use, expiry, session revocation, uniform response), `/auth/token` (approved only), idle timeout (refresh refused after 30 min, background routes do not touch the session), instant revocation on suspend or delete, admin user CRUD and RBAC (last-admin and self-delete protection, optimistic version 409), order delete and restore, notifications (read, read-all, delete, per-user isolation), sort whitelist (injection attempts rejected).

## 4. Authentication UI (frontend)

Sub-session skills: `impeccable`, `design-md`, `web-design-guidelines`, `hallmark`, `apple-design`, `antislop-ui`, `antislop-layoutmobile`, `mobile-native`, `emil-design-eng`.

### 4.1 Routes and layout
`/login`, `/register`, `/forgot-password`, `/reset-password`, `/awaiting-confirmation`. One `AuthLayout.vue` (brand mark, theme toggle, centred card, footer with reCAPTCHA notice). Router guards: unauthenticated → `/login?redirect=`; pending → awaiting page; non-admin → 403 view on `/admin/*`; authenticated users never see auth pages. Lazy-load all auth routes and load the Google and reCAPTCHA scripts **only on these routes**, after first paint.

### 4.2 Animated gradient background
Layered radial gradients built from the existing tokens (primary blue, a deeper indigo, a restrained teal from the success hue, over the canvas colour; light and dark variants), drawn on one oversized pseudo-element that drifts and rotates slowly (40–70s loop, `transform` only, `will-change: transform`, no animated blur or `backdrop-filter` on large areas). Subtle, never busy; check AA contrast of every card and text pair in both themes. Pause when the tab is hidden; static under `prefers-reduced-motion`. The card sits on an opaque or near-opaque surface with an alpha border and concentric radii.

### 4.3 Validation behaviour (reward early, punish late)
- Native validation bubbles off (`novalidate`); custom messages, `aria-invalid`, `aria-describedby`.
- **Reward early:** the moment a field becomes valid, show a quiet positive indicator (tick, filled meter segment). The password strength meter and requirement checklist update on every keystroke.
- **Punish late:** error text for a field appears only after blur, after submit, or after the user stops typing for about 800ms **and** has left the field once. It clears the instant the value becomes valid. Never show red while the user is mid-word.
- **Inline exception:** a password on the common list is flagged immediately, as a calm amber inline notice ("This password is on a list of commonly used passwords. Try something longer or less guessable") and blocks submit. Same for a password containing the email name.
- Debounce screen-reader announcements (`aria-live="polite"`, about 400ms). On a failed submit focus the first invalid field and show a short error summary. Map server errors to fields. Login shows only "required" and a generic server failure, never hints about which part was wrong.
- Role choice at registration is an accessible radio group of two cards with plain descriptions. Honeypot field is off-screen, `tabindex=-1`, `autocomplete=off`.

### 4.4 Password field continuity
`PasswordField.vue`: the real `<input>` stays the source of truth (autofill, password managers, paste, screen readers, `autocomplete="new-password"` or `"current-password"`). Its font is **monospace** so every glyph occupies the same cell. A decorative `aria-hidden` layer renders one cell per character, each holding a dot and its letter stacked. Toggling Show morphs each dot into its letter in place (crossfade plus slight scale and `filter: blur`, ~160ms, 12ms stagger across cells); Hide reverses it. No width change, no layout shift, no swap flicker. The eye icon swaps with the blur rule. Add a Caps Lock hint. If the overlay cannot be aligned (very long values, text-size zoom, unsupported browser) or `prefers-reduced-motion` is on, fall back to the native input with a plain crossfade. Test with a password manager fill, paste, IME input and 200% text zoom.

### 4.5 Optimistic updates on auth pages
- Login: on submit, play the enter transition and show the dashboard skeleton at once; if the server rejects, reverse the transition, restore the form, keep the typed email, show the error and the rate-limit countdown if any.
- Register: show the Awaiting Confirmation page immediately; roll back to the form with a field-level message on failure.
- Forgot password: show "Check your email" immediately (the response is uniform by design).
- A `429` disables the submit button with a live "Try again in 0:42" countdown (`aria-live` polite, updated sparingly).

### 4.6 Awaiting Confirmation page
Calm status screen: email shown, three-step tracker (Registered, Waiting for administrator review, Approved) with the current step animated, requested role, estimated-wait copy that makes no false promise. It checks `GET /api/auth/status` every 15 seconds with backoff and only while the tab is visible, plus a manual "Check now" button. Approved state: success flourish and a **Sign in** button. Rejected state: shows the reason and how to contact the administrator. Has "Back to sign in" and an email-change note (not editable here).

### 4.7 Entering and leaving the dashboard
On success the card lifts and fades, the gradient crossfades into the dashboard canvas colour, and the header slides in (View Transitions API with a WAAPI fallback, under 300ms). Logout and timeout reverse it. Honour reduced motion with a plain fade.

## 5. Admin, tables, mobile

Sub-session skills: the same design set as section 4, plus `antislop-layoutmobile` and `mobile-native` for the 320px work.

### 5.1 Users management page (`/admin/users`, Admin only)
- Full CRUD: **Create** (name, email, role, status, optional temporary-password email or invite), **Read** (searchable, filterable by status and role, sortable, paginated server-side), **Update** (name, role, status via a drawer or modal), **Delete** (hard delete with confirmation). Row actions: Approve (with optional role change), Reject (with reason), Suspend, Reactivate, Send password reset, Edit, Delete.
- Bulk approve and bulk reject with a selection column. Pending rows are highlighted by a Pending filter tab that carries a live count (rolling digits).
- Guards: cannot delete or demote yourself, cannot remove the last active Admin, cannot approve to Admin without a confirmation step. Optimistic version conflict shows the 409 message and refreshes the row.
- Detail panel (progressive disclosure): requested vs granted role, last login, audit history.
- Same table, form, modal, toast and SweetAlert patterns as the rest of the dashboard. No new visual language.

### 5.2 Admin App Header
Extend `AppHeader.vue` to be role-aware. Admins get: Dashboard, Managements, **Users** (with pending-count badge), **Failed Jobs**, notification bell (unread count, rolling digits), health indicator, theme toggle, and a user menu (name, role pill, sign out). Managers and Operators see only what they can use. Below 768px the nav collapses into an accessible drawer (focus trap, Esc, inert background, safe-area padding); at 320px nothing overflows. Keep the reserved-bold-width tabs and optical alignment rules.

### 5.3 DataTable sorting (every table: orders, managements, failed jobs, users, and the notification list's sort control)
- Build one reusable `DataTable.vue` plus `useTableSort`. Header cells contain a real `<button>`; click cycles ascending, descending, none; `aria-sort` on the `<th>`; visible focus; keyboard operable; Shift-click adds a secondary sort (optional, document it). Sort state lives in the URL query so it survives reload and sharing.
- Server-side for orders, DLQ and users (`sort=field:dir`, whitelisted); client-side only for tiny lists. Locale-aware comparators (`en-MY`), numeric and date-aware, stable.
- Animation: the sort arrow rotates or flips (~160ms); rows re-order with a FLIP slide (transform only) followed by the 40ms stagger rule when data is replaced from the server; no layout jump; reduced motion = instant.
- Replace the current `OrderTable` internals with `DataTable` and update its Vitest spec. Below 640px every table renders as cards with a labelled sort control (a select plus direction button), so sorting is available on phones too.

### 5.4 Mobile friendly to 320px
- Audit every route, modal, drawer, toast, SweetAlert popup and the auth pages at **320×568, 360×740, 375×667, 414×896 and 568×320 landscape**, light and dark, plus 200% text zoom and WCAG 1.4.10 reflow at 320 CSS px.
- Fix the root causes: `min-width: 0` on grid and flex children, `overflow-wrap: anywhere` on long values, no fixed widths, tables to cards, forms single-column, filter strips use the masked-scroll pattern inside their own container, modals `max-width: calc(100vw - 2 * var(--gutter))` with safe-area insets, header into a drawer, 44px targets, inputs at 16px font size (no iOS zoom), `100dvh` and visual-viewport aware modals (keyboard open).
- Add an automated Playwright check that visits each route and opens each overlay at those sizes and **asserts `document.documentElement.scrollWidth <= window.innerWidth`** and no element's right edge exceeds the viewport (report offenders by selector). Run in both themes. It is part of `npm test:e2e` and CI.

## 6. Database cleanup and demo data
- Migration and script work: `npm run db:cleanup` (remove expired sessions and reset tokens, stale idempotency keys, read notifications older than 90 days, soft-deleted rows older than 30 days, then `PRAGMA optimize` and `VACUUM`), `npm run db:reset` (drop, migrate, seed; refuses to run when `NODE_ENV=production`). Schedule cleanup daily through the job queue. Remove any leftover test, placeholder or duplicate rows from earlier phases.
- **Seed (idempotent, keyed by natural key, non-test only).** Due dates are **offsets from today in `Asia/Kuala_Lumpur`** so the demo always looks current.
  - **14 production orders**, mix of statuses and tiers, at least 2 Critical, 3 High, 3 Normal, 1 overdue, all three statuses:
    1. CNC Aerospace Aluminum Housing, 1,200 pcs, +2d, In Progress
    2. 5-Axis Servo Actuator, 450 pcs, +5d, Pending
    3. Hydraulic Manifold Block, 800 pcs, −1d (overdue), In Progress
    4. SMT PCB Controller Rev-D, 5,000 pcs, +9d, Pending
    5. 316L Stainless Pump Shaft, 600 pcs, +14d, Pending
    6. ABS Control Panel Bezel (injection moulded), 12,000 pcs, +21d, Pending
    7. 48V Lithium-Ion Battery Pack Module, 350 pcs, +3d, In Progress
    8. Brushless DC Motor Stator Assembly, 2,500 pcs, +7d, Pending
    9. Industrial HMI Wire Harness, 1,800 pcs, +11d, In Progress
    10. Aluminium Heat Sink Extrusion 120 mm, 3,000 pcs, −3d, Completed
    11. Pneumatic Cylinder Seal Kit, 9,000 pcs, +30d, Pending
    12. Precision Ball Screw Assembly 25 mm, 150 pcs, +1d, Pending
    13. Powder-Coated Steel Chassis Frame, 700 pcs, −6d, Completed
    14. 100 W LED Driver Module, 4,000 pcs, +18d, Pending
  - **Supporting data:** 6 realistic managements (for example Line 2 CNC preventive maintenance window, shift handover checklist, calibration schedule, safety stand-down), 12 notifications spread across Admin, Manager and Operator with a read/unread mix, and users: the bootstrap Admin (`syazwanmarzuki7103@gmail.com`), 1 demo Production Manager, 1 demo Shop Floor Operator (approved), plus 2 pending applicants (one of each role), 1 rejected and 1 suspended to demonstrate the admin page.
  - Demo accounts exist only when `SEED_DEMO_USERS=true` (default in dev and README demo, **false in production**); their password comes from `DEMO_PASSWORD`. The bootstrap admin password comes from `ADMIN_BOOTSTRAP_PASSWORD`, or is generated once and printed to the console if unset. Never commit a real secret.
  - A test asserts the seed counts, tier and status coverage, idempotency (run twice, same counts) and that `db:reset` leaves no duplicates.

## 7. Motion and interaction

Sub-session skills: `emil-design-eng`, `animate`, `animation-vocabulary`, `animation-performance`, `gestures`, `find-animation-opportunities`, `improve-animations`. Run `find-animation-opportunities` first, then build in this order. GPU-composited properties only (except the button morph below). Every animation is interruptible and disabled or reduced under `prefers-reduced-motion`.

### 7.1 Shared-element morph and modal exit (R18, R24)
`MorphDialog.vue` + `useMorphModal`. On open, the tapped CTA pill (New Order, Clone, New User, Add Management, Edit, Approve, Reject, Delete confirm) grows and morphs into the modal: View Transitions with a matching dynamic `view-transition-name` on trigger and panel, falling back to a WAAPI FLIP from the trigger's rect (position, scale, border radius from pill to modal radius, content fading in after ~80ms). Background dims. Focus moves into the dialog, returns to the trigger on close. **Exit: fade and scale to ~0.96 in about 150ms**, for Esc, backdrop click, Cancel and Close alike, then call `close()`. Reduced motion: opacity only. Reopening mid-exit must not glitch. Apply the same open and exit behaviour to SweetAlert2 popups (`showClass` / `hideClass` and a FLIP in `didOpen` from the stored trigger).

### 7.2 Springs, drag and toggles (R19)
- `useSpring({stiffness: 400, damping: 28, mass: 1})`: a requestAnimationFrame integrator (semi-implicit Euler or the analytic solution), rest threshold on position and velocity, writes only `transform`, carries pointer velocity on release, can be retargeted mid-flight, snaps under reduced motion. It settles in about 350ms.
- **Swipe-to-reveal rows** (pointer events, `touch-action: pan-y`, so vertical scroll still works): production-order rows reveal **Delete**; notification rows reveal **Mark as read** and **Delete**. Snap points at 0 and the action width; fling velocity decides; rubber-band past the ends; a row never auto-deletes on swipe (Delete always opens the confirm). **Every action also has a visible button** (desktop actions column, mobile overflow button), so gestures are never the only way. Actions are reachable by keyboard and labelled ("Delete order PO-100003").
- The same spring drives toggles: status toggle, theme switch, notification read switch, role pills.
- Orders: new Delete button (Admin and Production Manager only) with SweetAlert confirmation, optimistic removal, Undo toast (8s) calling restore, rollback with an animated return on failure. Notifications: Mark as read (optimistic, unread dot fades, badge rolls down), Mark all as read, Delete with Undo.

### 7.3 Action-button morph (R20)
`MorphButton.vue` (and the same controller applied to SweetAlert's confirm button in `didOpen`, using `preConfirm` or the awaited action): **label → shrinks into a circular spinner → draws a checkmark → returns to the label.** Shrink ~160ms, spinner holds at least 300ms to avoid flicker, check draws ~240ms and holds ~500ms, label returns ~160ms. Reserve the button's width so surrounding layout never moves (animate an inner background layer with `transform` or `clip-path`, not the box). Error path: spinner → brief shake and an X mark → label, with the error announced. While active: `aria-busy`, disabled (no double submit), live text "Saving…" then "Saved" via `aria-live`. Use it on **every** action button: Create, Clone, Update, Delete, Approve, Reject, Retry, Purge, Sign in, Register, Send reset link, Reset password, Stay signed in. Reduced motion: crossfade between states.

### 7.4 Stagger (R21)
`useStagger`: items enter with a **40ms** offset, capped at 12 items (later items share the last delay), 200–240ms each, `opacity` plus `translateY(8px)`. Applies to every table body, card list, users table, DLQ list, KPI cards, and the notification list each time the drawer opens. Re-runs on sort, filter and page change; skipped for single realtime inserts, which slide in alone.

### 7.5 Layout animation on removal (R22)
`useFlipList` (or `TransitionGroup` with `move` classes if it works on rows; verify in Chromium and Firefox, since transforms on `tr` can be unreliable, in which case use ARIA-role grid rows). The removed item fades and collapses; siblings **slide into place** with a transform FLIP (~240ms, or the spring) instead of jumping. Same on rollback (item slides back in) and on restore. Applies to orders, managements, DLQ, users and notifications, desktop rows and mobile cards.

### 7.6 Optimistic updates everywhere
Delete, restore, mark read, status toggle, approve, reject, role change, create and clone all update the UI first, keep a rollback snapshot, reconcile with the server response, and animate the rollback (never a silent snap).

### 7.7 Rolling numbers (R23)
`RollingNumber.vue`: each digit is a 0–9 column translating on Y (spring or ease-out, 240ms), direction follows increase or decrease, digit count changes animate width, `Intl.NumberFormat('en-MY')`, tabular numerals. Visual layer `aria-hidden`; an `sr-only` text carries the full value and updates once, not per digit. Use on the KPI cards, bell and Users badges, pagination totals and priority score. Reduced motion: swap.

## 8. Frontend tests
Vitest: `PasswordField` (morph state, native fallback, a11y name), validation timing (reward early, punish late, common-password immediate), `MorphButton` state machine (success, error, double-click guard), `DataTable` (aria-sort cycle, stable sort, URL sync), `RollingNumber`, `useSpring` (settles, retarget, reduced motion), `useIdleTimeout` with fake timers (warning at 29:00, logout at 30:00, activity resets, tab sync), router guards (pending, non-admin, authenticated user on auth page). Playwright e2e: register → pending → admin approves → user signs in → curl token works; timeout redirect (clock mocked); swipe delete with Undo; 320px overflow sweep; axe-core on every new page in both themes.

## 9. Owner manual steps (the agent cannot do these; document them in the README)
1. Google Cloud console, signed in as `syazwanmarzuki7103@gmail.com`: create a project, configure the OAuth consent screen, create an **OAuth client ID (Web)**, add authorised JavaScript origins (`http://localhost:5173` and the live URL). Copy the client ID into `GOOGLE_CLIENT_ID` and `VITE_GOOGLE_CLIENT_ID`.
2. Create reCAPTCHA keys (v3, or Enterprise if the docs require it) for `localhost` and the live domain. Put the secret in `RECAPTCHA_SECRET_KEY` and the site key in `VITE_RECAPTCHA_SITE_KEY`.
3. Optional mail: a Gmail app password in `SMTP_PASS` (or any SMTP provider). Without it, mails land in `backend/.mail-outbox/`.
4. Put all secrets in `.env` (local) and the hosting provider's environment settings. Never commit them.

## 10. Environment variables (add to `.env.example`, with comments)
`ADMIN_BOOTSTRAP_EMAIL=syazwanmarzuki7103@gmail.com`, `ADMIN_BOOTSTRAP_PASSWORD`, `SEED_DEMO_USERS`, `DEMO_PASSWORD`, `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `GOOGLE_CLIENT_ID`, `RECAPTCHA_ENABLED`, `RECAPTCHA_SECRET_KEY`, `RECAPTCHA_MIN_SCORE`, `SESSION_IDLE_TIMEOUT_MIN=30`, rate-limit overrides, `APP_BASE_URL` (reset links), and the frontend `VITE_GOOGLE_CLIENT_ID`, `VITE_RECAPTCHA_SITE_KEY`.

## 11. Sub-sessions (one session each, commit after each, stop)
| Session | Scope | Skills | Exit evidence |
|---|---|---|---|
| 8A | Section 3.1–3.5, 3.8 (mail, notifications), migrations, bootstrap admin | `find-skills` (only if unsure), `antislop-code` | Backend tests for these areas pass |
| 8B | 3.6, 3.7, order delete/restore, sort whitelist, section 6 seed and cleanup, remaining 3.9 tests | `antislop-code` | Full `cd backend && npm test` green, seed counts verified, curl flow works |
| 8C | Section 4 (auth UI), idle-timeout client, router guards | `impeccable`, `design-md`, `web-design-guidelines`, `hallmark`, `apple-design`, `antislop-ui`, `antislop-layoutmobile`, `mobile-native` | Register → pending → admin approve → login works in the browser; update `docs/DESIGN-RULES.md` with the new tokens |
| 8D | Section 5 (Users page, admin header, `DataTable`, 320px fixes) | same as 8C | Sorting works on every table; 320px sweep has no offenders |
| 8E | Section 7 (all motion) | `emil-design-eng`, `animate`, `animation-vocabulary`, `animation-performance`, `gestures`, `find-animation-opportunities`, `improve-animations` | Each R18–R24 behaviour demonstrated; reduced-motion check |
| 8F | Section 8 tests, e2e, axe, Lighthouse, review | `review-animations`, `antislop`, `antislop-human`, `antislop-ui`, `antislop-layoutmobile`, `mobile-native` | All suites green, evidence pasted |
| 8G | README update (auth architecture, owner setup, curl flow, timeout, new library justifications, deferred items such as Redis-backed limiter and HIBP check), AI Usage Log entries for phase 8 | `antislop-copywriting`, `antislop-human` | README matches reality; commands run as written |
| 8H | Final audit in a clean session against Task.txt, this file's request map (section 2) and the traceability file | `antislop`, `antislop-human` | Every R1–R25 row marked verified with file and test evidence |

If a session passes about 100K tokens, commit, write the state into `docs/PROGRESS.md`, and continue in a new one. Save each session's prompt to `docs/ai-log/phase-8X.md`.

## 12. Hard constraints
- No stubs, TODOs or fake data. Every endpoint, page and test in scope works and is verified with real command output.
- No secrets in the repo or logs; generic auth error messages; uniform responses on register and forgot.
- Accessibility holds: focus management in every dialog and drawer, labelled controls, `aria-live` feedback, keyboard parity with every gesture, WCAG AA contrast in light, dark and over the animated gradient.
- Existing P0 requirements from Task.txt keep working throughout (list, create, status toggle, three endpoints, tests, README).
