# Phase 9: row action cleanup

Saved 2026-12-15.

## Prompt received

```text
Switch to ponytail Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Please do code cleanup carefully regarding removing the spring gesture keep Delete buttons.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding. mode. With no level, keep the current level, or switch on at the default level if ponytail was off. Lazy senior dev mode, before any code: does it need to exist at all (YAGNI)? Does the standard library do it? A native platform feature? Can it be one line? Build the minimum that works. No unrequested abstractions, no avoidable dependencies, no boilerplate. Mark deliberate simplifications that cut a real corner with a known ceiling using a shortcut: comment that names the ceiling and upgrade path.
```

There was no phase file to read and `docs/PROGRESS.md` said "Next: Nothing" after 8H, so the work is
numbered phase 9: the row swipe and its spring out, the Delete buttons kept. Ponytail is at `full`
(no level given, the session already had it active). No skill was loaded: the change is deletion and
CSS, and the phase map has no entry for it.

Baseline before the first edit: backend 11 suites / 156 tests, frontend 10 files / 58 tests, build 147
modules, lint and `format:check` clean.

## What changed

| File | Change |
|---|---|
| `frontend/src/components/OrderTable.vue` | Dropped the `useSwipeReveal` import, the swipe instance, the hidden `.swipe-panel` Delete button and every `data-swipe-body`. The row keeps its long-press status gesture and its clone and trash `MorphButton`s |
| `frontend/src/components/NotificationDrawer.vue` | Same removal from the `<li>`: no swipe handlers, no hidden panel. Mark read, Mark all read and the trash button stay |
| `frontend/src/composables/useSpring.js` | Deleted (rAF integrator, 87 lines) |
| `frontend/src/composables/useSwipeReveal.js` | Deleted (drag, rubber-band, fling, 78 lines) |
| `frontend/src/composables/useMorphModal.js` | Kept the reduced-motion check as a four-line local helper; it was the only remaining consumer |
| `frontend/src/styles/motion.css` | Deleted the `.swipe-panel` block, the `:has()` row rule, the `data-swipe-body` rules, the mobile `touch-action` block and the reduced-motion hide; the header comment no longer claims springs |
| `frontend/tests/spring.spec.js` → `stagger.spec.js` | Four spring tests removed with the spring; the `useStagger` test stays |
| `frontend/scripts/e2e.mjs` | Delete-and-Undo now clicks the row's visible `Delete order …` button and checks it is visible first. The `pointer()` helper and the tap-target `aria-hidden` filter went with the panel they served |
| `frontend/scripts/verify-motion.mjs` | The R19 swipe check (20th) removed |

Docs: `docs/PROGRESS.md` (phase row, six decisions, known issue), `docs/REQUIREMENTS-TRACEABILITY.md`
(R7 evidence, R19 status, R21 test path, T18, header), and this README update.

## Evidence

- `npm test` → backend 11 suites / 156 tests, frontend 10 files / 54 tests, exit 0.
- `npm run lint` → exit 0 at `--max-warnings=0`; `npm run format:check` → "All matched files use
  Prettier code style".
- `npm run build` → 145 modules (147 before: `useSpring`, `useSwipeReveal` and their imports).
- `npm view <pkg> version` for the 32 unique pins across the three workspaces: only `sweetalert2` is
  behind (11.26.28 published, 11.26.27 pinned), already documented.
- `node --check` on `e2e.mjs` and `verify-motion.mjs`.

## The trade-off

R19 of `docs/spec/08-auth-admin-polish.md` asks for a 400/28 spring on swipe-to-reveal rows and
toggles. The user asked for the gesture to be removed and the Delete buttons kept, so:

- `docs/REQUIREMENTS-TRACEABILITY.md` marks R19 **dropped by user decision (2026-12-15)** and names
  what still ships: Delete, Mark read, Mark all read, keyboard parity and the Undo toast.
- `docs/PROGRESS.md` carries the same in known issues, so the deviation is visible without reading
  the traceability table.
- The specs were not edited. They are the requirement record; the code and the two status files say
  what was actually built.

No `shortcut:` comment was added: there is no remaining code with a ceiling to annotate, and a
comment about a deleted gesture in `OrderTable.vue` would be noise. The known-issues entry is the
ledger for this one.

## Not re-run

`npm run test:e2e`, `verify:ui`, `verify:motion`, `verify:firefox` and Lighthouse. They need the API
and a preview server plus a browser. This session changed the CSS and the markup those scripts
measure, so their 8F numbers describe the pre-cleanup build; the scripts still parse and the e2e flow
now uses a visible button. Run them before the public push.

## Human input

The prompt is the phase template with the cleanup sentence added. The session opened with a question
about scope; the human chose "Remove gesture, keep Delete buttons". No manual source edit. The user
supplies the final output export.

---

# Phase 9b: the dialog that would not reopen

Same phase, second session. Saved 2026-12-15.

## Prompt received

```text
Switch to ponytail Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. In current Phase 9, there is a bug which the edit modal inside the item management page disappear after the second time clicking the edit button. You are acting as a Principal Full-Stack Architect, Senior Full Stack Developer at SuDu AI, and Staff UI/UX Engineer with 40 years of enterprise software engineering experience building mission-critical manufacturing, ERP, MES, and financial platforms at Fortune 500 technology leaders. With 10-year longevity standard, please apply the best fixed for this bug. You may use the Brave browser.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding. mode. With no level, keep the current level, or switch on at the default level if ponytail was off. Lazy senior dev mode, before any code: does it need to exist at all (YAGNI)? Does the standard library do it? A native platform feature? Can it be one line? Build the minimum that works. No unrequested abstractions, no avoidable dependencies, no boilerplate. Mark deliberate simplifications that cut a real corner with a known ceiling using a shortcut: comment that names the ceiling and upgrade path.
```

No skill loaded: the fix is a browser/WAAPI bug in one shared component, and the phase map has no
entry for it. Ponytail stayed at `full`.

Baseline: backend 156 tests, frontend 10 files / 54 tests, 145-module build, lint and format clean.

## Root cause

`BaseDialog` closes through `morphOut(dialog)`, a 150 ms Web Animation with `fill: 'forwards'` so the
panel stays faded until `dialog.close()` runs. Nothing cancelled that animation. `dialog.close()`
hides the element but keeps it in the DOM, and the next `showModal()` reused the same element with the
old animation still filling forwards. So the reopening animation played, then the 150 ms exit
animation re-applied: `opacity: 0`, `scale(0.96)`, while the dialog stayed open and modal.

Reproduced in Brave on `/managements`: click Edit, close, click Edit again. The dialog reported
`open: true`, `opacity: 0`, `transform: matrix(0.96, …)` and one animation at `currentTime: 150`,
`playState: finished`, `fill: forwards`. Before the first close it was visible, which is why the bug
only shows from the second click.

## Fix

- `morphOut` returns the `Animation` instead of a promise. Its doc comment names the ceiling: the
  forwards fill survives the close until the caller cancels it.
- `BaseDialog` keeps the exit animation in a local `exit`. It awaits `finished`, closes the dialog,
  then cancels the animation. It also cancels a leftover exit at the start of every open, which fixes
  a fast reopen mid-exit (the dialog previously finished fading out and stayed invisible).
- No change in the item page: the dialogs all share `BaseDialog`, so the user form, DLQ detail,
  notification drawer, header menu and idle warning get the fix too.

The alternative — removing `fill: 'forwards'` — was rejected: the dialog would snap back to full
opacity for the frame between the animation finishing and `close()`, and whether that frame paints
depends on microtask timing, which differs between engines.

## Evidence

- Reproduced before the fix in Brave, then verified after: four open/close cycles on Edit item, two on
  New item, two on New user (`/admin/users`) and two on the notifications drawer. Each reopen ended
  `open: true`, `opacity: 1`, no animations left, correct values and focus in the first field.
  Close paths covered: Escape, Close, Cancel, and switching pages.
- `frontend/tests/baseDialog.spec.js`: two tests that stub WAAPI and assert the exit is cancelled
  after close and during a mid-exit reopen. Both fail against the pre-fix component (checked by
  reverting it) and pass with the fix.
- `npm test` → backend 11 suites / 156 tests, frontend 11 files / 56 tests, exit 0.
- `npm run lint` exit 0; `format:check` clean; `npm run build` 145 modules.
- `npm view` on all 32 unique pins: `sweetalert2` 11.26.28 and `vite` 8.4.4 are one patch ahead of
  their pins (11.26.27, 8.4.3). Both stay pinned in a bug-fix commit; the README and T18 now name
  both.

## Test timeout, and why it moved

The first backend run after the fix failed five tests with 5 s Jest timeouts, on code this session
did not touch. Each wrong login pays one `scryptSync` at N=2^17, about 0.8 s on this loaded laptop
(measured: 0.78 s per hash, against ~0.15 s at N=2^14), and the lockout tests pay it four times.
`backend/jest.config.js` now sets `testTimeout: 15000` with a one-line why. No assertion changed, and
a real hang still fails. This exposed a production risk that predates the phase — the sync hash
blocks the event loop per login — recorded in `docs/PROGRESS.md` known issues with async
`crypto.scrypt` as the upgrade path rather than changed inside a UI bug fix.

## Limits

- The browser checks used the dev server and a live session; the playwright e2e suite was not re-run
  (it needs the preview build and would have re-run every page). The unit tests cover the regression.
- The mid-exit reopen path is covered by the unit test, not by a browser run: the browser tab's
  animation timeline is throttled when the window is not painted, so a 150 ms window is not reliably
  reproducible there.

## Human input

The prompt adds the bug report and the Brave permission to the template. No manual source edit. The
user supplies the final output export.

