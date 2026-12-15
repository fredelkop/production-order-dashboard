import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/config/db.js';
import env from '../src/config/env.js';
import * as dlqRepository from '../src/repositories/dlqRepository.js';
import { seedTestUsers, TEST_ACCOUNTS } from './helpers/users.js';

env.mesFailureRate = 0;
const app = createApp();
seedTestUsers();

const ACCOUNTS = {
  admin: { email: TEST_ACCOUNTS.admin.email, password: TEST_ACCOUNTS.admin.password },
  manager: { email: TEST_ACCOUNTS.manager.email, password: TEST_ACCOUNTS.manager.password },
  operator: { email: TEST_ACCOUNTS.operator.email, password: TEST_ACCOUNTS.operator.password },
};

const order = () => ({
  productName: '5-Axis Servo Actuator',
  quantity: 40,
  dueDate: '2027-03-01',
});

function cookiesOf(response) {
  const jar = {};
  for (const line of response.headers['set-cookie'] ?? []) {
    const pair = line.split(';')[0];
    const split = pair.indexOf('=');
    jar[pair.slice(0, split)] = pair.slice(split + 1);
  }
  return jar;
}

function cookieHeader(jar) {
  return `refresh_token=${jar.refresh_token}; csrf_token=${jar.csrf_token}`;
}

async function login(account) {
  const response = await request(app).post('/api/auth/login').send(account).expect(200);
  return { ...response.body.data, cookies: cookiesOf(response) };
}

function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

// One login per role: the login limiter allows 20 per minute, and only the auth tests below need more.
let tokens;

async function withServer(fn) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    return await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

beforeEach(() => {
  getDb().exec(
    `DELETE FROM production_orders;
     DELETE FROM idempotency_keys;
     DELETE FROM audit_log;
     DELETE FROM dead_letters;
     DELETE FROM managements;
     DELETE FROM sessions;`,
  );
});

beforeAll(async () => {
  tokens = {
    admin: await login(ACCOUNTS.admin),
    manager: await login(ACCOUNTS.manager),
    operator: await login(ACCOUNTS.operator),
  };
});

describe('authentication', () => {
  it('rejects a request without a bearer token', async () => {
    const response = await request(app).get('/api/orders').expect(401);
    expect(response.body.message).toMatch(/Authorization header/);
  });

  it('rejects a malformed or tampered token', async () => {
    const response = await request(app)
      .get('/api/orders')
      .set(bearer('not.a.real.token'))
      .expect(401);
    expect(response.body.message).toBe('Access token is invalid');
  });

  it('signs a demo user in and sets an httpOnly refresh cookie', async () => {
    const response = await request(app).post('/api/auth/login').send(ACCOUNTS.admin).expect(200);
    const { user, accessToken, csrfToken } = response.body.data;

    expect(user).toMatchObject({ email: 'admin@sudo.ai', role: 'Admin' });
    expect(accessToken).toEqual(expect.any(String));
    expect(csrfToken).toEqual(expect.any(String));

    const setCookies = response.headers['set-cookie'];
    expect(setCookies.find((line) => line.startsWith('refresh_token='))).toMatch(/HttpOnly/i);
    expect(setCookies.find((line) => line.startsWith('csrf_token='))).not.toMatch(/HttpOnly/i);
  });

  it('rejects a wrong password with 401', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@sudo.ai', password: 'WrongPass1!' })
      .expect(401);
    expect(response.body.message).toBe('Email or password is incorrect');
  });

  it('rejects a login body without a password with 400', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@sudo.ai' })
      .expect(400);
    expect(response.body.errors.length).toBeGreaterThan(0);
  });
});

describe('refresh rotation and replay detection', () => {
  it('rotates the refresh token and csrf token', async () => {
    const session = await login(ACCOUNTS.admin);

    const rotated = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(session.cookies))
      .set('X-CSRF-Token', session.csrfToken)
      .expect(200);

    expect(rotated.body.data.accessToken).toEqual(expect.any(String));
    expect(rotated.body.data.csrfToken).not.toBe(session.csrfToken);
    expect(cookiesOf(rotated).refresh_token).not.toBe(session.cookies.refresh_token);
  });

  it('rejects a replayed refresh token and revokes the whole family', async () => {
    const session = await login(ACCOUNTS.admin);
    const rotated = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(session.cookies))
      .set('X-CSRF-Token', session.csrfToken)
      .expect(200);
    const next = cookiesOf(rotated);

    const replay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(session.cookies))
      .set('X-CSRF-Token', session.csrfToken)
      .expect(401);
    expect(replay.body.message).toMatch(/every session for this user was revoked/);

    await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(next))
      .set('X-CSRF-Token', rotated.body.data.csrfToken)
      .expect(401);
  });

  it('rejects a refresh without the CSRF header', async () => {
    const session = await login(ACCOUNTS.admin);

    const response = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(session.cookies))
      .expect(403);
    expect(response.body.message).toBe('CSRF token is missing or invalid');
  });

  it('rejects a mismatched CSRF token', async () => {
    const session = await login(ACCOUNTS.admin);

    await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(session.cookies))
      .set('X-CSRF-Token', 'a-different-token')
      .expect(403);
  });

  it('rejects a refresh without the refresh cookie', async () => {
    const session = await login(ACCOUNTS.admin);

    const response = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `csrf_token=${session.cookies.csrf_token}`)
      .set('X-CSRF-Token', session.csrfToken)
      .expect(401);
    expect(response.body.message).toBe('Refresh cookie is missing');
  });

  it('revokes the refresh token on logout', async () => {
    const session = await login(ACCOUNTS.admin);

    await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookieHeader(session.cookies))
      .set('X-CSRF-Token', session.csrfToken)
      .expect(200);

    await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookieHeader(session.cookies))
      .set('X-CSRF-Token', session.csrfToken)
      .expect(401);
  });
});

describe('RBAC', () => {
  it('lets a manager create an order but refuses an operator', async () => {
    await request(app)
      .post('/api/orders')
      .set(bearer(tokens.manager.accessToken))
      .send(order())
      .expect(201);

    const denied = await request(app)
      .post('/api/orders')
      .set(bearer(tokens.operator.accessToken))
      .send(order())
      .expect(403);
    expect(denied.body.message).toMatch(/Admin or Production Manager/);
  });

  it('lets an operator move Pending to In Progress but not straight to Completed', async () => {
    const created = await request(app)
      .post('/api/orders')
      .set(bearer(tokens.manager.accessToken))
      .send(order())
      .expect(201);
    const id = created.body.data.id;

    const illegal = await request(app)
      .patch(`/api/orders/${id}`)
      .set(bearer(tokens.operator.accessToken))
      .send({ status: 'Completed' })
      .expect(400);
    expect(illegal.body.message).toBe('Cannot move an order from Pending to Completed');

    const moved = await request(app)
      .patch(`/api/orders/${id}`)
      .set(bearer(tokens.operator.accessToken))
      .send({ status: 'In Progress' })
      .expect(200);
    expect(moved.body.data.status).toBe('In Progress');
  });

  it('keeps management writes to Admin and Production Manager', async () => {
    const payload = { code: 'SITE-A', name: 'Plant A', site: 'Shah Alam', dailyCapacity: 120 };

    await request(app)
      .post('/api/managements')
      .set(bearer(tokens.operator.accessToken))
      .send(payload)
      .expect(403);

    await request(app)
      .post('/api/managements')
      .set(bearer(tokens.manager.accessToken))
      .send(payload)
      .expect(201);
  });

  it('keeps the DLQ admin-only', async () => {
    await request(app).get('/api/admin/dlq').set(bearer(tokens.manager.accessToken)).expect(403);
    await request(app).get('/api/admin/dlq').set(bearer(tokens.admin.accessToken)).expect(200);
  });
});

describe('managements CRUD', () => {
  it('creates, reads, updates and deletes a management', async () => {
    const auth = bearer(tokens.admin.accessToken);

    const created = await request(app)
      .post('/api/managements')
      .set(auth)
      .send({ code: 'site-b', name: 'Plant B', site: 'Penang', dailyCapacity: 80 })
      .expect(201);
    const id = created.body.data.id;
    expect(created.body.data.code).toBe('SITE-B');

    const duplicate = await request(app)
      .post('/api/managements')
      .set(auth)
      .send({ code: 'SITE-B', name: 'Plant B2', site: 'Penang', dailyCapacity: 80 })
      .expect(409);
    expect(duplicate.body.message).toMatch(/already exists/);

    const list = await request(app).get('/api/managements').set(auth).expect(200);
    expect(list.body.meta.total).toBe(1);
    expect(list.body.data[0].code).toBe('SITE-B');

    await request(app).get(`/api/managements/${id}`).set(auth).expect(200);

    const updated = await request(app)
      .patch(`/api/managements/${id}`)
      .set(auth)
      .send({ name: 'Plant B (night shift)', dailyCapacity: 150 })
      .expect(200);
    expect(updated.body.data).toMatchObject({ name: 'Plant B (night shift)', daily_capacity: 150 });

    await request(app).delete(`/api/managements/${id}`).set(auth).expect(200);
    await request(app).get(`/api/managements/${id}`).set(auth).expect(404);
    await request(app).delete(`/api/managements/${id}`).set(auth).expect(404);
  });

  it('rejects an invalid management payload with 400', async () => {
    const response = await request(app)
      .post('/api/managements')
      .set(bearer(tokens.admin.accessToken))
      .send({ code: 'X', name: '', site: '', dailyCapacity: 0 })
      .expect(400);

    expect(response.body.errors.length).toBeGreaterThanOrEqual(3);
  });
});

describe('dead-letter queue', () => {
  function recordDeadLetter() {
    return dlqRepository.insert({
      jobId: 'job-0001',
      jobType: 'audit.record',
      payload: { entity: 'order', entityId: 1, action: 'order.created' },
      error: 'MES gateway did not acknowledge the schedule',
      attempts: 4,
    });
  }

  it('lists, retries and purges a dead letter', async () => {
    const auth = bearer(tokens.admin.accessToken);
    const dead = recordDeadLetter();

    const list = await request(app).get('/api/admin/dlq').set(auth).expect(200);
    expect(list.body.meta.total).toBe(1);
    expect(list.body.data[0]).toMatchObject({ id: dead.id, status: 'pending', attempts: 4 });

    const retried = await request(app)
      .post(`/api/admin/dlq/${dead.id}/retry`)
      .set(auth)
      .expect(200);
    expect(retried.body.data.status).toBe('retried');

    await request(app).delete(`/api/admin/dlq/${dead.id}`).set(auth).expect(200);
    expect((await request(app).get('/api/admin/dlq').set(auth).expect(200)).body.meta.total).toBe(
      0,
    );

    await request(app).post(`/api/admin/dlq/${dead.id}/retry`).set(auth).expect(404);
    await request(app).delete(`/api/admin/dlq/${dead.id}`).set(auth).expect(404);
  });
});

describe('health', () => {
  it('reports database, queue, DLQ, heap and clock detail', async () => {
    const response = await request(app).get('/api/health').expect(200);
    const { data } = response.body;

    expect(data.db).toEqual({ latencyMs: expect.any(Number), wal: expect.any(Boolean) });
    expect(data.queue).toMatchObject({
      depth: expect.any(Number),
      processed: expect.any(Number),
      failed: expect.any(Number),
    });
    expect(data.dlq.pending).toEqual(expect.any(Number));
    expect(data.heap.usedMb).toEqual(expect.any(Number));
    expect(data.clock).toMatchObject({
      timezone: 'Asia/Kuala_Lumpur',
      serverTime: expect.any(String),
    });
    expect(typeof data.degraded).toBe('boolean');
  });
});

describe('realtime', () => {
  it('requires a JWT to issue a stream ticket', async () => {
    await request(app).post('/api/events/ticket').expect(401);
  });

  it('issues a single-use stream ticket', async () => {
    const issued = await request(app)
      .post('/api/events/ticket')
      .set(bearer(tokens.operator.accessToken))
      .expect(200);
    const { ticket } = issued.body.data;

    await withServer(async (base) => {
      const controller = new AbortController();
      const stream = await fetch(`${base}/api/events/stream?ticket=${ticket}`, {
        signal: controller.signal,
      });
      expect(stream.status).toBe(200);
      expect(stream.headers.get('content-type')).toContain('text/event-stream');
      controller.abort();

      const replay = await fetch(`${base}/api/events/stream?ticket=${ticket}`);
      expect(replay.status).toBe(401);
      expect((await replay.json()).message).toMatch(/already used/);

      const unknown = await fetch(`${base}/api/events/stream?ticket=nope`);
      expect(unknown.status).toBe(401);
      await unknown.body?.cancel();
    });
  });

  it('serves long-poll immediately when timeoutMs is zero', async () => {
    const response = await request(app)
      .get('/api/events/poll')
      .query({ since: 0, timeoutMs: 0 })
      .set(bearer(tokens.operator.accessToken))
      .expect(200);

    expect(Array.isArray(response.body.data.events)).toBe(true);
    expect(response.body.data.lastEventId).toEqual(expect.any(Number));
  });
});

describe('AUTH_ENABLED=false', () => {
  it('bypasses JWT and CSRF but keeps the API working', async () => {
    env.authEnabled = false;
    try {
      await request(app).get('/api/orders').expect(200);

      const noCsrf = await request(app).post('/api/auth/refresh').expect(401);
      expect(noCsrf.body.message).toBe('Refresh cookie is missing');
    } finally {
      env.authEnabled = true;
    }
  });
});

// Last on purpose: it exhausts the per-IP login allowance for this app instance.
describe('rate limiting', () => {
  it('returns 429 with Retry-After once the login allowance is spent', async () => {
    let limited;
    for (let attempt = 0; attempt < 30 && !limited; attempt += 1) {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@sudo.ai', password: 'WrongPass1!' });
      if (response.status === 429) limited = response;
      else expect(response.status).toBe(401);
    }

    expect(limited).toBeDefined();
    expect(limited.body).toMatchObject({ success: false, errors: [] });
    expect(limited.body.message).toMatch(/Too many requests/);
    expect(limited.headers['retry-after']).toEqual(expect.any(String));
  });
});
