# Phase 8H: final audit

Saved 2026-12-15.

## Prompt received

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

The phase file was left blank. `docs/PROGRESS.md` said "Next: Phase 8H: the final audit", and the
session table in `docs/spec/08-auth-admin-polish.md` defines 8H as the walk of every R1 to R25 row
against Task.txt, that file and the traceability table. The two skills the map names for 8H were
loaded: `antislop` and `antislop-human`.

Baseline before the first edit: backend 11 suites / 156 tests, frontend 10 files / 58 tests, build 147
modules, `npm run lint` exit 0, `npm run format:check` clean.

## How the walk was done

Each request row was checked against the file it names and the command that can fail:

- R1, R11: `router.js` routes, `auth/guard.js`, `AwaitingConfirmationView.vue` (15 s poll, 120 s
  backoff ceiling, paused on `document.hidden`), `backend/tests/auth.test.js`.
- R2, R3, R6: `styles/auth.css` (`auth-drift` 56 s transform loop, `.auth-shell--paused` bound to
  `visibilitychange`, static under reduced motion), `main.js` `startViewTransition` wrapper,
  `PasswordField.vue` (aria-hidden cell layer over a real input, Caps Lock status).
- R4, R5: `useFieldCheck.js`, `passwordRules.js` and `passwordService.js` both import
  `shared/commonPasswords.js`; `fieldCheck.spec.js` and the backend policy cases.
- R7: `stores/order.js` (`removeOrder`/`restoreOrder` with an index snapshot), `stores/notifications.js`
  (`markRead`, `remove`, `restore`), `stores/users.js`.
- R12, R13: `/admin/users` routes, `UsersView.vue` (pending tab count through `RollingNumber`, bulk
  bar, `confirmAdmin` before granting Admin), `AppHeader.vue` (role-aware links, `BaseDialog` drawer).
- R14, R15: the live `/auth/token` flow below, `sessions.test.js`, `useIdleTimeout.js`, `App.vue`.
- R16: `sort.js` whitelist, `useTableSort.js`, `DataTable.vue` `aria-sort`, the 400 cases in
  `orderDeleteAndSort.test.js`, `.row-move` FLIP in `motion.css`.
- R17: `min-height: 2.75rem` (44 px at a 16 px root) on controls, `font: 400 1rem` on `.input`,
  `100dvh` and safe-area insets in `main.css`, the 320 px sweep from 8F.
- R18, R20, R24: `useMorphModal.js` (FLIP from the trigger, 150 ms `scale(0.96)` exit), `BaseDialog`
  single close path, `MorphButton` on every action view, `useConfirm.js` for SweetAlert.
- R19, R21, R22, R23: `useSpring.js` (400/28/1), `useSwipeReveal.js`, `useStagger.js` (`CAP = 12`),
  `RollingNumber.vue` (`Intl.NumberFormat('en-MY')`, one sr-only value), `TransitionGroup` in
  `DataTable.vue`.
- R25: `seedAndCleanup.test.js`, `maintenanceService.js`, the daily queue job.

The rows that still said "built" (R7, R8, R9, R10, R16, R19) were re-read against the code, then
flipped to "verified" with the caveat each one actually has. Nothing was promoted on the strength of
the old table alone.

## Findings fixed

| # | Finding | Fix |
|---|---|---|
| 1 | The plain-text mail signature ended with an em dash (`— SuDu AI`) in `mailService.js`, against antislop R-02 in text a user reads | The signature is now `SuDu AI`; no test asserted the dash and the rest of the `.eml` is unchanged |
| 2 | `motion.css` carried `.switch { transition: transform ... }` with a comment claiming spring toggles, but no template or script ever applies that class. R19's file list cited it as evidence | The dead rule and its comment were deleted. R19 is recorded as verified for drag, delete and mark-as-read, and the missing switch half is in `PROGRESS.md` known issues instead of dressed up |
| 3 | `PROGRESS.md` and the README still called `.agents/skills/` tracked. It has been untracked and git-ignored since 8B removed it from the index | Both sentences corrected; the files stay on disk for the documented phase workflow, and no 11 MB folder was re-added to an audit commit |
| 4 | `PROGRESS.md` known issues repeated four entries (bootstrap admin, mail, reCAPTCHA, Google) from the 8A and 8B hand-offs, and still quoted 112 backend and 16 frontend tests | The duplicate set was removed and the test counts now read 156 and 58 |

The README's phase 8 log said seven sub-sessions in two places and the sub-session table stopped at
8G; both now say eight and the table has an 8H row.

## Evidence

- `npm test` → backend 11 suites / 156 tests, frontend 10 files / 58 tests, exit 0 (47.6 s backend,
  5.4 s frontend).
- `npm run lint` → exit 0 at `--max-warnings=0`; `npm run format:check` → "All matched files use
  Prettier code style".
- `npm run build` → 147 modules in 279 ms.
- `npm audit --audit-level=high` → exit 0; the 21 moderate findings are the dev-only transitives
  already recorded in `PROGRESS.md`.
- `npm view <pkg> version` for all 33 direct packages: every pin is current except `sweetalert2`
  (11.26.28 published, 11.26.27 pinned), which the README states.
- `docs/schema.sql` still matches the four migrations: 24 CREATE objects on each side, none missing
  and none extra.
- `.env.example` covers every key `config/env.js` reads. No `.env`, `*.sqlite*` or `node_modules` is
  tracked, and no key pattern (`AIza`, `sk_live`, `-----BEGIN`) appears in the tree.
- The API table in the README lists every route in `apiRoutes.js`, including `/auth/me`,
  `/auth/logout`, the notification restore path and `/admin/users/:id/reset-password`.

Live walk on a throwaway database (`DB_PATH=./data/audit-run.sqlite`, port 3011, so the local demo
data was not reset):

```text
token pair: access=True expiresIn=900
orders meta total=14 first=PO-000010
created PO-000015 score=58 tier=High
patched status=In Progress version=2
deleted success=True
restored status=In Progress
pending refused: ACCOUNT_PENDING
```

That covers Task.txt's list, create and status update, plus the phase 8 delete, restore and curl
account rules. The throwaway file was deleted after the run.

## Not re-run

`npm run test:e2e`, `verify:ui`, `verify:motion`, `verify:firefox` and Lighthouse. They need two
servers and a browser, 8F measured them on the same 147-module build, and this session changed one
mail string, one unused CSS rule and documentation. The traceability header says the browser numbers
are 8F measurements rather than implying a fresh run.

## Copy and delivery

`antislop`: the only user-facing string touched was the mail signature, and removing the em dash
brings it under R-02. The README edits are factual corrections with no new claims. Scoped Delivery
Gate: R-02 PASS (no em dash left in `backend/src` or `frontend/src` outside CSS section comments),
R-17/R-36 PASS (every number above comes from a command in this session), R-35 PASS for the parts
that can run here (build, lint, suites, live API); the browser click-through is the 8F run, named as
such.

`antislop-human`: no UI behaviour changed. The contrast, focus, keyboard and target-size claims in
the rows were re-read against the CSS and the 8F axe results, not re-measured.

## Known limits

- Google sign-in, the reCAPTCHA widget and SMTP delivery remain owner steps: the code paths are
  tested with mocked providers and a file outbox, nothing was checked against the real services.
- R19's switch half is not built because no screen uses a switch. Recorded, not hidden.
- 200% text zoom is CSS reflow with relative units and was not exercised as a separate browser pass.
- The public push, a live URL and the final output export are the user's steps.

## Human input

The prompt is the phase-8 template with the phase left blank; `PROGRESS.md` selected 8H. No manual
source edit was made by the human in this session. The user supplies the final output export.
