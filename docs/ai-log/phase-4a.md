# Phase 4a — prompt and usage

Saved 2026-12-15.

## Prompt (verbatim)

> Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
> Load only the skills listed for this phase in AGENTS.md. Continue work on this phase only.
> Verify package versions with npm view. Use targeted edits and tail test output.
> Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.

The phase was not named in the prompt. `docs/PROGRESS.md` ended with "Next: Phase 4a
(`docs/spec/04a-frontend-build.md`)", so phase 4a was built, with the eight skills that file lists.

## What the AI did

The eight design skills were distilled into `docs/DESIGN-RULES.md` first (Mode: Operate, one accent,
flat surfaces, IBM Plex, the AA adjustments), and every later UI decision was taken against that file.

Built the SPA end to end: `index.html` with the pre-paint theme script, self-hosted fonts and the
`viewport-fit`/`theme-color` metas; `main.js`, `router.js` (lazy Managements and Dead letters),
`api/client.js` (in-memory JWT, 401 refresh with `X-CSRF-Token`, `X-Server-Time` skew, timeout, GET
dedupe, bounded GET retry, `Idempotency-Key` on create, envelope unwrap, `ApiError`); five Pinia
stores (orders with optimistic status and 409 rollback, auth, ui, managements, dlq); the composables
(`useFeedback`, `useDebounce`, `useConfirm` with the SweetAlert2 + `<dialog>` fallback,
`useRealtimeSync` with SSE ticket, long-poll fallback and backoff); and the components and views:
`AppHeader` with health chip/role switcher/theme/bell, KPI bar, table (desktop table, cards below
1024px), form, dialogs, toasts, notification drawer, dashboard with status tabs and the `/`
suggestion combobox, Managements CRUD, DLQ inspect/retry/purge with bulk retry.

One small backend addition: a `tier` filter on `GET /api/orders` (schema, repository, service and one
assertion in `orders.test.js`) so the Critical KPI card shows a real count.

The browser pass found and fixed: a 401 on a direct `/managements` load (view fetched before the demo
sign-in), two drawer entries per action (the author also received the SSE broadcast), a stretched
badge and a misplaced "Overdue" badge in the stacked layout, a wrapped priority score, the action
column clipped at 1024px, the unthemed white SweetAlert2 in dark mode, and focus landing on the
dialog close button instead of the first field.

Versions checked with `npm view` on 2026-12-15: vue 3.5.47, pinia 4.1.0, vue-router 5.7.1, axios
1.22.0, vite 8.4.3, vitest 5.1.2, @vitejs/plugin-vue 6.1.1, @vue/test-utils 2.6.0, jsdom 31.3.0,
sweetalert2 11.26.27 — all already pinned, no dependency change.

## Evidence

```
npm run lint                     exit 0, no output
npm test -w frontend             Test Files 2 passed (2), Tests 10 passed (10)
npm run build -w frontend        ✓ 113 modules transformed, built in 179 ms
cd backend && npm test           Test Suites 4 passed (4), Tests 79 passed (79)
```

Manual browser pass (Chrome, 390/900/1024/1440 px, light and dark): create order PO-000007, start
PO-000001, filter and search, switch to Shop Floor Operator (write actions disappear), create and
delete a management record, inspect and purge a dead letter, toast and drawer, theme persisted across
reload. No console errors. Demo data restored to the seed state afterward.

## Human change

2026-12-15 — human confirmed "Phase 4a is done" with `/export`; no code or copy edits requested. The
output above was accepted as-is; commits `b55ffaf` (SPA, 10 tests) and `e2b808f` (progress hash) stand.
The user supplies the final output export.
