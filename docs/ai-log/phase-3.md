# Phase 3 — prompt and usage

Saved 2026-12-15.

## Prompt (verbatim)

> Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
> Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
> Verify package versions with npm view. Use targeted edits and tail test output.
> Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.

The phase was not named in the prompt. `docs/PROGRESS.md` ended with "Next: Phase 3
(`docs/spec/03-backend-tests.md`)", so phase 3 was used, with the `antislop-code` skill it lists.

## What the AI did

`orders.test.js` gained the cases the spec lists and phase 2 had not covered: clone (201 with a new id
and code, 404 for a missing id), `Idempotency-Key` replay (same id, `Idempotent-Replay: true`, one row),
default sort by priority with a due-date tie-break, `status` and `q` filters, pagination meta, and a
stale `version` 409 whose body carries the latest record.

`securityAndResilience.test.js` (new) covers: 401 without a token and on a tampered token; login success,
wrong password and missing password; refresh rotation; replay detection that revokes the session family;
missing and mismatched CSRF; missing refresh cookie; logout revocation; RBAC for orders, managements and
the DLQ; an Operator's illegal Pending to Completed move; managements CRUD with duplicate code 409;
DLQ list, retry, purge and 404s; health shape; single-use SSE ticket (real loopback `fetch`, aborted after
the headers); long-poll with `timeoutMs=0`; `AUTH_ENABLED=false` bypass; and 429 with `Retry-After`.

`chaos.test.js` (new) uses modern fake timers: a transient worker failure retries with backoff and
succeeds, a permanent failure lands in `dead_letters` with `attempts = MAX_RETRIES + 1` and does not
crash, the breaker opens at the threshold, refuses while open, half-opens and recovers, reopens when the
half-open trial fails, and a full queue surfaces as 429 on DLQ retry.

Versions checked with `npm view` on 2026-12-15: jest 30.5.2, supertest 7.3.2, express-rate-limit 8.7.6 —
all already pinned, no dependency change.

## Evidence

```
cd backend && npm test
Test Suites: 4 passed, 4 total
Tests:       78 passed, 78 total

npm run lint            (root and backend)  exit 0, no output
```

## Human change

2026-12-15 — human confirmed "Phase 3 is done" with `/export`; no code or copy edits requested. The
output above was accepted as-is; commits `0528b26` (P1/P2 suites, 78 tests) and `d1c95a5` (progress hash)
stand. The user supplies the final output export.
