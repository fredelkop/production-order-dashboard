# Phase 8G: README update and the phase 8 AI Usage Log

Saved 2026-12-15.

## Prompt received

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

The phase file was left blank. `docs/PROGRESS.md` said "Next: Phase 8G: rewrite the README against
the shipped code", and the session table in `docs/spec/08-auth-admin-polish.md` lists 8G as the README
plus the phase 8 AI Usage Log. The two skills the map names for 8G were loaded:
`antislop-copywriting` and `antislop-human`.

Baseline before the first edit: backend 11 suites / 156 tests, frontend 10 files / 58 tests, build 147
modules, `npm test` exit 0.

## What changed

The README was already the phase 6 document. Phases 8A to 8F changed the product under it, so every
stale claim was rewritten against the source and the commands.

| Section | Change |
|---|---|
| Intro, 1 | Real accounts and approval replace the automatic demo sign-in. What runs locally now names the auth pages, the Users page, mail and the notification feed, and the seed counts (14 orders, 6 managements, 12 notifications, 8 accounts). |
| 2 | Sign-in table with the bootstrap admin; owner setup for Google, reCAPTCHA and SMTP; `db:reset` and `db:cleanup`; the curl flow now uses `POST /auth/token`, shows `expiresIn`, lists, creates, patches, deletes, restores and rotates the pair, and shows a pending account refused with `ACCOUNT_PENDING`. `AUTH_ENABLED=false` notes the production refusal. |
| 3 | P1 rewritten for real accounts, scrypt, lockout, Google, reCAPTCHA, sessions, the idle timeout and the curl token. P2 adds notifications, server sort, the 320px work, motion and retention. The API table now lists every route in `apiRoutes.js`, including auth, notifications, order delete/restore and `/admin/users`. |
| 4 | Diagram gains the idle timer and the mail outbox. Layers name the auth, mail, notification, user and retention work. The data model lists all ten tables and the current indexes. |
| 5 | Adds `nodemailer`, `google-auth-library`, the SQLite session store, the in-house `DataTable` and `useSpring`, and states that `sweetalert2` 11.26.28 is newer than the lockfile pin. The fonts are described as vendored files rather than a dependency. |
| 6 | The API-state row now says sessions live in SQLite, and adds rows for auth writes and the in-memory rate-limit store. |
| 7 | Identity is named as the second bounded context to extract. |
| 8 | The suite table lists all 11 backend files, the 10 frontend files and the five browser scripts, with the two CI jobs. The not-covered list now names Google, reCAPTCHA, SMTP and the faked 30-minute wait. |
| 9, 10 | Security and assumptions cover scrypt, lockout, sessions, idle timeout, revocation, Google, reCAPTCHA, approval and soft delete. |
| 11 | Adds the Redis-backed limiter, the HIBP check, SMTP delivery and SSO beyond Google. |
| 12, 13 | The stakeholder paragraph names account approval. The AI log gains one phase 8 entry with the prompt, a table of 8A to 8G and their logs, and the dependency count. |

## Evidence

- `npm test` → backend 11 suites / 156 tests, frontend 10 files / 58 tests, exit 0.
- `npm run build` → 147 modules in 368 ms.
- `npm run lint` → exit 0 at `--max-warnings=0`; `npm run format:check` → clean.
- `npm run db:reset -w backend` → `orders 14, managements 6, users 8, notifications 12`.
- The README curl block, run under Git Bash against the live API:

```text
token: 357 chars, refresh: 301 chars, expiresIn: 900
3 pending rows, first: PO-000008
created order 15: Pending
In Progress
delete success: true
restore success: true
refresh rotated to 301 chars
pending account: HTTP body code=ACCOUNT_PENDING
```

- `npm view <pkg> version` for all 33 direct packages plus the two fontsource packages on 2026-12-15:
  every pin is current except `sweetalert2` (11.26.28 published, lockfile still 11.26.27). The README
  says so instead of claiming every pin is current.
- Not re-run in this session: `npm run test:e2e`, the three `verify:*` scripts and Lighthouse. They
  need the API, a preview build and a browser, were green in 8F, and no code changed here.

## Copy review

`antislop-copywriting`: no em dashes, en dashes or ` -- ` in the file (checked with a script), no
"Key Takeaways" or "Final Thoughts" section, no invented number. Every test count, seed count and
module count above came from a command run in this session. Where a claim depends on owner
credentials (Google, reCAPTCHA, SMTP), the text says the code reads it from env and that the step is
the owner's.

`antislop-human`: the README is documentation, so the UI checklist does not apply. The sections it
links to (axe, reduced motion, contrast, 320px) are the ones the code already meets.

## Known limits

- Google sign-in, the reCAPTCHA widget and SMTP delivery remain unexercised without owner keys. The
  README documents them as steps, not as verified features.
- The curl flow is POSIX shell. It was run under Git Bash here; PowerShell users still need the
  PowerShell form.
- The README's test counts are a snapshot. A later phase must update them with the phase row.

## Human changes after this session

None yet. The export is supplied by the user after the session.
