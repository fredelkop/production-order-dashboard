# Phase 4b — Motion and interaction pass (separate session)

Skills: `emil-design-eng`, `animate`, `animation-vocabulary`, `animation-performance`, `gestures`, `find-animation-opportunities`. Read `docs/DESIGN-RULES.md` for the visual system. Touch only styles and thin component hooks; do not change data flow.

## Rules
- Every transition under 300ms: high-frequency (row hover, tab switch, status toggle) 120–160ms; modals and drawers 240–280ms.
- Animate only `transform`, `opacity`, `filter`. Never `linear`. Easing: `cubic-bezier(0.22, 1, 0.36, 1)` for ease-out, `cubic-bezier(0.34, 1.56, 0.64, 1)` for subtle overshoot.
- All motion disabled or reduced under `@media (prefers-reduced-motion: reduce)`. Animations must be interruptible (CSS transitions or Web Animations API, reversible mid-flight).
- Primary buttons: anticipation on `:active` (`scale(0.97)`), crisp release.
- Dialogs, popovers and drawers grow from the triggering element (`transform-origin`), background dims.
- Status change: badge transitions along a short arc and a secondary pulse or check flourish on Completed.
- Icon swaps (theme toggle, status checks): outgoing icon `filter: blur(4px); opacity: 0`.
- Stagger KPI cards and first table rows at 25ms, capped at 7 items. Shared-element view transitions (View Transitions API with fallback) between routes.
- Mobile gestures: swipe or long-press affordances on order cards for status change, with a visible button alternative (never gesture-only).
- Run `find-animation-opportunities` first, pick the few that matter, skip decorative motion.

## Exit criteria
Motion verified with reduced-motion on and off, no layout shift, no jank in a throttled-CPU check. Save `docs/ai-log/phase-4b.md`, update `PROGRESS.md`, commit.
