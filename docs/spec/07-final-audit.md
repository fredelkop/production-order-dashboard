# Phase 7 — Final audit (clean session, nothing else loaded)

Give this session only `Task.txt` (copy at `docs/Task.txt`), `docs/REQUIREMENTS-TRACEABILITY.md` and the repo.

## Do
1. Audit every line of Task.txt. For each, cite file path and test or command evidence. List anything missing or weak.
2. Check every evaluation criterion: code quality, functionality, scalability, testing, documentation, leadership and ownership, bonus.
3. Clean-clone test: clone into a fresh folder, run `npm run setup && npm run test && npm run build && npm run dev`, then walk the demo flow.
4. Confirm: no `node_modules`, `.env`, or `*.sqlite*` committed; lockfiles present; `.env.example` complete; `docs/schema.sql` present; README has the "AI Usage Log" section; no TODO or stub strings (`grep -rniE "TODO|FIXME|not implemented"`).
5. Fix gaps, re-run checks, update traceability to "verified", commit. Report remaining risks honestly.
