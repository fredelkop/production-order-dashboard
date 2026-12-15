# Phase 8F: section 8 tests, e2e, axe, Lighthouse and review

Saved 2026-12-15.

## Prompt received

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

The prompt left the phase file blank. `docs/PROGRESS.md` said "Next: Phase 8F: tests, e2e, axe,
Lighthouse and review", and section 8 of `docs/spec/08-auth-admin-polish.md` is that work. The six
skills the map lists for 8F were loaded: `review-animations`, `antislop`, `antislop-human`,
`antislop-ui`, `antislop-layoutmobile`, `mobile-native`. No dependency was added, so nothing needed
`npm view`; `playwright-core` 1.66.0 was already a dev dependency.

Baseline before the first edit: backend 11 suites / 156 tests, frontend 10 files / 55 tests, build 147
modules, `verify:ui` and `verify:motion` green on the 8E build.

## What was built

| Area | File | Behaviour |
|---|---|---|
| e2e journey | `frontend/scripts/e2e.mjs` | One linear run against the production build: register → Awaiting Confirmation → the applicant is refused with `ACCOUNT_PENDING` → an admin approves from `/admin/users` → "Check now" reports the approval → the approved account signs in → its API pair is spent on `POST /api/auth/token` and an authenticated `GET /api/orders`. Then a synthetic touch swipe reveals Delete, the SweetAlert confirm removes the row and the Undo toast restores it. |
| Idle timeout | same script | `page.clock.install()` and `fastForward(29 min)` show the "You'll be signed out soon" dialog; a further 61 s lands on `/login?reason=timeout` with the 30-minute notice. |
| axe | same script | `axe-core` (wcag2a, wcag2aa, wcag21a, wcag21aa) on `/login`, `/register`, `/forgot-password`, `/reset-password`, `/awaiting-confirmation` and `/admin/users` in light and dark at 1280. |
| Tap targets | same script | At 375px every visible control is ≥ 44px, a checkbox ≥ 24px, on `/` and `/admin/users`. |
| Firefox FLIP | `frontend/scripts/verify-firefox.mjs` | Removal in Firefox: rows stay contiguous (69 px gaps), a transform is present during the move, no displacing transform is left, Undo restores the layout, console clean. `npm run verify:firefox -w frontend`. |
| 320px sweep | `frontend/scripts/check-reflow.mjs` | Unchanged sweep, now run inside `test:e2e`; missing local browsers fall back to the Playwright Chromium instead of throwing. |
| CI | `.github/workflows/ci.yml` | New `e2e` job: `npm ci`, `npx playwright@1.66.0 install --with-deps chromium`, build, API and `vite preview` behind a 60 s curl retry, then `npm run test:e2e`. Separate from `verify` so a browser flake cannot hide a unit-test failure. |
| Vitest gaps | `tests/PasswordField.spec.js`, `tests/idleTimeout.spec.js`, `tests/DataTable.spec.js` | PasswordField exposes one accessible name; another tab's activity clears the warning through the `storage` fallback as well as BroadcastChannel; DataTable keeps the order the server sent instead of sorting locally. |

## Evidence

- `npm run test:e2e -w frontend` (API on :3001, `vite preview` on :4173, Brave) → 28 checks passed,
  0 failed:

```text
PASS  register lands on Awaiting Confirmation
PASS  a pending account is refused with a status token
PASS  an admin approves the applicant from the Users page
PASS  the awaiting page reports the approval
PASS  the approved account signs in
PASS  the applicant flow logs no script errors
PASS  POST /auth/token returns a pair in the body
PASS  that token reads the order list
PASS  a touch swipe reveals the Delete panel
PASS  the confirmed delete removes the row
PASS  Undo restores the row
PASS  44px targets at 375 on /
PASS  44px targets at 375 on /admin/users
PASS  axe light /login … /admin/users, axe dark /login … /admin/users   (12 scans)
PASS  auth and admin pages log no console errors
PASS  the idle warning appears at 29 minutes
PASS  30 idle minutes return to the sign-in page with the calm notice

All e2e checks passed
reflow: 68 passed, 4 skipped, 0 failed
```

- `npm run verify:firefox -w frontend` → 6/6: rows contiguous after removal (eight 69 px gaps), a
  transform seen during the move (14 sampled), only an identity matrix left afterwards, Undo restores
  nine rows, no console errors.
- `npm run verify:ui -w frontend` → `PASS: console clean, flows, keyboard, axe, responsive, CLS`
  (desktop CLS 0.0075, throttled CLS 0, no horizontal scroll at 375/1280).
- `npm run verify:motion -w frontend` → all motion checks pass, reduced motion included.
- `npm test` → backend 11 suites / 156 tests; frontend 10 files / 58 tests.
- `npm run lint` → exit 0 at `--max-warnings=0`; `npm run format:check` → clean.
- `npm run build -w frontend` → 147 modules, 250 ms.
- Lighthouse 13.8.0, mobile, simulated throttling, production build:
  `/login` 99/100/100 and `/register` 99/100/100; FCP 1.6 s, LCP 1.6 s, TBT 10 ms, CLS 0. The lost
  performance point is `bf-cache` ("Chrome detected an attempt to execute JavaScript while in the
  cache"), which Lighthouse marks **Not actionable**.

## review-animations

| Before | After | Why |
|---|---|---|
| `animation: morph-shake 300ms` | `280ms` | 300 ms is the ceiling, and the house rule is *under* 300 ms; the shake is the only UI animation that sat on the line |
| `morph-spin 700ms linear infinite` | kept | A continuous progress indicator, not a transition; linear is right for a spinner |
| `filter: blur(2px)` on the button label | kept | The documented exception for bridging two states; everything else in the morph is transform + opacity |
| `useSpring` settling in ~350 ms | kept | Phase 8 exempts springs from the 300 ms cap |

No `transition: all`, no `scale(0)`, no `ease-in`, no tweened layout property, and both hover-motion
rules are behind `@media (hover: hover) and (pointer: fine)`. Reduced motion is honoured twice (the
global duration override and the explicit `motion.css` block). **Verdict: approve.**

## antislop

Mode: no saved preference on this machine, so the phase-8F instruction to fix what the review finds
stood in for the question. Findings and fixes are in `anti-slop/audit-002-2026-12-15.md` (A-08 to
A-14): the em-dash placeholder in the Users table, four sub-44px hit areas, a reCAPTCHA footer that
claimed protection with no site key, and the 300 ms shake. The 375px sweep now finds nothing under the
minimum.

## Known limits

- The e2e is one browser (Chromium-family) and one API process; CI runs it on Linux with the
  Playwright Chromium. Firefox is a separate local gate because CI installs Chromium only.
- `verify:ui` starts by clicking "Start order" on a Pending row, so it needs seeded data; a dev
  database whose orders have all advanced fails it until `npm run db:reset -w backend`.
- The e2e spends the 5-per-hour register limiter, so back-to-back runs need an API restart.
- axe is a floor: hidden dialog content is not scanned, and it cannot judge motion or copy.
- Lighthouse is lab data from one machine, not field data.

## Human changes after this session

None yet — the export is supplied by the user after the session.
