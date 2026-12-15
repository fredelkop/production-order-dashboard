import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/config/db.js';
import env from '../src/config/env.js';
import { ensureBootstrapAdmin } from '../src/config/seed.js';
import { loginLocked, recordLoginFailure } from '../src/infrastructure/rateLimitStore.js';
import * as userRepository from '../src/repositories/userRepository.js';
import { hashPassword, verifyPassword } from '../src/services/passwordService.js';
import {
  cookieHeader,
  cookiesOf,
  readLastMail,
  resetWorld,
  seedTestUsers,
  TEST_ACCOUNTS,
  uniqueEmail,
} from './helpers/users.js';

const app = createApp();
seedTestUsers();

beforeEach(resetWorld);

const PASSWORD = 'StrongPassphrase1';

function makeUser(overrides = {}) {
  return userRepository.insert({
    id: `usr_${Math.random().toString(16).slice(2)}`,
    email: uniqueEmail('member'),
    name: 'Test Member',
    passwordHash: hashPassword(PASSWORD),
    role: 'Shop Floor Operator',
    status: 'approved',
    emailVerifiedAt: new Date().toISOString(),
    ...overrides,
  });
}

function register(overrides = {}) {
  return request(app)
    .post('/api/auth/register')
    .send({
      name: 'Nur Izzati',
      email: uniqueEmail('applicant'),
      password: PASSWORD,
      requestedRole: 'Shop Floor Operator',
      ...overrides,
    });
}

function login(email, password) {
  return request(app).post('/api/auth/login').send({ email, password });
}

describe('registration', () => {
  it('returns the same 202 body whether or not the email exists', async () => {
    const email = uniqueEmail('uniform');
    const first = await register({ email }).expect(202);
    const second = await register({ email }).expect(202);

    expect(first.body).toEqual({ success: true, data: { status: 'pending' } });
    expect(second.body).toEqual(first.body);
    expect(
      getDb().prepare('SELECT COUNT(*) AS total FROM users WHERE email = ?').get(email).total,
    ).toBe(1);
  });

  it('creates a pending applicant, notifies admins and emails the bootstrap admin', async () => {
    const email = uniqueEmail('pending');
    await register({ email, requestedRole: 'Production Manager' }).expect(202);

    const user = userRepository.findByEmail(email);
    expect(user).toMatchObject({
      status: 'pending',
      role: 'Production Manager',
      requested_role: 'Production Manager',
    });
    expect(user.email_verified_at).toBeNull();

    const notification = getDb()
      .prepare(
        "SELECT title, body FROM notifications WHERE user_id = 'usr-admin' AND type = 'account'",
      )
      .get();
    expect(notification.title).toMatch(/waiting for approval/);
    expect(notification.body).toContain(email);

    const mail = readLastMail();
    expect(mail).toMatch(new RegExp(`To: ${env.bootstrap.email}`));
    expect(mail).toContain(email);
  });

  it('silently ignores a filled honeypot', async () => {
    const email = uniqueEmail('bot');
    await register({ email, website: 'https://spam.example' }).expect(202);
    expect(userRepository.findByEmail(email)).toBeUndefined();

    await register({ email: uniqueEmail('bot2'), website: 'spam' }).expect(202);
  });

  it('rejects a password on the common list', async () => {
    const response = await register({ password: 'qwertyuiop' }).expect(400);
    expect(response.body.errors[0].field).toBe('password');
    expect(response.body.message).toMatch(/commonly used/);
  });

  it('rejects a password that contains the email name', async () => {
    const email = 'manufacturing.line@example.com';
    const response = await register({ email, password: 'manufacturing.line.99' }).expect(400);
    expect(response.body.message).toMatch(/email address/);
  });

  it('rejects a short password and an Admin role', async () => {
    await register({ password: 'short' }).expect(400);
    await register({ requestedRole: 'Admin' }).expect(400);
  });

  it('allows only the two requestable roles', async () => {
    await register({ requestedRole: 'Shop Floor Operator' }).expect(202);
    await register({ requestedRole: 'Production Manager' }).expect(202);
  });
});

describe('login by account status', () => {
  it('returns ACCOUNT_PENDING with a pending token and exposes status', async () => {
    const email = uniqueEmail('awaiting');
    await register({ email }).expect(202);

    const response = await login(email, PASSWORD).expect(403);
    expect(response.body.code).toBe('ACCOUNT_PENDING');
    expect(response.body.data.pendingToken).toEqual(expect.any(String));

    const status = await request(app)
      .get('/api/auth/status')
      .set('Authorization', `Bearer ${response.body.data.pendingToken}`)
      .expect(200);
    expect(status.body.data).toMatchObject({
      status: 'pending',
      role: 'Shop Floor Operator',
    });
  });

  it('returns ACCOUNT_REJECTED with the reason', async () => {
    const user = makeUser({ status: 'rejected', statusReason: 'Duplicate request' });
    const response = await login(user.email, PASSWORD).expect(403);
    expect(response.body.code).toBe('ACCOUNT_REJECTED');
    expect(response.body.data.reason).toBe('Duplicate request');
  });

  it('returns ACCOUNT_SUSPENDED', async () => {
    const user = makeUser({ status: 'suspended' });
    const response = await login(user.email, PASSWORD).expect(403);
    expect(response.body.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('signs an approved user in and stores the session', async () => {
    const user = makeUser();
    const response = await login(user.email, PASSWORD).expect(200);

    expect(response.body.data.user).toMatchObject({ id: user.id, role: 'Shop Floor Operator' });
    const session = getDb().prepare('SELECT user_id FROM sessions WHERE user_id = ?').get(user.id);
    expect(session).toBeDefined();
  });

  it('keeps the error generic for unknown emails and wrong passwords', async () => {
    const unknown = await login(uniqueEmail('missing'), PASSWORD).expect(401);
    expect(unknown.body.message).toBe('Email or password is incorrect');

    const user = makeUser();
    const wrong = await login(user.email, 'WrongPassphrase1').expect(401);
    expect(wrong.body.message).toBe('Email or password is incorrect');
  });
});

describe('login rate limiting', () => {
  it('returns 429 with Retry-After after five failures', async () => {
    const email = uniqueEmail('throttle');
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await login(email, 'WrongPassphrase1').expect(401);
    }

    const limited = await login(email, 'WrongPassphrase1').expect(429);
    expect(limited.headers['retry-after']).toEqual(expect.any(String));
    expect(limited.body.message).toMatch(/Too many requests/);
  });

  it('locks progressively and expires on the server clock', () => {
    const key = `unit-${uniqueEmail('lock')}`;
    const windowMs = 900_000;
    const start = 1_700_000_000_000;

    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(recordLoginFailure(key, 5, windowMs, start)).toBe(0);
    }
    expect(recordLoginFailure(key, 5, windowMs, start)).toBeGreaterThan(0);
    expect(loginLocked(key, start + 1)).toBeGreaterThan(0);
    expect(loginLocked(key, start + windowMs)).toBe(0);

    const second = start + windowMs + 1;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      recordLoginFailure(key, 5, windowMs, second);
    }
    expect(loginLocked(key, second + windowMs)).toBeGreaterThan(0);
  });
});

describe('forgot and reset password', () => {
  function tokenFromMail() {
    const mail = readLastMail();
    const match = /reset-password\?token=([A-Za-z0-9_-]+)/.exec(mail ?? '');
    return match?.[1];
  }

  it('answers the same way for known and unknown emails', async () => {
    const user = makeUser();
    const known = await request(app)
      .post('/api/auth/forgot')
      .send({ email: user.email })
      .expect(202);
    const unknown = await request(app)
      .post('/api/auth/forgot')
      .send({ email: uniqueEmail('nobody') })
      .expect(202);

    expect(unknown.body).toEqual(known.body);
    expect(known.body).toEqual({ success: true, data: { sent: true } });
    expect(readLastMail()).toContain(user.email);
  });

  it('resets the password once, revokes sessions and emails a notice', async () => {
    const user = makeUser();
    const session = await login(user.email, PASSWORD).expect(200);

    await request(app).post('/api/auth/forgot').send({ email: user.email }).expect(202);
    const token = tokenFromMail();
    expect(token).toEqual(expect.any(String));

    const reset = await request(app)
      .post('/api/auth/reset')
      .send({ token, password: 'An0therStrongPass' })
      .expect(200);
    expect(reset.body.data.reset).toBe(true);

    await login(user.email, 'An0therStrongPass').expect(200);
    await login(user.email, PASSWORD).expect(401);

    const replay = await request(app)
      .post('/api/auth/reset')
      .send({ token, password: 'YetAnotherPass99' })
      .expect(400);
    expect(replay.body.code).toBe('RESET_INVALID');

    const refresh = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(cookiesOf(session)))
      .set('X-CSRF-Token', session.body.data.csrfToken)
      .expect(401);
    expect(refresh.status).toBe(401);
    expect(readLastMail()).toContain('Password changed');
  });

  it('rejects an expired token and a weak replacement password', async () => {
    const user = makeUser();
    await request(app).post('/api/auth/forgot').send({ email: user.email }).expect(202);
    const token = tokenFromMail();

    await request(app).post('/api/auth/reset').send({ token, password: 'qwertyuiop' }).expect(400);

    getDb()
      .prepare('UPDATE password_resets SET expires_at = ? WHERE used_at IS NULL')
      .run('2000-01-01T00:00:00.000Z');

    const expired = await request(app)
      .post('/api/auth/reset')
      .send({ token, password: 'An0therStrongPass' })
      .expect(400);
    expect(expired.body.code).toBe('RESET_INVALID');
  });
});

describe('bootstrap administrator', () => {
  it('creates the configured admin once and allows a password login', async () => {
    const original = { ...env.bootstrap };
    env.bootstrap.email = uniqueEmail('bootstrap');
    env.bootstrap.password = 'Bootstrap123!';
    try {
      ensureBootstrapAdmin();
      ensureBootstrapAdmin();

      const user = userRepository.findByEmail(env.bootstrap.email);
      expect(user).toMatchObject({ role: 'Admin', status: 'approved' });
      expect(verifyPassword(env.bootstrap.password, user.password_hash)).toBe(true);
      expect(
        getDb()
          .prepare('SELECT COUNT(*) AS total FROM users WHERE email = ?')
          .get(env.bootstrap.email).total,
      ).toBe(1);

      await login(env.bootstrap.email, env.bootstrap.password).expect(200);
    } finally {
      env.bootstrap.email = original.email;
      env.bootstrap.password = original.password;
    }
  });
});

describe('test account fixture', () => {
  it('can sign in as each role', async () => {
    for (const account of Object.values(TEST_ACCOUNTS)) {
      await login(account.email, account.password).expect(200);
    }
  });
});
