# Phase 8E: the motion pass (morphing modals, springs, action buttons, stagger, rolling numbers)

Saved 2026-12-15.

## Prompt received

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

The phase file was left blank in the prompt. `PROGRESS.md` said "Next: Phase 8E: the motion pass" and
section 7 of `docs/spec/08-auth-admin-polish.md` (R18–R24) is that work, so 8E is what was built. The
seven skills the phase map lists for 8E were loaded: `emil-design-eng`, `animate`,
`animation-vocabulary`, `animation-performance`, `gestures`, `find-animation-opportunities` and
`improve-animations`. No dependency was added or moved, so nothing needed pinning; `npm view` still
reports `vue` 3.5.47, `playwright-core` 1.66.0 and `sweetalert2` 11.26.27, which the workspace already
uses. A hand-written rAF spring replaced the obvious spring library: the only motion the app needs is
one scalar per gesture.

Baseline before any edit: `npm test -w backend` → 11 suites, 156 tests; `npm test -w frontend` → 7
files, 42 tests, all passing.

## What was built

| Section | Files | Behaviour |
|---|---|---|
| 7.1 Morph dialogs (R18/R24) | `components/BaseDialog.vue`, `composables/useMorphModal.js`, `composables/useConfirm.js`, `styles/motion.css` | A dialog opened from a CTA grows out of that button: the trigger rect is measured, the panel is inverted into it, then animated to its own place and size (FLIP, 260 ms). Every close path — Esc, backdrop, Cancel, Close — awaits the 150 ms fade + `scale(0.96)` before `dialog.close()`, so the element is still on screen while it leaves; focus returns to the trigger. A reopen mid-exit is token-guarded. SweetAlert2 uses the same curve through `showClass`/`hideClass` + `didOpen`. |
| 7.2 Springs, swipe, toggles (R19) | `composables/useSpring.js`, `composables/useSwipeReveal.js`, `components/OrderTable.vue`, `components/NotificationDrawer.vue`, `stores/order.js`, `stores/notifications.js` | `useSpring` is a rAF semi-implicit Euler integrator at stiffness 400, damping 28, mass 1 (~350 ms settle) with retarget mid-flight, release velocity and a rest threshold. Swipe-to-reveal runs 1:1 with the pointer, rubber-bands past the action width, snaps open/closed on release with fling detection, and never fires the action itself. Orders reveal Delete; notifications reveal Mark as read and Delete. Toggles and switches share the spring curve in CSS. |
| 7.3 `MorphButton` (R20) | `components/MorphButton.vue` + every action call site: `OrderForm`, `UserFormDialog`, `UserDetailDialog`, `OrderTable`, `DashboardView`, `UsersView`, `ManagementsView`, `FailedJobsDlqView`, `LoginView`, `RegisterView`, `ForgotPasswordView`, `ResetPasswordView`, `App.vue` | label → spinner → check → label with the width held, so the row never reflows; a rejection (or a resolved `false`) shakes into an X; a resolved `'skip'` (cancelled confirm) goes straight back to the label. `fire(event)` is exposed so a form's Enter key runs the same controller as its click, and a double click cannot submit twice. SweetAlert's confirm gets the spinner and the drawn check, then the popup leaves on the same 150 ms exit. |
| 7.4 Stagger (R21) | `composables/useStagger.js`, `styles/motion.css`, `components/DataTable.vue` (`viewKey`), the four table views, `components/KpiSummaryBar.vue`, `components/NotificationDrawer.vue` | 40 ms per row, index capped at 12. `viewKey` changes with the sort, filter and page, so a new result set replays the entrance; a realtime insert keeps the existing rows still and only the new row enters. |
| 7.5 Removal (R22) | `components/DataTable.vue`, `styles/motion.css`, `stores/order.js`, `stores/notifications.js` | Rows leave with a fade and the siblings move into the gap (`TransitionGroup`, `.row-move` 240 ms). Delete and mark-as-read are optimistic: the row goes at once, the store keeps a snapshot, and the 8 s Undo toast (`useFeedback`, `FlashAlertContainer`) puts it back — or rolls back if the request fails. The order restore calls `POST /api/orders/:id/restore`; notifications use `/api/notifications/:id/restore`. |
| 7.6 Optimistic everywhere | `stores/order.js`, `stores/notifications.js`, `stores/ui.js`, `composables/useFeedback.js` | Every table action reads as instant, every failure re-reads the list and says why, and the rollback is animated rather than a silent snap. The in-memory `ui.notifications` list was replaced by a server-backed `stores/notifications.js` with `refreshSoon()` so SSE events refresh the badge instead of duplicating rows. |
| 7.7 Rolling numbers (R23) | `components/RollingNumber.vue`, `components/KpiSummaryBar.vue`, `components/AppHeader.vue`, `components/PriorityBadge.vue`, `views/{Dashboard,Users,Managements,FailedJobsDlq}View.vue`, `components/NotificationDrawer.vue` | Each digit is a 0–9 column translated to the current digit inside a fixed box, so a count change rolls instead of jumping. The full value is one `Intl.NumberFormat('en-MY')` string in a `visually-hidden` span (the visual copy is `aria-hidden`), and reduced motion swaps the digits with no transition. |

## Invariants

- Only `transform` and `opacity` animate. No layout property is tweened, so the compositor does the work.
- Every animation is interruptible: a spring retargets, a stagger restarts on remount, a leaving row is
  removed by the group's own timing, and a dialog reopened mid-exit is token-guarded.
- `prefers-reduced-motion` is honoured twice: JavaScript springs and WAAPI morphs check `matchMedia`
  and snap, and the CSS block in `motion.css` zeroes the stagger, the row transitions, the rolling
  columns, the button shake/spinner and hides the swipe panel.
- No console errors in either motion mode.

## Evidence

- `npm test -w frontend` → 10 files, 55 tests (13 new: `MorphButton.spec.js` 4, `RollingNumber.spec.js`
  3, `spring.spec.js` 4, plus the rewritten `OrderForm.spec.js` and the clone assertion in
  `OrderTable.spec.js`). Backend is unchanged at 11 suites, 156 tests.
- `npm run lint` → clean at `--max-warnings=0`.
- `npm run build` → 147 modules, 311.95 kB JS (106.52 kB gzip) / 40.89 kB CSS.
- `npm run verify:motion` (API on :3001, `vite preview` on :4173, Brave, 1280×900) → 20/20:
  - R23: four KPI values are rolling numbers, the sr-only text reads "Total orders: 15", digits are
    separate columns.
  - R18: the create dialog's opening animation is a 260 ms transform FLIP, focus lands inside and
    returns to the CTA on close.
  - R24: Escape removes the panel in ~210–320 ms wall clock and no transform morph runs under reduced
    motion.
  - R21: computed delays are `0s / 0.04s / 0.08s`.
  - R20: the confirm shows `swal2-loading` after the click; the drawer's reset button reports
    `aria-busy` and keeps its 169.9 px width through the check.
  - R22: the row disappears immediately, the Undo toast is offered and clicking it restores the row.
  - R19: a synthetic touch swipe snaps the row to −96 px, the action width.
  - Console clean in both modes; reduced motion plays no row entrance.
- `npm run verify:ui` (the Phase 5 sweep) still passes its console, axe, keyboard, reflow, CLS and
  theme checks against the new build.

## Notes

- The morph lives in `BaseDialog` rather than a `MorphDialog` wrapper. Every dialog then gets the same
  open and exit for free; `MorphDialog.vue` was written first and deleted once that was true.
- `MorphButton.run` returns a promise; a rejection is the error state, `false` is an invalid form and
  `'skip'` is a cancelled confirm. That one contract covers tables, forms, auth views and SweetAlert
  without each caller learning a new state machine.
- The new CSS is a separate `styles/motion.css` loaded after `main.css` so the pass reads as one diff
  while the existing `--ease-out` / `--motion-ui` / `--motion-overlay` tokens stay the single source of
  easing and duration.
- Sanctioned deviations from the 300 ms cap: Phase 8 exempts springs (the settle is ~350 ms) and sets
  the stagger at 40 ms capped at 12. Everything else stays at or under 300 ms.
- The `tr` FLIP transform was verified in Chromium only. 8F owns the Firefox pass and the full
  Playwright/axe/Lighthouse sweep; `verify:motion` is the R18–R24 regression gate in the meantime.

## Human changes after this session

None yet — the export is supplied by the user after the session.
