# Phase 8A: auth backend, mail, notifications

Saved 2026-12-15.

## Prompt received

```text
Read AGENTS.md, docs/spec/00-overview.md, docs/spec/<phase file> and docs/PROGRESS.md.
Load only the skills listed for this phase in AGENTS.md. Continue work on this phase only.
Verify package versions with npm view. Use targeted edits and tail test output.
Finish by updating PROGRESS.md and the traceability file, saving this prompt to docs/ai-log/phase-N.md, and committing. Then stop. Ask only for essential missing information before coding.
```

`AGENTS.md` and the session table in `docs/spec/08-auth-admin-polish.md` place 8A on backend
sections 3.1–3.5 and 3.8 (mail, notifications), migrations and the bootstrap admin. The one skill
listed for 8A, `antislop-code`, was loaded. No frontend file was changed, except Prettier touching
one view whose working tree already carried the user's copy edit.

## What was built

| Section | Files | Behaviour |
|---|---|---|
| 3.1 Data model | `migrations/004_auth_users.sql`, `docs/schema.sql` | `users`, `sessions`, `password_resets`, `user_audit`, `notifications`; `production_orders.deleted_at` plus a partial live index; `refresh_tokens` dropped. Indexes on status/created, role, user/revoked and family. |
| 3.2 Registration and approval | `services/authService.js`, `controllers/authController.js`, `repositories/userRepository.js`, `services/notificationService.js` | `POST /api/auth/register` always returns the same `202`; honeypot is silent; pending user, admin notification and bootstrap email; status codes `ACCOUNT_PENDING` (with 10-minute pending token), `ACCOUNT_REJECTED` (reason), `ACCOUNT_SUSPENDED`; `GET /api/auth/status`. |
| 3.3 Passwords, limits, reCAPTCHA | `services/passwordService.js`, `middleware/rateLimiter.js`, `infrastructure/rateLimitStore.js`, `infrastructure/loginThrottle.js`, `services/recaptchaService.js`, `shared/commonPasswords.js` | scrypt N=2^17 r=8 p=1, NFKC, 10–128, common-list and email-local-part rejection, dummy hash for unknown emails; login 5/15 min per account+IP and 20 per IP with progressive lockout; register 5/h per IP; forgot 3/h per email and 10/h per IP; reset 10/h per IP; `429` with `Retry-After`; reCAPTCHA v3 score, action and hostname checks through the circuit breaker. |
| 3.4 Google sign-in | `services/googleAuthService.js`, `services/authService.js` | ID token verified with `google-auth-library`, nonce compared, `email_verified` required; known user session or status code; unknown email returns a single-use 10-minute `signupTicket`, completed into a pending verified user; linking an unverified local account clears its password and revokes sessions. |
| 3.5 Forgot and reset | `services/authService.js`, `repositories/passwordResetRepository.js`, `services/mailService.js` | Uniform `202`; 32 random bytes, hash stored, 30 minutes, single use; reset applies the policy, revokes every session and emails a notice; replay and expiry return `RESET_INVALID`. |
| 3.8 Mail and notifications | `services/mailService.js`, `repositories/notificationRepository.js`, `services/notificationService.js`, `controllers/notificationController.js`, `routes/apiRoutes.js` | Nodemailer with plain text plus minimal HTML, file outbox without SMTP; notification list with paging and unread filter, read, read-all, soft delete and restore, per-user isolation; event subscribers create rows for order create/update/delete, DLQ failure, health degradation, registration and approval, and publish `notification.created`. |
| Bootstrap | `config/seed.js` | The configured admin is created once, approved, with a password only when `ADMIN_BOOTSTRAP_PASSWORD` is set. No generated secret is printed. |

## Evidence

```text
$ cd backend && npm test
Test Suites: 7 passed, 7 total
Tests:       112 passed, 112 total
Time:        25.5 s

$ cd frontend && npm test
Test Files  2 passed (2)
     Tests  16 passed (16)

$ npm run lint            exit 0 (eslint . --max-warnings=0)
$ npm run format:check    All matched files use Prettier code style
$ npm run build           113 modules transformed, built in 603 ms
$ npm view nodemailer version            10.6.7
$ npm view google-auth-library version   11.4.1
$ npm view zod version                   4.6.7
```

New tests: `auth.test.js` 19, `googleAndRecaptcha.test.js` 10, `notifications.test.js` 4. The
earlier 79 tests still pass; the security suite now seeds database users with `tests/helpers/users.js`
and clears `sessions` instead of `refresh_tokens`.

## Decisions and trade-offs

- **scrypt over argon2.** OWASP's scrypt minimum needs no native build and no dependency; argon2
  would add a Windows build step for an equal-or-better hash. Node's 32 MiB default `maxmem` is too
  low for N=2^17, so it is raised explicitly.
- **`sessions` replaces `refresh_tokens`.** The new row carries the hashed token, a family id and
  `last_activity_at`, which 8B needs for the idle timeout. Replay revokes the family and keeps the
  existing "every session for this user was revoked" contract.
- **reCAPTCHA v3.** The manual allows v3 siteverify or Enterprise. v3 needs only a key pair the owner
  can create; Enterprise needs a Google Cloud billing project that does not exist yet.
- **No secret in the log.** The bootstrap admin has no password unless one is configured, because
  printing a generated password would break the phase's "no secrets in logs" rule. The owner signs
  in with Google once `GOOGLE_CLIENT_ID` is set.
- **Mail outbox.** Without SMTP, `.eml` files land in `backend/.mail-outbox/` (ignored). That is what
  the tests read, so no test depends on a real mailbox.
- **Session revocation on password reset** is immediate and covers the session that asked for the
  reset. The reset itself has no CSRF surface because it carries a single-use token, not a cookie.

## Deferred to 8B or later

- `/api/auth/token` and `/auth/token/refresh` for curl, and the 30-minute idle timeout.
- Order delete/restore and the `sort=field:dir` whitelist.
- Admin user CRUD, approval/rejection mail, last-admin protection and `user_audit` writes.
- Demo-user seeding from `SEED_DEMO_USERS`/`DEMO_PASSWORD`; the env keys exist but nothing seeds yet.
- Frontend auth screens, Awaiting Confirmation page and the reCAPTCHA widget.

## What the human changed

2026-12-15: the human supplied the phase prompt and the Phase 8 spec, and already had uncommitted
edits in `AGENTS.md` and three frontend views. Those files were left as found; Prettier normalised
`ManagementsView.vue` while keeping the human's copy change. The user supplies the final output
export.
