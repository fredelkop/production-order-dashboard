# Phase 4a — Frontend design system, state, components, views (no motion polish yet)

Skills: `impeccable`, `design-md`, `web-design-guidelines`, `hallmark`, `apple-design`, `antislop-ui`, `antislop-layoutmobile`, `mobile-native`. First distil them into `docs/DESIGN-RULES.md` (1–2K tokens) and use that file afterwards. Tier order: P0 → P1 → P2.

## P0 (Task.txt)
- Vue 3 SPA, Pinia `orderStore` (list, create, update status, loading and error state).
- `OrderTable`: columns Order ID, Product Name, Quantity, Status, Due Date. Semantic `<table>` with `<caption>`, `scope="col"`, status shown as text plus badge (never colour alone). Row button toggles Pending ↔ In Progress and advances to Completed, labelled via `aria-label` ("Start order PO-000123").
- `OrderForm`: Product Name, Quantity (`type="number" min="1"`), Due Date (native `<input type="date">`). Labels bound to inputs, `aria-describedby` for hints and errors, `aria-invalid`, focus moves to first error on submit, submit disabled while pending.
- Responsive: table becomes stacked cards below ~640px; 44×44px touch targets; no horizontal page scroll.
- Accessibility checklist (all required): labelled inputs, visible focus ring, dialog focus trap and Esc to close, `aria-live="polite"` toasts, keyboard-only flow for create and status change, skip link, `lang="en"`, AA contrast.

## P1
- `api/client.js`: JWT in memory, refresh on 401 via cookie, `X-Server-Time` skew correction, timeouts, GET deduplication, bounded retry on idempotent calls, `Idempotency-Key` on create.
- `authStore`, auto demo login and role switcher; `uiStore` (theme, alerts); `tokens.css` and `main.css` with the craft rules below.
- Priority badge and tier, Clone action (opens form pre-filled), `KpiSummaryBar` (4 cards: Total, Pending, In Progress, Critical) with skeletons, optimistic updates with rollback, status filter tabs, search combobox (`/` focuses, debounce 250ms), server pagination (no virtualization), keyboard shortcuts.
- `useFeedback.js` flash alerts (`aria-live="polite"`).

## P2
- `useRealtimeSync.js` (SSE with ticket, fallback to long-poll, exponential backoff, cleanup on unmount). `AppHeader` bell and notification drawer. `ManagementsView` (full CRUD, RBAC aware). `FailedJobsDlqView` (inspect payload and stack, Retry, Bulk Retry, Purge, Admin only). SweetAlert2 for destructive confirmations with an accessible `<dialog>` fallback. Lazy-loaded routes. System status indicator from `/api/health`.

## Craft rules (tokens.css and main.css, light and dark)
1. `min-height: 100dvh`, safe-area insets on all four sides.
2. Concentric radii: inner radius = `calc(var(--radius-outer) - var(--padding-card))`, minimum 6px.
3. Alpha borders only: light `rgb(15 23 42 / 0.10)` subtle, `/ 0.18` strong; dark `rgb(248 250 252 / 0.10)` and `/ 0.18`.
4. Dark mode uses surface elevation, no heavy shadows: canvas `#0B0F19`, card `#111827`, elevated `#1E293B`, hover `#273549`.
5. Colours: primary `#2563EB`/`#3B82F6`, secondary `#475569`/`#94A3B8`, success `#059669`/`#10B981`, warning `#D97706`/`#F59E0B`, danger `#DC2626`/`#EF4444` (light/dark). Verify AA contrast; adjust and record if a pairing fails.
6. Type: self-hosted fonts in `public/fonts/` (weights 400/500/600/700, `font-display: swap`, system fallbacks), fluid `clamp()` sizes, `hyphens: auto`, prose `max-width: 65ch`, `font-kerning: normal`, tuned tracking and leading, `font-variant-numeric: tabular-nums` on IDs, quantities, scores, dates, counters. Monospace only for order codes and job IDs.
7. `text-box-trim: trim-both; text-box-edge: cap alphabetic;` on buttons, badges, KPI figures, with a fallback where unsupported.
8. `sup` rule (`line-height:0; position:relative; vertical-align:baseline; top:-0.5em`); 2-line clamp on long titles; middle truncation for long identifiers; `.tab` reserved bold width (`display:inline-grid`, `::after { content: attr(data-text); font-weight:700; visibility:hidden; grid-area:1/1 }`); masked scroll edges `mask: linear-gradient(90deg, transparent, black 15% 85%, transparent)` on scrollable filter strips.
9. One SVG icon set, stroke 1.75px, optically centred. Remove decorative filler (antislop-ui).
10. Cognitive laws: Fitts (44px targets, large primary CTA), Hick and Miller (4 KPI cards, progressive disclosure for notes, audit, saga trace), Doherty (response under 100ms via optimistic UI), Postel, Jakob, reward early / punish late validation.
11. Performance: skeletons matching real dimensions (CLS 0), `Promise.all` on startup calls, WebP/AVIF with `loading="lazy"` for any images, no render-blocking third-party scripts.

## Exit criteria
`cd frontend && npm run build` succeeds. App runs against the backend with auth, list, create, toggle working. Save `docs/ai-log/phase-4a.md`, update `PROGRESS.md` and traceability, commit.
