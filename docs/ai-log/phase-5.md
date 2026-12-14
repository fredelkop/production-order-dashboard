# Phase 5 — Verify and review

## Prompt received

> Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
> Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
> Verify package versions with npm view. Use targeted edits and tail test output.
> Finish by updating PROGRESS.md and the traceability file, saving this prompt to
> docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information
> before coding.

The placeholder was resolved from `docs/PROGRESS.md` ("Next: Phase 5"), and the skill list from
AGENTS.md: `review-animations`, `improve-animations`, `antislop`, `antislop-human`, `antislop-ui`.
One question was asked first: the antislop mode. Answer: **after**. The audit lives in
`anti-slop/audit-001-2026-12-15.md`.

## What was built

No new product features. Phase 5 hardened the tests, the a11y, the layout stability and the copy,
then produced the evidence.

| File | Change |
|---|---|
| `frontend/src/components/OrderForm.vue` | Field-level validation on blur (a field the user never filled waits for submit), and a "Ready to create" indicator once every field is valid |
| `frontend/src/components/KpiSummaryBar.vue`, `styles/main.css` | Value and skeleton share one fixed-height slot, so the KPI cards never change height when data lands |
| `frontend/src/views/DashboardView.vue` | Pagination renders only when there are rows; it was moving 22 px when the skeleton became cards |
| `frontend/src/components/StatusBadge.vue`, `styles/main.css` | The status arc and check run on a status change only, not on first paint |
| `frontend/src/components/AppHeader.vue` | Brand link named by its text; theme button named "Dark theme" + `aria-pressed`; health chip announces only the state; duplicate `aria-label` removed |
| `frontend/src/components/OrderTable.vue`, `format.js`, `ManagementsView.vue` | Em dash placeholders removed; management error ids always resolve (`v-show`) |
| `frontend/src/styles/tokens.css`, `docs/DESIGN-RULES.md` | `--badge-warning-text` `#B45309` → `#92400E`: 4.33:1 on the real composited tint, now 6.11:1 |
| `frontend/index.html` | `<link rel="icon" href="data:," />` stops the automatic `/favicon.ico` 404 |
| `frontend/tests/*.spec.js` | 16 tests (was 11): blur validation, positive indicator, optimistic submit and retry, `scope="col"`, tabular cells, clone emit |
| `frontend/scripts/verify-ui.mjs` | Playwright-core browser pass: console, create, status, theme, keyboard, axe on 3 views × 2 themes, 375/1280 widths, desktop and throttled CLS |
| `frontend/vite.config.js` | `preview.proxy` so the production build is served same-origin for verification |
| `package.json`, `eslint.config.js` | `playwright-core@1.66.0` and `axe-core@4.14.1` as dev-only tooling (versions from `npm view`); Node/browser globals for `.mjs` scripts |
| 12 files repo-wide | `npm run format`: Prettier wrapping only. `format:check` had been failing since phase 2; it is green now |

## Evidence

```
$ npm test -w frontend
Test Files  2 passed (2)
     Tests  16 passed (16)

$ npm test                # root: backend then frontend
Test Suites: 4 passed, 4 total
Tests:       79 passed, 79 total
Test Files  2 passed (2)
     Tests  16 passed (16)

$ npm run lint
eslint . --max-warnings=0        (exit 0)

$ npm run format:check
All matched files use Prettier code style!

$ npm run build
113 modules transformed. built in 174ms
dist/assets/index-*.js  204.56 kB | gzip: 76.52 kB

$ npm run verify:ui -w frontend
PASS: console clean, flows, keyboard, axe, responsive, CLS
```

The browser pass ran Chromium (Brave 1.x) headless against `vite preview` on :4173 and the real API
on :3001:

- zero console errors and zero page errors on the dashboard, Managements and Dead letters;
- created an order through the dialog (positive indicator visible before submit) and advanced a
  pending order to In Progress;
- theme toggled light → dark and back, persisted;
- `n` opened the form on the product field, Tab moved product → quantity → due date, Escape closed;
- no horizontal scroll at 375 px and 1280 px (`scrollWidth == clientWidth`);
- axe-core (WCAG 2.0/2.1 A + AA): 0 serious or critical violations on 7 scans — dashboard light,
  dark and 375 px, Managements light/dark, Dead letters light/dark;
- desktop CLS 0.0026, LCP 364 ms; throttled 3G + 4× CPU: CLS **0.000**, first paint 3.69 s,
  DOMContentLoaded 3.66 s.

Lighthouse 13.8.0, mobile form factor, simulated throttling, production build (re-run on the final
build after the repo-wide Prettier pass; same scores):

```
performance 100 | accessibility 100 | best-practices 100
remaining opportunities: unused JS 26 KiB, render-blocking 140 ms, TTI 2.3 s
```

`npm audit --audit-level=high` exits 0. Full audit still reports 21 moderate, all dev-only
transitive (`jest` → glob/minimatch/babel, `@vue/test-utils` → js-beautify); the two new dev tools
added none.

## Findings that phase 5 fixed

1. **Warning badge failed AA.** `#B45309` on the composited `rgb(217 119 6 / .14)` tint is 4.33:1,
   not the ≥4.5 the phase-4a note assumed (it was measured against white). `#92400E` is 6.11:1.
2. **CLS 0.40 throttled.** Two causes: the KPI skeleton (28 px) vs the trimmed value (~17 px), and
   the pagination moving out of the viewport when skeleton rows became cards. Fixed by the shared
   slot and by not rendering pagination without rows. Now 0.000.
3. **`/favicon.ico` 404** in the console on every load. Fixed with an empty icon link.
4. **`label-content-name-mismatch`** on the brand link: the two spans concatenate to
   "SuDu AIProduction orders", which the old `aria-label` did not contain. Removed the label.
5. **Axe false positives.** Scans taken 0–260 ms after an action reported 30 contrast failures,
   because axe composites a mid-transition element's opacity. The script now waits for
   `document.getAnimations()` to settle before scanning. Verified: the same build scans clean.

## Review skills

`review-animations` — one finding, A-07/F-1: the badge arc and check played on first paint on top
of the row entrance, motion for a change that did not happen. Fixed by gating the animation class on
an actual status change. Everything else passes the ten standards: every motion has a purpose,
durations are 140/180/260 ms, all easing is the custom `--ease-out`/`--ease-overshoot`, only
`transform`/`opacity`/`filter` animate, dialogs are centred (exempt) and the drawer slides from its
trigger edge, toasts are interruptible `TransitionGroup` transitions, reduced motion flattens
everything including the view-transition pseudo-elements, and hover motion is absent rather than
ungated. Verdict: **Approve**.

`improve-animations` — recon and audit returned the same single finding; no missed opportunity
survived the frequency/purpose gate (skeleton shimmer, count-up and hover lift were already rejected
in 4b). No plan files created, because nothing else is worth adding.

`antislop` (after) — 7 findings, all fixed; see the audit file for the full gate report.

## What the human changed

2026-12-15 — human confirmed "Phase 5 is done" with `/export`; no code or copy edits requested. The
output above was accepted as-is; commits `a4f129d` (verification and a11y pass, 16 frontend tests)
and `91a2bd5` (progress hash) stand. The user supplies the final output export.

## Not done

- No physical phone was available; the throttled check is CDP network + CPU throttling in Brave at
  375 px, not a real device.
- Lighthouse is the simulated-throttling lab mode, not field data.
- Keyboard was exercised end to end for the create flow; the other views were checked by axe,
  focus-visible rules and the existing component tests, not by a full Tab walk.
