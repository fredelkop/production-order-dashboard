# Phase 5 — Frontend tests, build, verification, review

Skills: `review-animations`, `improve-animations`, `antislop`, `antislop-human`, `antislop-ui`.

## Frontend tests (Vitest + Vue Test Utils)
- `OrderTable.spec.js`: renders rows with all five columns, tabular-number class, priority badge, empty state, status toggle emits the right event, clone action, caption and `scope` present.
- `OrderForm.spec.js`: labels bound to inputs, invalid quantity shows error only after blur or submit, valid state shows positive indicator, clone pre-fill, optimistic submit and rollback.

## Verification (text-based unless the model supports images)
1. `cd frontend && npm test 2>&1 | tail -40` and `npm run build 2>&1 | tail -40`. Root `npm test` and `npm run lint`.
2. Playwright script (Chromium preinstalled or Brave): load the app, assert zero console errors, create an order, toggle status, switch theme, resize to 375px and 1280px, tab through the form, assert no horizontal scroll.
3. Accessibility: run axe-core against all three views in both themes; fix every serious or critical issue.
4. Lighthouse (performance, accessibility, best practices) on a production build; record scores.
5. Throttled 3G and low-end CPU sanity check; confirm CLS 0.
6. Run the review skills on the diff: remove slop, redundant labels, filler badges, AI-sounding copy.
7. `npm audit` clean or documented.

## Exit criteria
Evidence pasted for every step. Save `docs/ai-log/phase-5.md`, update `PROGRESS.md`, commit.
