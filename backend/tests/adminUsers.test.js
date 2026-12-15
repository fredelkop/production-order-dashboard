import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/config/db.js';
import env from '../src/config/env.js';
import * as userRepository from '../src/repositories/userRepository.js';
import { hashPassword } from '../src/services/passwordService.js';
import {
  mailFiles,
  readLastMail,
  resetWorld,
  seedTestUsers,
  TEST_ACCOUNTS,
  uniqueEmail,
} from './helpers/users.js';

const app = createApp();
seedTestUsers();

const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const PASSWORD = 'StrongPassphrase1';

let adminToken;
let managerToken;

async function tokenLogin(email, password) {
  const response = await request(app).post('/api/auth/token').send({ email, password }).expect(200);
  return response.body.data.accessToken;
}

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

beforeAll(async () => {
  adminToken = await tokenLogin(TEST_ACCOUNTS.admin.email, TEST_ACCOUNTS.admin.password);
  managerToken = await tokenLogin(TEST_ACCOUNTS.manager.email, TEST_ACCOUNTS.manager.password);
});

beforeEach(resetWorld);

describe('users admin authorisation', () => {
  it('is Admin only', async () => {
    await request(app).get('/api/admin/users').set(bearer(managerToken)).expect(403);
    await request(app).post('/api/admin/users').set(bearer(managerToken)).send({}).expect(403);
    await request(app)
      .patch('/api/admin/users/usr-manager')
      .set(bearer(managerToken))
      .send({ name: 'Nope' })
      .expect(403);
    await request(app)
      .delete('/api/admin/users/usr-operator')
      .set(bearer(managerToken))
      .expect(403);
  });

  it('rejects a request without a token', async () => {
    await request(app).get('/api/admin/users').expect(401);
  });
});

describe('users admin list', () => {
  it('paginates, filters by status and role, and never returns a password hash', async () => {
    makeUser({ status: 'pending', role: 'Production Manager' });
    makeUser({ status: 'pending' });

    const all = await request(app)
      .get('/api/admin/users?limit=100')
      .set(bearer(adminToken))
      .expect(200);
    expect(all.body.meta.total).toBeGreaterThanOrEqual(5);
    expect(JSON.stringify(all.body.data)).not.toContain('password_hash');

    const pending = await request(app)
      .get('/api/admin/users?status=pending&limit=100')
      .set(bearer(adminToken))
      .expect(200);
    expect(pending.body.data).toHaveLength(2);
    expect(pending.body.data.every((user) => user.status === 'pending')).toBe(true);

    const managers = await request(app)
      .get('/api/admin/users?role=Production%20Manager')
      .set(bearer(adminToken))
      .expect(200);
    expect(managers.body.data.every((user) => user.role === 'Production Manager')).toBe(true);
  });

  it('searches by name or email and sorts on a whitelisted column', async () => {
    makeUser({ name: 'Zulia Kartika', email: uniqueEmail('zulia') });
    makeUser({ name: 'Aiman Hakim', email: uniqueEmail('aiman') });

    const found = await request(app)
      .get('/api/admin/users?q=zulia')
      .set(bearer(adminToken))
      .expect(200);
    expect(found.body.data).toHaveLength(1);
    expect(found.body.data[0].name).toBe('Zulia Kartika');

    const sorted = await request(app)
      .get('/api/admin/users?sort=name:asc&limit=100')
      .set(bearer(adminToken))
      .expect(200);
    const names = sorted.body.data.map((user) => user.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en-MY')));

    await request(app)
      .get('/api/admin/users?sort=name:desc; DROP TABLE users')
      .set(bearer(adminToken))
      .expect(400);
  });

  it('returns the audit trail in the detail record', async () => {
    const user = makeUser();
    await request(app)
      .patch(`/api/admin/users/${user.id}`)
      .set(bearer(adminToken))
      .send({ role: 'Production Manager', version: user.version })
      .expect(200);

    const response = await request(app)
      .get(`/api/admin/users/${user.id}`)
      .set(bearer(adminToken))
      .expect(200);
    expect(response.body.data.role).toBe('Production Manager');
    expect(response.body.data.audit[0]).toMatchObject({
      action: 'role_changed',
      target_id: user.id,
    });
  });
});

describe('users admin create and lifecycle', () => {
  it('creates an approved user and mails an invite without ever setting a password', async () => {
    const email = uniqueEmail('invited');
    const response = await request(app)
      .post('/api/admin/users')
      .set(bearer(adminToken))
      .send({ name: 'Farah Nadia', email, role: 'Production Manager' })
      .expect(201);

    expect(response.body.data).toMatchObject({
      email,
      role: 'Production Manager',
      status: 'approved',
    });
    expect(response.body.data.approved_by).toBe(TEST_ACCOUNTS.admin.id);
    expect(userRepository.findByEmail(email).password_hash).toBeNull();
    expect(mailFiles().length).toBe(1);
    expect(readLastMail()).toContain('Reset your SuDu AI password');
  });

  it('rejects a duplicate email', async () => {
    await request(app)
      .post('/api/admin/users')
      .set(bearer(adminToken))
      .send({ name: 'Copy Cat', email: TEST_ACCOUNTS.admin.email, role: 'Admin' })
      .expect(409);
  });

  it('approves a pending applicant, notifies them and keeps an audit row', async () => {
    const user = makeUser({ status: 'pending' });
    const response = await request(app)
      .patch(`/api/admin/users/${user.id}`)
      .set(bearer(adminToken))
      .send({ status: 'approved', version: user.version })
      .expect(200);

    expect(response.body.data.status).toBe('approved');
    expect(response.body.data.approved_at).toEqual(expect.any(String));
    const notification = getDb()
      .prepare('SELECT title FROM notifications WHERE user_id = ?')
      .get(user.id);
    expect(notification.title).toBe('Your account is approved');
    const action = getDb()
      .prepare('SELECT action FROM user_audit WHERE target_id = ? ORDER BY id DESC')
      .get(user.id);
    expect(action.action).toBe('approved');
  });

  it('requires a reason to reject and stores it', async () => {
    const user = makeUser({ status: 'pending' });
    await request(app)
      .patch(`/api/admin/users/${user.id}`)
      .set(bearer(adminToken))
      .send({ status: 'rejected', version: user.version })
      .expect(400);

    const response = await request(app)
      .patch(`/api/admin/users/${user.id}`)
      .set(bearer(adminToken))
      .send({ status: 'rejected', statusReason: 'Duplicate request', version: user.version })
      .expect(200);
    expect(response.body.data.status_reason).toBe('Duplicate request');
  });

  it('suspends an account and its access token stops working at once', async () => {
    const user = makeUser();
    const userToken = await tokenLogin(user.email, PASSWORD);

    await request(app)
      .patch(`/api/admin/users/${user.id}`)
      .set(bearer(adminToken))
      .send({ status: 'suspended', version: user.version })
      .expect(200);

    const blocked = await request(app).get('/api/auth/me').set(bearer(userToken)).expect(403);
    expect(blocked.body.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('answers a stale version with 409 and the latest record', async () => {
    const user = makeUser();
    await request(app)
      .patch(`/api/admin/users/${user.id}`)
      .set(bearer(adminToken))
      .send({ name: 'First Change', version: user.version })
      .expect(200);

    const stale = await request(app)
      .patch(`/api/admin/users/${user.id}`)
      .set(bearer(adminToken))
      .send({ name: 'Second Change', version: user.version })
      .expect(409);
    expect(stale.body.data.name).toBe('First Change');
  });

  it('blocks changing your own role, status or deleting yourself', async () => {
    await request(app)
      .patch(`/api/admin/users/${TEST_ACCOUNTS.admin.id}`)
      .set(bearer(adminToken))
      .send({ role: 'Production Manager' })
      .expect(400);
    await request(app)
      .patch(`/api/admin/users/${TEST_ACCOUNTS.admin.id}`)
      .set(bearer(adminToken))
      .send({ status: 'suspended' })
      .expect(400);
    await request(app)
      .delete(`/api/admin/users/${TEST_ACCOUNTS.admin.id}`)
      .set(bearer(adminToken))
      .expect(400);
  });

  it('protects the last active administrator from a delete', async () => {
    // The bypass actor is not a users row, so the self checks cannot mask the last-admin guard.
    env.authEnabled = false;
    try {
      await request(app).delete(`/api/admin/users/${TEST_ACCOUNTS.admin.id}`).expect(409);
      const still = await request(app)
        .get(`/api/admin/users/${TEST_ACCOUNTS.admin.id}`)
        .expect(200);
      expect(still.body.data.email).toBe(TEST_ACCOUNTS.admin.email);
    } finally {
      env.authEnabled = true;
    }
  });

  it('hard deletes a user, keeps the audit row and cascades the sessions', async () => {
    const user = makeUser();
    await tokenLogin(user.email, PASSWORD);

    await request(app).delete(`/api/admin/users/${user.id}`).set(bearer(adminToken)).expect(200);

    expect(userRepository.findById(user.id)).toBeUndefined();
    expect(
      getDb().prepare('SELECT COUNT(*) AS total FROM sessions WHERE user_id = ?').get(user.id)
        .total,
    ).toBe(0);
    const audit = getDb()
      .prepare('SELECT action FROM user_audit WHERE target_id = ? ORDER BY id DESC')
      .get(user.id);
    expect(audit.action).toBe('deleted');
  });

  it('sends a reset link on request', async () => {
    const user = makeUser();
    const response = await request(app)
      .post(`/api/admin/users/${user.id}/reset-password`)
      .set(bearer(adminToken))
      .expect(200);
    expect(response.body.data).toEqual({ id: user.id, sent: true });
    expect(mailFiles().length).toBe(1);
    expect(readLastMail()).toContain('Reset your SuDu AI password');
  });
});
