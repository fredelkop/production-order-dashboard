# Phase 8C: the auth UI, idle timeout and route guards

Saved 2026-12-15.

## Prompt received

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

`PROGRESS.md` said "Next: Phase 8C", and section 11 of `docs/spec/08-auth-admin-polish.md` lists 8C as
the frontend auth flow. The eight skills the phase map names for 8C were loaded (`impeccable`,
`design-md`, `web-design-guidelines`, `hallmark`, `apple-design`, `antislop-ui`,
`antislop-layoutmobile`, `mobile-native`); `docs/DESIGN-RULES.md` was then the working contract, so
they were not re-derived. No dependency was added or moved, so nothing needed `npm view`; Google
Identity Services was checked through Context7 instead of from memory.

Baseline before any edit: `cd backend && npm test` → 10 suites, 141 tests. `cd frontend && npm test`
→ 2 files, 16 tests.

## What was built

| Section | Files | Behaviour |
|---|---|---|
| 4 Routes and guards | `router.js`, `auth/guard.js`, `stores/auth.js`, `main.js` | `/login`, `/register`, `/forgot-password`, `/reset-password` and `/awaiting-confirmation` are lazy chunks with `meta.public`. A guest is sent to `/login?redirect=…`, a pending account to the awaiting page, a non-admin on a `meta.admin` route to `/forbidden`, and a signed-in user never sees an auth page. The session is restored before the first navigation. |
| 4 Sign in and sign up | `views/LoginView.vue`, `RegisterView.vue`, `stores/auth.js`, `api/client.js` | Real `/auth/login` and `/auth/register`; `ApiError` now carries `code`, `data` and `retryAfter`. `ACCOUNT_PENDING` stores the status token, `ACCOUNT_REJECTED` keeps the admin's reason, and a 429 renders `Retry-After` as a live countdown. Register asks for name, email, password and role, with a honeypot field. |
| 4 Password work | `composables/useFieldCheck.js`, `components/PasswordField.vue`, `PasswordMeter.vue`, `auth/passwordRules.js` | Reward early, punish late: an amber notice the moment a password is common or holds the email name, a red error only on blur or 800 ms after the field has been left once, and it clears the instant the value is valid. The field draws one decorative dot per character and flips each to its letter (160 ms, 12 ms per cell), over a real input that keeps autofill, paste and screen readers working. |
| 4 Forgot and reset | `views/ForgotPasswordView.vue`, `ResetPasswordView.vue` | Forgot always answers "check your inbox", whether or not the address has an account. Reset reads `?token=`, confirms the password, maps `RESET_INVALID` to "request a new one", and says plainly when the link is incomplete. |
| 4 Awaiting Confirmation | `views/AwaitingConfirmationView.vue`, `components/AwaitingPanel.vue`, `components/RoleChoice.vue` | Three-step tracker, one `GET /auth/status` every 15 s (backoff to 120 s after a failure, paused while the tab is hidden, immediate on return or "Check now"). Approved offers sign-in; rejected shows the reason; an expired token asks for one sign-in rather than inventing a state. |
| 4 Google and reCAPTCHA | `components/GoogleButton.vue`, `auth/providers.js` | Google's own button is rendered only with `VITE_GOOGLE_CLIENT_ID`, and the script is fetched only when an auth page mounts; a nonce is sent with the credential. A reCAPTCHA v3 token is requested per action, only with `VITE_RECAPTCHA_SITE_KEY`. Both fail soft: no key, no widget, no broken form. |
| 4 Auth shell | `components/AuthLayout.vue`, `styles/auth.css`, `styles/tokens.css` | Brand and theme toggle, one centred card, the reCAPTCHA notice in the footer, a skip link. The background is three radial gradients drifted by a 56 s transform-only loop, paused on `visibilitychange` and static under reduced motion. |
| 4 Idle timeout | `composables/useIdleTimeout.js`, `App.vue` | Timestamps, not tick counts, so a slept laptop still signs out on time. Warn at 29:00 with "Stay signed in", sign out at 30:00 to `/login?reason=timeout&redirect=…`. Route changes count as activity; BroadcastChannel plus a `storage` fallback keep tabs aligned. |
| 4 Header | `components/AppHeader.vue`, `App.vue`, `views/ForbiddenView.vue` | The demo role switcher and the automatic sign-in are gone: name, role badge and sign out instead. `/forbidden` is a real page, not an empty list. |
| Tests | `tests/PasswordField.spec.js`, `fieldCheck.spec.js`, `idleTimeout.spec.js`, `authGuard.spec.js` | 20 new tests: reveal toggle and describedby, one cell per character and the 40-character fallback, error timing with fake timers, 29/30-minute boundaries and activity reset, and six guard cases. |
| Verification scripts | `frontend/scripts/verify-ui.mjs` | The phase 5 harness now signs in first, reloads once (the sign-in click ends LCP observation) and scans the five auth pages in a guest context at 1280 and 375. |

## Evidence

```text
$ cd frontend && npm test
 Test Files  6 passed (6)
      Tests  36 passed (36)

$ cd frontend && npm run build
✓ 133 modules transformed.
✓ built in 212ms

$ npx eslint frontend/src frontend/tests --max-warnings=0
(no output)

$ cd backend && npm test
Test Suites: 10 passed, 10 total
Tests:       141 passed, 141 total
```

Browser run against the dev server (Playwright, real Edge, 1280×900), one script, start to finish:

```text
PASS  guest at / is sent to sign in
PASS  no reason banner for a plain guest
PASS  no common-password notice for a good password
PASS  registration lands on the awaiting page
PASS  the awaiting page names the email
PASS  a pending sign-in is parked on the awaiting page
PASS  Check now picks up the approval
PASS  the new account signs in and sees the app
PASS  the header shows the role
PASS  a signed-in user cannot open the sign-in page
PASS  sign out returns to sign in
PASS  forgot password confirms without revealing the account
PASS  the reset mail carries a token
PASS  the reset page saves the new password
PASS  the new password signs in
PASS  no JavaScript errors
PASS  only the documented pending 403 in the network log
```

Approval happens out of band (`update users set status='approved' …`), because the approve action is
the Users page in 8D. The status reads behind it were real:

```text
STATUS 200 {"success":true,"data":{"status":"pending","role":"Shop Floor Operator"}}
STATUS 200 {"success":true,"data":{"status":"approved","role":"Shop Floor Operator"}}
```

Phase 5 harness re-run on the production build, now behind the sign-in:

```text
dashboard rows 10, create order, status toggle, theme toggle, keyboard order,
escape closes dialog, no horizontal scroll at 375 and 1280
axe dashboard light/dark, mobile, /managements and /dlq ×2   all []
axe auth /login /register /forgot-password /reset-password /awaiting-confirmation   all []
axe auth register mobile                                     []
no horizontal scroll on the auth page at 375                 scrollWidth 375, clientWidth 375
console clean, throttled console clean                       []
CLS desktop 0.0096, LCP 48 ms, throttled CLS 0
PASS: console clean, flows, keyboard, axe, responsive, CLS
```

## Human changes

The user supplied no edits to this session's output at the time of writing. Add a line here when
reviewing the diff.

## Left for later sessions

- The Users page and the approve/reject/suspend actions are 8D. Until it exists, an administrator
  approves by changing the row; the browser check did exactly that.
- The shared DataTable, sort UI, admin header entry and the 320px pass are 8D.
- Table optimism, springs, the CTA pill and the 40 ms stagger are 8E.
- The end-to-end suite and the full review are 8F; the README and the AI Usage Log are 8G.
