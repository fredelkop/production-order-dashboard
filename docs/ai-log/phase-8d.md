# Phase 8D: the Users page, the admin header, the shared DataTable and the 320px sweep

Saved 2026-12-15.

## Prompt received

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

`PROGRESS.md` said "Next: Phase 8D", and section 11 of `docs/spec/08-auth-admin-polish.md` names 8D as
the Users page, the admin header, the DataTable and the 320px pass. The eight design skills the phase
map lists for 8D were loaded; `docs/DESIGN-RULES.md` is the distilled contract, so the rules were not
re-derived. No dependency was added or moved, so nothing needed pinning: `npm view` still reports
`vue` 3.5.47, `playwright-core` 1.66.0 and `better-sqlite3` 13.2.0, which is what the workspaces
already use.

Baseline before any edit: `npm test -w backend` → 10 suites, 141 tests; `npm test -w frontend` → 6
files, 36 tests, all passing.

## What was built

| Section | Files | Behaviour |
|---|---|---|
| 5.1 Backend for Users | `repositories/userRepository.js`, `services/userService.js`, `controllers/userController.js`, `routes/apiRoutes.js`, `schemas.js`, `sort.js` | `/api/admin/users` list (search, status, role, paging, `sort=field:dir`), create (invite mail, never a password), PATCH name/role/status with optimistic `version`, send reset, hard delete. Guards: no self-demote, self-status or self-delete; the last active Admin cannot be demoted, suspended or deleted; a stale version is 409 with the latest record; role or status changes revoke the sessions; every action writes a `user_audit` row; approval fires `user.approved` and mails; rejection mails the stored reason. |
| 5.1 Users page | `views/UsersView.vue`, `components/UserFormDialog.vue`, `UserDetailDialog.vue`, `stores/users.js`, `api/client.js` | Searchable, filterable (status tabs with a live pending count, role select), sorted, paginated table; New user, Edit, Approve, Reject with a reason, Suspend, Reactivate, Send reset, Delete, bulk approve and bulk reject over the selected pending rows; an Admin grant asks for confirmation; the detail drawer shows requested vs granted role, last login and the audit history; a 409 refreshes the list and says so. |
| 5.2 Admin header | `components/AppHeader.vue`, `App.vue`, `router.js` | Admins get Dashboard, Managements, Users (pending badge), Failed jobs; the badge also refreshes on `user.registered`; below 768px the nav moves into the `BaseDialog` drawer (focus trap, Esc, safe-area padding) with the account block. Managers and Operators see only Dashboard and Managements. |
| 5.3 DataTable | `components/DataTable.vue`, `composables/useTableSort.js`, `OrderTable.vue`, `ManagementsView.vue`, `FailedJobsDlqView.vue`, `NotificationDrawer.vue`, stores | One table shell for orders, managements, failed jobs and users: header buttons with `aria-sort`, ascending → descending → default, the state in `?sort=field:dir` so reload and sharing keep it, skeleton rows, empty slot, footer slot. Below 640px the header row is hidden, so the same order is reachable through a labelled select plus a direction button. The notification drawer has its own newest/oldest control. Shift-click secondary sort is the spec's optional half and was not built. |
| 5.4 320px | `styles/main.css`, `scripts/check-reflow.mjs`, `package.json` | `.page` and `.stack` get one `minmax(0, 1fr)` column (an auto track grew to its widest child and pushed the page sideways), the tab strip can shrink and scroll, `.tabs` got `min-width: 0`. `npm run test:e2e` visits the four routes at 320×568, 360×740, 375×667, 414×896 and 568×320 in both themes and opens every overlay at the two worst sizes, asserting `scrollWidth <= clientWidth` and no unclipped right edge. |

## Evidence

- `npm test -w backend` → 11 suites, 156 tests (15 new in `adminUsers.test.js`).
- `npm test -w frontend` → 7 files, 42 tests (6 new in `DataTable.spec.js`).
- `npm run lint` → exit 0 with `--max-warnings=0`.
- `npm run build` → 133 modules.
- `npm run test:e2e` (API on :3001, `vite preview` on :4173, Brave) → `reflow: 68 passed, 4 skipped, 0 failed`.
  The four skips are the dead-letter detail overlay, which has no rows to open on a freshly seeded database.
- Browser smoke (1280×900): every table writes its sort to the URL and updates `aria-sort`
  (`/` → `sort=order_code:asc`, `/managements` → `sort=site:asc`, `/admin/users` → `sort=name:asc`);
  approving a pending user shows the toast "Account approved", drops the pending badge from 2 to 1,
  and the console stays clean.

## Notes

- The Users page needed a backend admin API; section 5 is written as UI work but nothing existed to
  call. The route, service and repository follow the existing layers and reuse `issuePasswordReset`,
  so the invite and the "forgot password" mail share one hashed 30-minute token.
- The notification list still reads the in-memory feed. Its sort control was added here because 5.3
  names it; the feed rebuild and the motion work belong to 8E (7.2/7.6).
- Starting the API, the preview and Chromium inside CI is the e2e harness the spec assigns to 8F; this
  session adds the script and the `npm run test:e2e` entry, and records the gap in `PROGRESS.md`.

## Human changes after this session

The user asked only to move active blocking work to the background; no code or wording was changed by
hand. `AGENTS.md` already carried the Phase 8 notes and was left untouched by this commit.
