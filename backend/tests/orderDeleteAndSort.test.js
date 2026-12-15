import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/config/db.js';
import env from '../src/config/env.js';
import * as dlqRepository from '../src/repositories/dlqRepository.js';
import { addDays, todayInKualaLumpur } from '../src/services/orderService.js';
import { resetWorld, seedTestUsers, TEST_ACCOUNTS } from './helpers/users.js';

env.mesFailureRate = 0;
const app = createApp();
seedTestUsers();

beforeEach(resetWorld);

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

async function signIn(account) {
  const response = await request(app)
    .post('/api/auth/token')
    .send({ email: account.email, password: account.password })
    .expect(200);
  return response.body.data.accessToken;
}

function orderBody(productName, dueInDays = 7, quantity = 100) {
  return { productName, quantity, dueDate: addDays(todayInKualaLumpur(), dueInDays) };
}

async function createOrder(token, productName = 'CNC Aerospace Aluminum Housing') {
  const response = await request(app)
    .post('/api/orders')
    .set(bearer(token))
    .send(orderBody(productName))
    .expect(201);
  return response.body.data;
}

const listOrders = (token, query = {}) =>
  request(app).get('/api/orders').query(query).set(bearer(token));

describe('DELETE /api/orders/:id', () => {
  it('soft deletes, hides the row from the list and 404s on a repeat', async () => {
    const admin = await signIn(TEST_ACCOUNTS.admin);
    const order = await createOrder(admin);

    const removed = await request(app)
      .delete(`/api/orders/${order.id}`)
      .set(bearer(admin))
      .expect(200);
    expect(removed.body.data).toMatchObject({ id: order.id, deleted: true });

    expect((await listOrders(admin)).body.meta.total).toBe(0);
    expect(
      getDb().prepare('SELECT deleted_at FROM production_orders WHERE id = ?').get(order.id),
    ).toMatchObject({ deleted_at: expect.any(String) });

    await request(app).delete(`/api/orders/${order.id}`).set(bearer(admin)).expect(404);
  });

  it('writes an audit row and publishes the deletion', async () => {
    const admin = await signIn(TEST_ACCOUNTS.admin);
    const order = await createOrder(admin);

    await request(app).delete(`/api/orders/${order.id}`).set(bearer(admin)).expect(200);
    // The queue serialises jobs, and the simulated MES hand-off alone takes 20 ms per order.
    await new Promise((resolve) => setTimeout(resolve, 200));

    const audit = getDb()
      .prepare("SELECT action FROM audit_log WHERE entity_id = ? AND action = 'order.deleted'")
      .get(String(order.id));
    expect(audit).toEqual({ action: 'order.deleted' });
  });

  it('refuses a stale version with 409 and the latest record', async () => {
    const admin = await signIn(TEST_ACCOUNTS.admin);
    const order = await createOrder(admin);

    const stale = await request(app)
      .delete(`/api/orders/${order.id}`)
      .set(bearer(admin))
      .send({ version: order.version + 5 })
      .expect(409);

    expect(stale.body.data).toMatchObject({ id: order.id, version: order.version });
    expect((await listOrders(admin)).body.meta.total).toBe(1);
  });

  it('lets a manager delete and keeps an operator out', async () => {
    const [manager, operator] = await Promise.all([
      signIn(TEST_ACCOUNTS.manager),
      signIn(TEST_ACCOUNTS.operator),
    ]);
    const order = await createOrder(manager);

    await request(app).delete(`/api/orders/${order.id}`).set(bearer(operator)).expect(403);
    await request(app).delete(`/api/orders/${order.id}`).set(bearer(manager)).expect(200);
    expect((await listOrders(manager)).body.meta.total).toBe(0);
  });
});

describe('POST /api/orders/:id/restore', () => {
  it('brings a deleted order back with a bumped version', async () => {
    const admin = await signIn(TEST_ACCOUNTS.admin);
    const order = await createOrder(admin);
    await request(app).delete(`/api/orders/${order.id}`).set(bearer(admin)).expect(200);

    const restored = await request(app)
      .post(`/api/orders/${order.id}/restore`)
      .set(bearer(admin))
      .expect(200);

    expect(restored.body.data).toMatchObject({
      id: order.id,
      order_code: order.order_code,
      version: order.version + 2,
    });
    expect((await listOrders(admin)).body.meta.total).toBe(1);
  });

  it('returns 404 for an unknown id and 400 for a live order', async () => {
    const admin = await signIn(TEST_ACCOUNTS.admin);
    const order = await createOrder(admin);

    await request(app).post('/api/orders/9999/restore').set(bearer(admin)).expect(404);
    await request(app).post(`/api/orders/${order.id}/restore`).set(bearer(admin)).expect(400);
  });
});

describe('sort whitelist', () => {
  it('sorts orders by a whitelisted field and direction', async () => {
    const admin = await signIn(TEST_ACCOUNTS.admin);
    await createOrder(admin, 'Zinc Plated Bracket');
    await createOrder(admin, 'Alloy Wheel Hub');
    await createOrder(admin, 'Mid Shaft Coupling');

    const ascending = await listOrders(admin, { sort: 'product_name:asc' }).expect(200);
    expect(ascending.body.data.map((order) => order.product_name)).toEqual([
      'Alloy Wheel Hub',
      'Mid Shaft Coupling',
      'Zinc Plated Bracket',
    ]);

    const descending = await listOrders(admin, { sort: 'product_name:desc' }).expect(200);
    expect(descending.body.data[0].product_name).toBe('Zinc Plated Bracket');
  });

  it.each([
    ['an unknown field', 'password:asc'],
    ['an SQL fragment', 'id; DROP TABLE users;--'],
    ['a missing direction', 'product_name'],
  ])('rejects %s with 400', async (_label, sort) => {
    const admin = await signIn(TEST_ACCOUNTS.admin);
    const response = await listOrders(admin, { sort }).expect(400);

    expect(response.body.errors[0]).toMatchObject({ field: 'sort' });
  });

  it('sorts managements, dead letters and notifications', async () => {
    const admin = await signIn(TEST_ACCOUNTS.admin);
    for (const [code, name] of [
      ['ZZ-L9', 'Zeta line'],
      ['AA-L1', 'Alpha line'],
    ]) {
      await request(app)
        .post('/api/managements')
        .set(bearer(admin))
        .send({ code, name, site: 'Shah Alam Plant', dailyCapacity: 100 })
        .expect(201);
    }

    const managements = await request(app)
      .get('/api/managements')
      .query({ sort: 'code:desc' })
      .set(bearer(admin))
      .expect(200);
    expect(managements.body.data.map((row) => row.code)).toEqual(['ZZ-L9', 'AA-L1']);

    for (const jobId of ['job-b', 'job-a']) {
      dlqRepository.insert({
        jobId,
        jobType: 'mes.schedule',
        payload: { orderId: 1 },
        error: 'MES gateway did not acknowledge the schedule',
        attempts: 4,
      });
    }
    const dead = await request(app)
      .get('/api/admin/dlq')
      .query({ sort: 'job_id:asc' })
      .set(bearer(admin))
      .expect(200);
    expect(dead.body.data.map((row) => row.job_id)).toEqual(['job-a', 'job-b']);

    await createOrder(admin, 'Notification Trigger Order');
    const feed = await request(app)
      .get('/api/notifications')
      .query({ sort: 'title:asc' })
      .set(bearer(admin))
      .expect(200);
    expect(feed.body.data.length).toBeGreaterThan(0);
    const titles = feed.body.data.map((row) => row.title);
    expect([...titles].sort()).toEqual(titles);
  });
});
