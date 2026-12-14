# Phase 6: README and AI Usage Log

Saved 2026-12-15.

## Prompt received

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

The placeholder was resolved from `docs/PROGRESS.md` ("Next: Phase 6"), so `docs/spec/06-docs-readme.md`
was used, with the two skills it lists: `antislop-copywriting` and `antislop-human`. The antislop core
was read as the parent of those two skills. No antislop mode was saved on this machine, so the copy
rules were applied while writing and the text was self-audited before delivery.

## What was built

No product code changed. Phase 6 wrote the evaluator-facing documents.

| File | Change |
|---|---|
| `README.md` | New. The 13 sections the phase spec requires, in order: overview and live URL, quick start, features by tier and API reference, architecture, technical choices, scalability, microservices, testing strategy, security, assumptions, deferred, stakeholder paragraph and AI Usage Log |
| `docs/ai-log/phase-6.md` | New. This log |
| `docs/PROGRESS.md` | Phase 6 row, decisions, known issues and the next phase |
| `docs/REQUIREMENTS-TRACEABILITY.md` | T14 to T22, T24, T26 and T29 updated with phase 6 evidence |

README decisions:

- The live URL section says not deployed, with the reason: SQLite needs a persistent volume and no
  deployment target or credentials were supplied. The deployment path is in Deferred / Roadmap.
- `.env` is documented at `backend/.env`, not the repo root, because npm runs each workspace in its
  own directory and the API loads `.env` from its cwd. The defaults work with no file.
- The curl demo reads JSON with a Node one-liner instead of `jq`. Node is already a prerequisite;
  `jq` is not installed on this machine. The README says `jq` can be substituted.
- Every dependency has a row in the tech table with the alternative rejected, including the
  dev-only `playwright-core` and `axe-core` and the `@fontsource` files copied into `public/fonts`.
- All 13 sections keep the phase order, and every link is relative to the repository.

## Evidence

Package versions were re-checked on 2026-12-15 with `npm view <pkg> version`. All 30 direct
dependencies were current, including express 5.3.0, better-sqlite3 13.2.0, vue 3.5.47, vite 8.4.3,
jest 30.5.2, vitest 5.1.2 and playwright-core 1.66.0.

The README commands were run as written from the repository root:

```text
$ npm run setup
154 packages are looking for funding
21 moderate severity vulnerabilities (dev-only transitive, unchanged; npm audit --audit-level=high exits 0)

$ npm test
Test Suites: 4 passed, 4 total
Tests:       79 passed, 79 total
Test Files  2 passed (2)
     Tests  16 passed (16)

$ npm run lint
eslint . --max-warnings=0        (exit 0)

$ npm run build
113 modules transformed.
dist/assets/index-Be7PDjWs.js  204.71 kB | gzip: 76.56 kB
built in 178ms

$ npm run format:check
All matched files use Prettier code style!
```

`cp .env.example backend/.env` was run before `npm run dev`; the file was removed after the check.
`npm run dev` served the API on 3001 and the SPA on 5173, both with HTTP 200. The API was also
started with no `.env` and answered `/api/health` with the documented defaults.

The curl demo ran against that server and produced:

```text
{
  "id": 14,
  "order_code": "PO-000013",
  "product_name": "Demo Aluminum Bracket",
  "quantity": 24,
  "status": "Pending",
  "due_date": "2030-06-30",
  "priority_score": 1,
  "priority_tier": "Normal",
  "version": 1
}
{
  "id": 14,
  "order_code": "PO-000013",
  "product_name": "Demo Aluminum Bracket",
  "quantity": 24,
  "status": "In Progress",
  "due_date": "2030-06-30",
  "priority_score": 1,
  "priority_tier": "Normal",
  "version": 2
}
```

The `AUTH_ENABLED=false` shortcut was run on a restarted API with no token:

```text
{"success":true,"data":{"id":15,"order_code":"PO-000014","product_name":"No-auth demo","quantity":5,"status":"Pending","due_date":"2030-06-30","priority_score":1,"priority_tier":"Normal","version":1}}
```

Both demo orders were created in the git-ignored development database and can be deleted.

Final checks: every README link resolves, the file contains no em dash or en dash, and Prettier
accepts it.

## What the human changed

2026-12-15: the human supplied the phase-6 prompt and confirmed the phase approach. No source or
copy edits were requested during the phase. The user supplies the final output export.

## Not done

- No deployment and no live URL. The README says so and lists the smallest next step.
- No new browser run. The phase reuses the phase 5 evidence (7 axe scans, 0 serious or critical,
  Lighthouse 100/100/100, throttled CLS 0.000) and does not restate it as a new measurement.
- No coverage percentage, because coverage is not enforced.
