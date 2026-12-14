# Phase 4b — prompt and usage

Saved 2026-12-15.

## Prompt (verbatim)

> Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
> Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
> Verify package versions with npm view. Use targeted edits and tail test output.
> Finish by updating PROGRESS.md and the traceability file, saving this prompt to
> docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information
> before coding.

The phase was not named in the prompt. `docs/PROGRESS.md` ended with "Next: Phase 4b
(`docs/spec/04b-frontend-motion.md`)", so the motion pass was done, with the six skills that file
lists (`find-animation-opportunities` ran first, as the spec asks).

## What the AI did

The opportunity sweep rejected more than it added, which is the point of the skill. Rejected:
skeleton shimmer (decorative, on data people read), a row hover lift (tens of times a day, and it
fights scanning), an animated KPI count-up (invented motion plus an interval re-render), a toast
badge bounce, and colour transitions on hover (the spec allows transform, opacity and filter only, so
hover changes still land instantly).

Kept, all in `styles/main.css` off tokens in `tokens.css`:

- Press: `scale(0.97)` in 140 ms on buttons, icon buttons, tabs and nav links. Replaces the 1 px
  `translateY` nudge, which read as a layout blip rather than feedback.
- Entrances: KPI cards rise 8 px and fade, table rows fade, both 180 ms with a 25 ms stagger capped
  at seven items. Rows animate opacity only, because a transform on a `<tr>` fights `border-collapse`.
- Badge: the label is keyed by status, so a change re-mounts it and plays a 4 px arc with a −4°
  rotation. Completed adds a check that pops in on the overshoot curve.
- Dialog and drawer: `@starting-style` plus `allow-discrete` transitions, so the native `<dialog>`
  animates in and out without JS. The modal scales from centre (a modal has no trigger to grow from);
  the drawer slides from the right edge, where the bell lives. The scrim fades with it.
- Toasts: `<TransitionGroup>`, entering and leaving through the anchored edge (top-right on desktop,
  bottom on phones) with a FLIP transition when a new toast pushes the stack down.
- Theme toggle: the outgoing icon blurs out 4 px and the incoming one resolves, 140 ms each way.
- Routes cross-fade through the View Transitions API: `main.js` wraps `router.push` (RouterLink
  navigates through it), awaits the route and `nextTick()` inside the callback, and falls back to a
  plain push when the browser lacks the API or reduced motion is on.
- Phones (below 1024 px): hold an order card 550 ms to fire its primary status action. The card
  scales down while held; an 8 px pointer move or a press on a button cancels. The visible buttons
  remain the real control. No haptics — `navigator.vibrate` logs a console intervention until the
  frame has been tapped, and the zero-console-error rule outranks a 10 ms buzz.

The browser pass caught two things worth the trip: the dialog stayed invisible for two frames under
reduced motion (a 0.01 ms transition still costs a frame, so dialogs now get `transition: none`
there), and the vibrate intervention above.

## Versions checked with `npm view` on 2026-12-15

vue 3.5.47, vue-router 5.7.1, pinia 4.1.0, sweetalert2 11.26.27, vite 8.4.3, vitest 5.1.2,
@vue/test-utils 2.6.0 — all already pinned, and this phase added no dependency.

## Evidence

```
npm run lint                     exit 0, no output
npm test -w frontend             Test Files 2 passed (2), Tests 11 passed (11)   (was 10)
cd backend && npm test           Test Suites 4 passed (4), Tests 79 passed (79)
npm run build -w frontend        ✓ 113 modules transformed, built in 170 ms
```

Browser (Brave, dev server on :5173, measured in the page):

- Entrance: `.kpi-card` runs `motion-rise 180 ms`, rows `motion-fade 180 ms`, badges `badge-arc`.
- Dialog: opacity ran 0 → 0.90 over 18 frames at `0.26s, 0.26s, 0.26s, 0.26s` on open, and the
  close fired `opacity`, `transform`, `display` and `overlay` transitions before `open` went false.
- Toast: `transitionrun` on `transform` and `opacity` when a status change added one.
- Icon swap: `icon-swap-leave-active` then `icon-swap-enter-active` observed, theme flipped to light.
- Route: `/managements` ran `::view-transition-new(root) view-in` and
  `::view-transition-old(root) view-out`, and the heading changed.
- Reduced motion emulated: `prefers-reduced-motion: reduce` true, `animation-duration: 1e-05s`, and
  the dialog was already at `opacity: 1` in the first frame.
- Long press on a 390 × 844 touch viewport: `PO-000004` went Pending → In Progress with the toast
  "PO-000004 is now In Progress"; the card layout had `bodyScrollWidth === 390` (no sideways scroll).
- 158 frames during an open/close plus a route change: mean 6.3 ms, one 48.4 ms frame — the first
  load of the lazily imported Dead letters chunk, not the animation.
- Console after the vibrate fix: no errors (only Vite dev-server debug lines).

## Human change

2026-12-15 — human confirmed "Phase 4b is done" with `/export`; no code or copy edits requested. The
output above was accepted as-is; commits `c9a4cc4` (motion pass, 11 tests) and `239e075` (progress
hash) stand. The user supplies the final output export.
