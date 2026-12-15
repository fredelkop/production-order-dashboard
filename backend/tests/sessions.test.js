import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/config/db.js';
import env from '../src/config/env.js';
import * as userRepository from '../src/repositories/userRepository.js';
import { hashPassword } from '../src/services/passwordService.js';
import { resetWorld, seedTestUsers, TEST_ACCOUNTS, uniqueEmail } from './helpers/users.js';

env.mesFailureRate = 0;
const app = createApp();
seedTestUsers();

beforeEach(resetWorld);

const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const MINUTE = 60_000;

function tokenLogin(email, password) {
  return request(app).post('/api/auth/token').send({ email, password });
}

async function tokenFor(account = TEST_ACCOUNTS.admin) {
  const response = await tokenLogin(account.email, account.password).expect(200);
  return response.body.data;
}

function sessionRow(userId) {
  return getDb()
    .prepare(
      'SELECT id, last_activity_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC, id DESC',
    )
    .get(userId);
}

function ageSession(sessionId, minutes) {
  getDb()
    .prepare('UPDATE sessions SET last_activity_at = ? WHERE id = ?')
    .run(new Date(Date.now() - minutes * MINUTE).toISOString(), sessionId);
}

function makeUser(overrides = {}) {
  return userRepository.insert({
    id: `usr_${Math.random().toString(16).slice(2)}`,
    email: uniqueEmail('session'),
    name: 'Session Member',
    passwordHash: hashPassword('StrongPassphrase1'),
    role: 'Shop Floor Operator',
    status: 'approved',
    emailVerifiedAt: new Date().toISOString(),
    ...overrides,
  });
}

describe('POST /api/auth/token (curl access)', () => {
  it('returns the token pair in the body and sets no cookie', async () => {
    const response = await tokenLogin(
      TEST_ACCOUNTS.manager.email,
      TEST_ACCOUNTS.manager.password,
    ).expect(200);

    expect(response.body.data).toMatchObject({
      accessToken: expect.any(String),
      refreshToken: expect.any(String),
      expiresIn: 900,
      user: { role: 'Production Manager' },
    });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('uses the same lockout budget as the browser login', async () => {
    const user = makeUser();

    for (let attempt = 1; attempt < env.rateLimits.loginAccount; attempt += 1) {
      await tokenLogin(user.email, 'WrongPassphrase1').expect(401);
    }

    const blocked = await tokenLogin(user.email, 'WrongPassphrase1').expect(429);
    expect(blocked.headers['retry-after']).toEqual(expect.any(String));
    expect(blocked.body.message).toMatch(/Too many requests/);
  });

  it.each([
    ['pending', 'ACCOUNT_PENDING'],
    ['rejected', 'ACCOUNT_REJECTED'],
    ['suspended', 'ACCOUNT_SUSPENDED'],
  ])('refuses a %s account with %s', async (status, code) => {
    const user = makeUser({ status, statusReason: 'Not eligible' });

    const response = await tokenLogin(user.email, 'StrongPassphrase1').expect(403);
    expect(response.body.code).toBe(code);
  });
});

describe('POST /api/auth/token/refresh', () => {
  it('rotates the pair and refuses the replayed refresh token', async () => {
    const first = await tokenFor();
    const rotated = await request(app)
      .post('/api/auth/token/refresh')
      .send({ refreshToken: first.refreshToken })
      .expect(200);

    expect(rotated.body.data.accessToken).toEqual(expect.any(String));
    expect(rotated.body.data.refreshToken).not.toBe(first.refreshToken);

    await request(app)
      .post('/api/auth/token/refresh')
      .send({ refreshToken: first.refreshToken })
      .expect(401);

    await request(app).get('/api/orders').set(bearer(rotated.body.data.accessToken)).expect(200);
  });
});

describe('session idle timeout', () => {
  it('refuses an expired access token after 30 idle minutes', async () => {
    const session = await tokenFor();
    ageSession(sessionRow(TEST_ACCOUNTS.admin.id).id, 31);

    const response = await request(app)
      .get('/api/orders')
      .set(bearer(session.accessToken))
      .expect(401);

    expect(response.body.code).toBe('SESSION_IDLE_TIMEOUT');
    expect(response.body.message).toMatch(/30 minutes of inactivity/);
  });

  it('refuses a refresh once the session is idle', async () => {
    const session = await tokenFor();
    ageSession(sessionRow(TEST_ACCOUNTS.admin.id).id, 31);

    const response = await request(app)
      .post('/api/auth/token/refresh')
      .send({ refreshToken: session.refreshToken })
      .expect(401);

    expect(response.body.code).toBe('SESSION_IDLE_TIMEOUT');
  });

  it('resets the window when an authenticated request arrives', async () => {
    const session = await tokenFor();
    ageSession(sessionRow(TEST_ACCOUNTS.admin.id).id, 20);

    await request(app).get('/api/orders').set(bearer(session.accessToken)).expect(200);

    const idleMinutes =
      (Date.now() - Date.parse(sessionRow(TEST_ACCOUNTS.admin.id).last_activity_at)) / MINUTE;
    expect(idleMinutes).toBeLessThan(1);
  });

  it('does not count notification polling or event polling as activity', async () => {
    const session = await tokenFor();
    const sessionId = sessionRow(TEST_ACCOUNTS.admin.id).id;
    const idleAt = new Date(Date.now() - 5 * MINUTE).toISOString();
    getDb().prepare('UPDATE sessions SET last_activity_at = ? WHERE id = ?').run(idleAt, sessionId);

    await request(app).get('/api/notifications').set(bearer(session.accessToken)).expect(200);
    await request(app)
      .get('/api/events/poll')
      .query({ since: 0, timeoutMs: 0 })
      .set(bearer(session.accessToken))
      .expect(200);

    expect(sessionRow(TEST_ACCOUNTS.admin.id).last_activity_at).toBe(idleAt);
  });

  it('writes at most one activity update per minute', async () => {
    const session = await tokenFor();
    const sessionId = sessionRow(TEST_ACCOUNTS.admin.id).id;
    const recent = new Date(Date.now() - 10_000).toISOString();
    getDb().prepare('UPDATE sessions SET last_activity_at = ? WHERE id = ?').run(recent, sessionId);

    await request(app).get('/api/orders').set(bearer(session.accessToken)).expect(200);

    expect(sessionRow(TEST_ACCOUNTS.admin.id).last_activity_at).toBe(recent);
  });
});

describe('instant revocation', () => {
  it('cuts access the moment an account is suspended or deleted', async () => {
    const user = makeUser();
    const session = await request(app)
      .post('/api/auth/token')
      .send({ email: user.email, password: 'StrongPassphrase1' })
      .expect(200);

    await request(app).get('/api/orders').set(bearer(session.body.data.accessToken)).expect(200);

    userRepository.setStatus(user.id, { status: 'suspended', reason: 'Under review' });
    const suspended = await request(app)
      .get('/api/orders')
      .set(bearer(session.body.data.accessToken))
      .expect(403);
    expect(suspended.body.code).toBe('ACCOUNT_SUSPENDED');

    getDb().prepare('DELETE FROM users WHERE id = ?').run(user.id);
    const deleted = await request(app)
      .get('/api/orders')
      .set(bearer(session.body.data.accessToken))
      .expect(401);
    expect(deleted.body.code).toBe('ACCOUNT_MISSING');
  });
});
