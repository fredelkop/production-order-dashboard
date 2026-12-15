import request from 'supertest';
import { createApp } from '../src/app.js';
import { resetWorld, seedTestUsers, TEST_ACCOUNTS } from './helpers/users.js';

const app = createApp();
seedTestUsers();

beforeEach(resetWorld);

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

async function signIn(account) {
  const response = await request(app)
    .post('/api/auth/login')
    .send({ email: account.email, password: account.password })
    .expect(200);
  return response.body.data.accessToken;
}

async function createOrder(token) {
  const response = await request(app)
    .post('/api/orders')
    .set(bearer(token))
    .send({ productName: 'CNC Aerospace Aluminum Housing', quantity: 40, dueDate: '2027-06-01' })
    .expect(201);
  return response.body.data;
}

async function notifications(token, query = {}) {
  return request(app).get('/api/notifications').query(query).set(bearer(token)).expect(200);
}

describe('notification feed', () => {
  it('creates one row per writer when an order is created', async () => {
    const [admin, manager, operator] = await Promise.all([
      signIn(TEST_ACCOUNTS.admin),
      signIn(TEST_ACCOUNTS.manager),
      signIn(TEST_ACCOUNTS.operator),
    ]);
    const order = await createOrder(manager);

    const adminFeed = await notifications(admin);
    expect(adminFeed.body.meta).toMatchObject({ total: 1, unread: 1, totalPages: 1 });
    expect(adminFeed.body.data[0]).toMatchObject({
      type: 'order',
      title: `New order ${order.order_code}`,
      read_at: null,
    });

    expect((await notifications(manager)).body.meta.total).toBe(1);
    expect((await notifications(operator)).body.meta.total).toBe(0);
  });

  it('marks one notification read and then all of them', async () => {
    const [admin, manager] = await Promise.all([
      signIn(TEST_ACCOUNTS.admin),
      signIn(TEST_ACCOUNTS.manager),
    ]);
    await createOrder(manager);
    await createOrder(manager);

    const feed = await notifications(admin);
    expect(feed.body.meta.unread).toBe(2);
    const id = feed.body.data[0].id;

    const read = await request(app)
      .patch(`/api/notifications/${id}/read`)
      .set(bearer(admin))
      .expect(200);
    expect(read.body.data.read_at).toEqual(expect.any(String));
    expect((await notifications(admin, { unread: 'true' })).body.meta.total).toBe(1);

    const all = await request(app)
      .post('/api/notifications/read-all')
      .set(bearer(admin))
      .expect(200);
    expect(all.body.data.updated).toBe(1);
    expect((await notifications(admin, { unread: 'true' })).body.meta.total).toBe(0);
  });

  it('soft deletes and restores a notification', async () => {
    const [admin, manager] = await Promise.all([
      signIn(TEST_ACCOUNTS.admin),
      signIn(TEST_ACCOUNTS.manager),
    ]);
    await createOrder(manager);
    const id = (await notifications(admin)).body.data[0].id;

    const removed = await request(app)
      .delete(`/api/notifications/${id}`)
      .set(bearer(admin))
      .expect(200);
    expect(removed.body.data).toMatchObject({ id, deleted: true });
    expect((await notifications(admin)).body.meta.total).toBe(0);

    await request(app).post(`/api/notifications/${id}/restore`).set(bearer(admin)).expect(200);
    expect((await notifications(admin)).body.meta.total).toBe(1);
  });

  it('keeps one user out of another user feed', async () => {
    const [admin, manager, operator] = await Promise.all([
      signIn(TEST_ACCOUNTS.admin),
      signIn(TEST_ACCOUNTS.manager),
      signIn(TEST_ACCOUNTS.operator),
    ]);
    await createOrder(manager);
    const id = (await notifications(admin)).body.data[0].id;

    await request(app).patch(`/api/notifications/${id}/read`).set(bearer(operator)).expect(404);
    await request(app).delete(`/api/notifications/${id}`).set(bearer(operator)).expect(404);
    await request(app).post(`/api/notifications/${id}/restore`).set(bearer(operator)).expect(404);

    expect((await notifications(operator)).body.meta.total).toBe(0);
    expect((await notifications(admin)).body.meta.total).toBe(1);
  });
});
