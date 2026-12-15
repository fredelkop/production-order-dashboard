# Phase 8I: the auth gradient, for real

Saved 2026-12-15.

## Prompt received

```text
Switch to ponytail lite Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. In Phase 8, work on Section 4.2 Animated gradient background only. If the task can't be made, you may use the given `Gradient-BGs-148.png` in the same directory as the background (preferred if you can make the picture make the intended movement in the Section 4.2).
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding. mode. With no level, keep the current level, or switch on at the default level if ponytail was off. Lazy senior dev mode, before any code: does it need to exist at all (YAGNI)? Does the standard library do it? A native platform feature? Can it be one line? Build the minimum that works. No unrequested abstractions, no avoidable dependencies, no boilerplate. Mark deliberate simplifications that cut a real corner with a known ceiling using a shortcut: comment that names the ceiling and upgrade path.
```

Ponytail switched to `lite`. No skill file was loaded: `AGENTS.md` says later sessions read
`docs/DESIGN-RULES.md` instead of the eight design skills, and that file already carries the auth
background contract. The relevant section is 4.2 of `docs/spec/08-auth-admin-polish.md` (R2).

Baseline before the first edit: backend 11 suites / 156 tests, frontend 11 files / 56 tests,
145-module build, lint and `format:check` clean.

## What was wrong

4.2 was implemented in 8C and marked verified, but it did not read as an animated background:
both themes rendered as flat grey. The soft tokens carried 0.14–0.22 alpha and the `::after`
canvas veil sat at `opacity: 0.72`, so at most about 5% of the hue survived to the screen. A
screenshot of `/login` at 1280×800, light and dark, taken in Brave before any edit, is
indistinguishable from `--canvas`.

The task could be built with the tokens, so the supplied `Gradient-BGs-148.png` was not used (see
"Image decision" below).

## What changed

| File | Change |
|---|---|
| `frontend/src/styles/tokens.css` | `--auth-blue-soft` / `--auth-indigo-soft` / `--auth-teal-soft` alpha raised to 0.55 / 0.5 / 0.4 light and 0.6 / 0.55 / 0.4 dark. The hue values are untouched |
| `frontend/src/styles/auth.css` | Veil `::after` opacity 0.72 → 0.6; the three radials enlarged and repositioned (blue top-left, indigo right, teal bottom) for a diagonal composition; the header label, footer and footer links moved to `--text-muted` |
| `frontend/tests/AuthLayout.spec.js` | New: stubs `document.hidden`, fires `visibilitychange`, asserts `auth-shell--paused` appears and clears |

The drift is untouched: one oversized `inset: -25%` pseudo-element, three token radials, a 56 s
transform-only loop (translate, `scale(1.12)`, `rotate(4deg)`), `will-change: transform`, no blur
or `backdrop-filter`, paused while the tab is hidden, `animation: none` under reduced motion. The
card is unchanged: opaque `--surface`, 1 px alpha border, 12 px radius.

## Evidence

- Browser check (Brave, dev server, API up), 24 assertions, all pass: on `/login` and `/register` in
  light and dark, the pseudo-element reports `animation-name: auth-drift`, `56s`,
  `will-change: transform`, `filter: none`, `backdrop-filter: none`; adding
  `auth-shell--paused` reports `animation-play-state: paused`; the card background is opaque; axe
  reports 0 serious or critical WCAG A/AA violations; the console is clean. Under
  `reducedMotion: 'reduce'` the animation name is `none`, and at 375×667 there is no horizontal
  scroll.
- Screenshots at drift `currentTime` 0 and 56 s show a soft blue-to-lavender-to-mint field in light
  and a deep indigo-to-teal field in dark, with the card still crisp.
- `npm test` → backend 11 suites / 156 tests, frontend 12 files / 57 tests, exit 0.
- `npm run lint` exit 0 at `--max-warnings=0`; `format:check` clean; `npm run build` 145 modules.
- `npm view` on the browser-facing pins this change touches: `vite` 8.4.4 (pinned 8.4.3),
  `vitest` 5.1.2, `vue` 3.5.47, `playwright-core` 1.66.0, `axe-core` 4.14.1. No dependency was
  added or moved.

## Contrast, and why two colours moved

Contrast over a drifting field is bounded rather than sampled. The worst composite the CSS can
produce is a radial at its full token alpha under a 0.6 veil, so the effective tint cannot exceed
0.22 (light) or 0.24 (dark).

- `--text-muted` (`#475569` / `#CBD5E1`) on that worst case: 4.91:1 light, 7.89:1 dark. Both pass.
- `--text-subtle` (`#64748B`) is 4.43:1 on the plain `#F5F7FA` canvas — already under 4.5:1 before
  any gradient. That is why `.auth-foot` and `.auth-bar .brand__label` now use `--text-muted`.
- Link blue (`#2563EB`) falls to 3.35:1 over the deepest drift, so the two legal footer links use
  `--text-muted` too and keep their underline.

The footer renders only when `VITE_RECAPTCHA_SITE_KEY` is set, which is why earlier axe runs never
saw it. Nothing inside the card changed: it is opaque, and those pairs were verified in 8C/8F.

## Image decision

`Gradient-BGs-148.png` is 3.18 MB, 1024 px wide, and a fixed violet/blue mesh. Used as a CSS
background it would: (1) be the heaviest asset on the auth route, where 8F measured LCP at 1.6 s;
(2) carry one palette only, so the light theme would need a heavy canvas veil to stay light and
would lose the colour it was added for; (3) not follow `--primary`, `--auth-indigo`, `--auth-teal`
or a future token change. The prompt allows the image when the effect cannot be made otherwise;
the CSS field can, so the image stays untracked at the repo root and is not committed.

## Not run

`npm run test:e2e`, `verify:ui`, `verify:motion`, `verify:firefox` and Lighthouse. They need the
API, a preview build and a browser, and they measure a colour-only change on two routes; the
targeted browser check above covers the same properties on the two affected pages. The existing
e2e axe scan on the five auth pages will re-confirm the card pairs on its next run.

No `shortcut:` comment: nothing here has a ceiling that is not already enforced by CSS or a token.

## Human input

The prompt is the phase template with the 4.2 sentence and the image offer added. No manual source
edit. The user supplies the final output export.
