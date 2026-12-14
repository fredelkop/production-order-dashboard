# Phase 1 — Plan and scaffold

Skills: none required (`find-skills` only if unsure).

## Do
1. Use plan mode first. Produce `docs/PLAN.md` (stack, module map, tier order, risks) and fill `docs/REQUIREMENTS-TRACEABILITY.md` so every Task.txt line and every spec rule maps to a file and a test (status: planned).
2. Verify the workspace is `production-order-dashboard/`. Run `git init` if needed.
3. Root `package.json` (npm workspaces or plain scripts): `setup` (install both), `dev` (run both), `test`, `build`, `lint`. SemVer, `engines`.
4. `backend/package.json` and `frontend/package.json`. Pin versions after `npm view <pkg> version`. Backend: express, better-sqlite3, jsonwebtoken, cookie-parser, cors, helmet, express-rate-limit or custom limiter (justify), zod or equivalent (justify), jest, supertest. Frontend: vue, pinia, vue-router, axios (or fetch; justify), sweetalert2, vite, vitest, @vue/test-utils, jsdom.
5. `.gitignore` (node_modules, .env, *.sqlite, *.sqlite-wal, *.sqlite-shm, dist), `.env.example` (PORT, NODE_ENV, DB_PATH, JWT secrets, AUTH_ENABLED, CORS_ORIGINS, TZ settings), ESLint and Prettier configs, `.github/workflows/ci.yml` (install, audit, lint, backend test, frontend test, build).
6. Create the empty folder skeleton from `00-overview.md` section 5.
7. Create `docs/ai-log/` and save this phase's prompt as `phase-1.md`.

## Exit criteria
- `npm run setup` works on a clean clone. Lint passes on the skeleton. `docs/PLAN.md` and traceability file exist.
- Update `docs/PROGRESS.md`, commit.
