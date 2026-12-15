# Design rules

Distilled from `impeccable`, `design-md`, `web-design-guidelines`, `hallmark`, `apple-design`,
`antislop-ui`, `antislop-layoutmobile`, `mobile-native`. Read this instead of the skills.
The craft rules themselves live in `docs/spec/04a-frontend-build.md`; this file is how we apply them.

**Mode: Operate.** A shop-floor console. The screen's job is "see which order to run next, and move it
along". Density, scanability and consistency beat decoration. No charts, no filler feeds, no invented
numbers — every figure comes from the API.

## Direction

- One accent (blue) for the primary action and the current selection. Status colour lives only inside
  a badge, always next to its text label. Neutral slate canvas everywhere else.
- Surfaces are flat. Elevation is a border plus, in light mode only, one soft card shadow. No glass,
  no glow, no gradient, no nested cards, no decorative dots, no emoji, no icon library.
- Type is IBM Plex Sans (industrial/engineering heritage, tabular figures) with IBM Plex Mono for
  order codes and job ids only. Self-hosted woff2, `font-display: swap`.
- Motion is a separate pass (4b): press feedback, entrances, dialogs, drawer, toasts and the
  status badge, all under 300 ms. The full contract is the Motion section below.

## Tokens (`frontend/src/styles/tokens.css`)

- Palette (light / dark): canvas `#F5F7FA` / `#0B0F19`; surface `#FFFFFF` / `#111827`; elevated
  `#FFFFFF` / `#1E293B`; hover `#F1F5F9` / `#273549`; text `#0F172A` / `#F1F5F9`; muted `#475569` /
  `#CBD5E1`; subtle `#64748B` / `#94A3B8`.
- Primary `#2563EB` / `#3B82F6`; on-primary `#FFFFFF` / `#0B0F19`; secondary `#475569` / `#94A3B8`;
  success `#059669` / `#10B981`; warning `#D97706` / `#F59E0B`; danger `#DC2626` / `#EF4444`.
- AA adjustments recorded: badge text uses `#047857` (success), `#92400E` (warning), `#B91C1C`
  (danger), `#1D4ED8` (primary) on tinted light backgrounds because `#059669`, `#D97706` and
  `#DC2626` fall below 4.5:1 as small text on white. The badge tint is 10–14% alpha over white, so
  measure against the composited colour (`#E1F2ED` success, `#FAECDC` warning, `#FCE9E9` danger,
  `#E9EFFD` progress), not against pure white: `#B45309` on that warning tint is 4.33:1 and was
  replaced by `#92400E` (6.11:1). Dark badges use `#6EE7B7`, `#FCD34D`, `#FCA5A5`,
  `#93C5FD` on `#111827`.
- Borders are alpha only: `rgb(15 23 42 / 0.10)` subtle, `/ 0.18` strong; dark `rgb(248 250 252 /
  0.10)` and `/ 0.18`. Never a hex border.
- Auth: `--auth-indigo` `#4338CA` / `#6366F1`, `--auth-teal` `#0F766E` / `#2DD4BF`, plus
  `--auth-blue-soft`, `--auth-indigo-soft`, `--auth-teal-soft` for the drifting field, which carry
  the alpha (0.55 / 0.5 / 0.4 light, 0.6 / 0.55 / 0.4 dark) so the hues stay the theme's blue,
  indigo and teal. A canvas overlay at 60% sits over the gradient, so text contrast never depends
  on where it has drifted to: the worst case is `--text-muted` at 4.91:1 light and 7.89:1 dark.
  Small text that sits on the field (footer, brand label, footer links) uses `--text-muted`: the
  subtle step is 4.43:1 on the canvas even with the field still, and link blue falls to 3.35:1.
- Spacing scale (rem): 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3.5. No arbitrary gaps.
- Radii: card 12px, control 8px, pill 999px. Nested inner radius = `calc(12px - padding)`, min 6px.
- Type scale (rem): 0.75, 0.8125, 0.875, 1, 1.125, `clamp(1.25rem, 1.1rem + 0.5vw, 1.5rem)`,
  `clamp(1.5rem, 1.2rem + 1vw, 2rem)`. Body 14px, inputs 16px, headings 600 weight, body 400.

## Component conventions

- **Button**: 44px minimum height, radius 8px, 14px/600, `text-box-trim`, icon 18px stroke 1.75.
  Variants: primary (filled blue), secondary (surface + border), ghost (text only), danger (filled
  red). `:active` press only under `(hover: hover) and (pointer: fine)` for hover; press feedback
  always.
- **Table**: semantic `<table>` with `<caption class="visually-hidden">`, `scope="col"`, tabular
  numerals on Quantity / Due Date / Priority, product name clamped to 2 lines. Below 1024px each row
  becomes a labelled card using `td[data-label]::before`; 1024–1279px trims cell padding so the action
  column still fits.
- **Badge**: text + tinted background + 1px alpha border, never colour alone, 12px/600.
- **Field**: label above, hint or error below, `aria-describedby` always pointing at hint + error,
  `aria-invalid` on error, focus moves to the first invalid field on submit.
- **Dialog**: native `<dialog>` + `showModal()` (focus trap and Esc for free), 12px radius, scrim
  `rgb(15 23 42 / 0.45)`. Opening focuses the `[data-autofocus]` field. Destructive confirms use
  SweetAlert2, themed from the tokens, with the same markup as a `<dialog>` fallback.
- **Notification drawer**: fed only by the live feed so one action makes one entry; the acting user
  already got a toast.
- **Toast**: `aria-live="polite"`, 5s auto-dismiss, manual close, top-right on desktop, bottom on
  phones above the safe area.
- **Empty / loading / error states** name the cause and the next action. Skeletons match the real
  row height (CLS 0), never a centred spinner.

## Auth screens (`frontend/src/styles/auth.css`)

- Shell: brand and theme toggle on top, a 26rem card centred with `margin-block: auto` (a tall form
  scrolls from the top instead of being clipped), the reCAPTCHA notice in the footer. One skip link
  targets the form.
- Background: three radial gradients from `--auth-blue-soft`, `--auth-indigo-soft`,
  `--auth-teal-soft` over an oversized `::before`, drifted by a 56 s transform-only loop (translate,
  scale 1.12, 4° rotation) with `will-change: transform`. A 60% canvas `::after` veil keeps every
  text pair AA wherever the field has drifted. Paused when the tab is hidden and static under
  reduced motion. `--auth-indigo` and `--auth-teal` are the light/dark accents.
- **Field timing** (reward early, punish late): a common password or one containing the email name
  shows a calm amber `field__notice` the moment it is true; a red `field__error` waits for blur, or
  800 ms of quiet after the field has been left once, and clears the instant the value is valid.
  Submit validates everything and focuses the first invalid field.
- **PasswordField**: the native input stays the source of truth; an `aria-hidden` cell layer draws
  one dot per character and flips each to its letter in place (`--motion-morph: 160ms`, 12 ms per
  cell, `--motion-step`, capped at 12 cells). Monospace text while the layer is on, a 40-character
  fallback to the plain input, a reveal toggle, and a Caps Lock status line.
- Google's own button is rendered only when `VITE_GOOGLE_CLIENT_ID` exists, and the reCAPTCHA script
  is requested only from an auth page, only when `VITE_RECAPTCHA_SITE_KEY` exists. Both scripts load
  after first paint; the footer notice stays because Google requires it.
- **Awaiting page**: a three-step tracker, one status read every 15 s (backoff to 120 s after a
  failure, paused while hidden, immediate on return or "Check now"). Rejected shows the admin's
  reason; an expired token asks for one sign-in rather than inventing a state.
- Header: name, role badge and a sign-out icon replace the old demo role switcher. Non-admin access
  to an admin route lands on the 403 page, never a silently empty list.

## Do not

- `transition: all`; animate `width`/`height`/`top`/`left`; `outline: none` without a replacement.
- `100vh` (use `100dvh`), `user-scalable=no`, ungated `:hover`, `user-select: none` on content.
- Fixed-px type, fixed-width grid tracks, `overflow-x: hidden` on `html`/`body` (use `clip`).
- A pill badge above a heading, a status dot that marks nothing, a coloured left stripe, a fake
  terminal, a stat card with a delta nobody measured.
- Buttons that only toast, links to pages that do not exist, filters that do not filter.

## Motion (`frontend/src/styles/main.css`, tokens in `tokens.css`)

- Tokens: `--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-overshoot:
  cubic-bezier(0.34, 1.56, 0.64, 1)`, `--motion-press: 140ms`, `--motion-ui: 180ms`,
  `--motion-overlay: 260ms`, `--motion-morph: 160ms`, `--motion-step: 12ms`. Nothing runs longer
  than 300 ms except the 56 s auth background drift, which is ambient and transform-only.
- Only `transform`, `opacity` and `filter` animate. Colour is never transitioned; hover changes
  land instantly. No `transition: all`, no `linear`, no keyframe on a gesture-driven element.
- Press: `scale(0.97)` on `:active` for buttons, icon buttons, tabs and nav links.
- Entrance: KPI cards and table rows rise 8 px / fade, 25 ms stagger capped at seven items; rows
  fade only, because a transform on a `<tr>` fights `border-collapse`.
- Badge: the label is keyed by status, so a change re-mounts it and plays a 4 px arc with a slight
  rotation; Completed adds a check that pops in on the overshoot curve.
- Dialogs scale from center (a modal has no trigger to grow from); the notification drawer slides
  from the right edge, where its bell lives. The scrim fades with it.
- Toasts use `<TransitionGroup>`, enter and leave through their anchored edge (top-right on desktop,
  bottom on phones), and FLIP-animate when a new one pushes the stack down.
- Theme toggle: the outgoing icon blurs out 4 px, the incoming one resolves. 140 ms each way.
- Routes cross-fade through the View Transitions API, wired in `main.js`; a plain push is the
  fallback when the browser lacks it or reduced motion is on.
- Phones (below 1024 px): hold an order card 550 ms to fire its primary status action. The card
  scales down while held, and the visible buttons stay the real control. No haptics: Chrome logs a
  console intervention for `navigator.vibrate` until the frame has been tapped.
- `prefers-reduced-motion: reduce` flattens every transition and animation, including the view
  transition pseudo-elements, which the universal selector cannot reach.

## Per-page checklist

1. Tab reaches every control in reading order; focus ring visible on each.
2. Create and status-change flows work with the keyboard only, including error focus.
3. AA in both themes for every text/background pairing actually used.
4. No horizontal page scroll at 360px; no clipped content; targets ≥ 44×44px.
5. Loading, empty, error and filtered-to-nothing states all read differently.
6. Every number on screen came from the API.
