import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/config/db.js';
import env from '../src/config/env.js';
import { addDays, calculatePriority, todayInKualaLumpur } from '../src/services/orderService.js';

env.authEnabled = false;
const app = createApp();

const validOrder = () => ({
  productName: 'CNC Aerospace Aluminum Housing',
  quantity: 480,
  dueDate: '2027-01-15',
});

beforeEach(() => {
  getDb().exec(
    'DELETE FROM production_orders; DELETE FROM idempotency_keys; DELETE FROM audit_log; DELETE FROM dead_letters;',
  );
});

describe('GET /api/orders', () => {
  it('returns an empty page with pagination meta', async () => {
    const response = await request(app).get('/api/orders').expect(200);

    expect(response.body).toEqual({
      success: true,
      data: [],
      meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
    });
  });

  it('serves the same payload on the /api/v1 alias', async () => {
    const response = await request(app).get('/api/v1/orders').expect(200);
    expect(response.body.success).toBe(true);
  });
});

describe('POST /api/orders', () => {
  it('creates an order with a generated code and a computed priority', async () => {
    const response = await request(app).post('/api/orders').send(validOrder()).expect(201);

    const expected = calculatePriority(480, '2027-01-15');
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      order_code: 'PO-000001',
      product_name: 'CNC Aerospace Aluminum Housing',
      quantity: 480,
      status: 'Pending',
      due_date: '2027-01-15',
      priority_score: expected.score,
      priority_tier: expected.tier,
      version: 1,
    });
    expect(response.body.data.created_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('trims the product name and accepts a numeric string quantity', async () => {
    const response = await request(app)
      .post('/api/orders')
      .send({
        productName: '  Hydraulic Manifold Block  ',
        quantity: '60',
        dueDate: ' 2030-06-01 ',
      })
      .expect(201);

    expect(response.body.data.product_name).toBe('Hydraulic Manifold Block');
    expect(response.body.data.quantity).toBe(60);
    expect(response.body.data.due_date).toBe('2030-06-01');
  });

  it.each([
    ['zero quantity', { quantity: 0 }],
    ['negative quantity', { quantity: -5 }],
    ['non-numeric quantity', { quantity: 'twelve' }],
    ['fractional quantity', { quantity: 2.5 }],
    ['empty product name', { productName: '   ' }],
    ['malformed due date', { dueDate: '15/01/2027' }],
    ['impossible due date', { dueDate: '2027-02-30' }],
  ])('rejects %s with 400 and field errors', async (_label, override) => {
    const response = await request(app)
      .post('/api/orders')
      .send({ ...validOrder(), ...override })
      .expect(400);

    expect(response.body.success).toBe(false);
    expect(response.body.errors.length).toBeGreaterThan(0);
    expect(response.body.correlationId).toEqual(expect.any(String));
  });

  it('rejects a malformed JSON body with 400', async () => {
    const response = await request(app)
      .post('/api/orders')
      .set('Content-Type', 'application/json')
      .send('{"productName":')
      .expect(400);

    expect(response.body.message).toBe('Request body is not valid JSON');
  });
});

describe('PATCH /api/orders/:id', () => {
  async function createOrder() {
    const response = await request(app).post('/api/orders').send(validOrder()).expect(201);
    return response.body.data;
  }

  it('moves Pending to In Progress and bumps the version', async () => {
    const order = await createOrder();

    const response = await request(app)
      .patch(`/api/orders/${order.id}`)
      .send({ status: 'In Progress' })
      .expect(200);

    expect(response.body.data.status).toBe('In Progress');
    expect(response.body.data.version).toBe(order.version + 1);
  });

  it('accepts lowercase status input', async () => {
    const order = await createOrder();

    const response = await request(app)
      .patch(`/api/orders/${order.id}`)
      .send({ status: 'in progress' })
      .expect(200);

    expect(response.body.data.status).toBe('In Progress');
  });

  it('advances In Progress to Completed', async () => {
    const order = await createOrder();
    await request(app).patch(`/api/orders/${order.id}`).send({ status: 'In Progress' }).expect(200);

    const response = await request(app)
      .patch(`/api/orders/${order.id}`)
      .send({ status: 'Completed' })
      .expect(200);

    expect(response.body.data.status).toBe('Completed');
  });

  it('lets an Admin reopen a Completed order', async () => {
    const order = await createOrder();
    await request(app).patch(`/api/orders/${order.id}`).send({ status: 'In Progress' }).expect(200);
    await request(app).patch(`/api/orders/${order.id}`).send({ status: 'Completed' }).expect(200);

    const response = await request(app)
      .patch(`/api/orders/${order.id}`)
      .send({ status: 'Pending' })
      .expect(200);

    expect(response.body.data.status).toBe('Pending');
  });

  it('returns 404 for a missing order', async () => {
    const response = await request(app)
      .patch('/api/orders/9999')
      .send({ status: 'In Progress' })
      .expect(404);
    expect(response.body.message).toBe('Order 9999 was not found');
  });

  it('returns 400 for an invalid status', async () => {
    const order = await createOrder();
    await request(app).patch(`/api/orders/${order.id}`).send({ status: 'Shipped' }).expect(400);
  });

  it('returns 400 for a repeated status', async () => {
    const order = await createOrder();
    await request(app).patch(`/api/orders/${order.id}`).send({ status: 'Pending' }).expect(400);
  });
});

describe('PATCH optimistic locking', () => {
  it('returns 409 with the latest record when the supplied version is stale', async () => {
    const created = await request(app).post('/api/orders').send(validOrder()).expect(201);
    const order = created.body.data;

    await request(app)
      .patch(`/api/orders/${order.id}`)
      .send({ status: 'In Progress', version: order.version })
      .expect(200);

    const stale = await request(app)
      .patch(`/api/orders/${order.id}`)
      .send({ status: 'Completed', version: order.version })
      .expect(409);

    expect(stale.body.success).toBe(false);
    expect(stale.body.data).toMatchObject({ id: order.id, status: 'In Progress', version: 2 });
  });
});

describe('POST /api/orders/:id/clone', () => {
  it('copies product and quantity into a new order with a new id and code', async () => {
    const created = await request(app).post('/api/orders').send(validOrder()).expect(201);
    const original = created.body.data;

    const cloned = await request(app).post(`/api/orders/${original.id}/clone`).expect(201);

    expect(cloned.body.data).toMatchObject({
      product_name: original.product_name,
      quantity: original.quantity,
      status: 'Pending',
      version: 1,
    });
    expect(cloned.body.data.id).not.toBe(original.id);
    expect(cloned.body.data.order_code).not.toBe(original.order_code);
  });

  it('returns 404 when cloning a missing order', async () => {
    await request(app).post('/api/orders/9999/clone').expect(404);
  });
});

describe('Idempotency-Key', () => {
  it('replays the first response instead of creating a second order', async () => {
    const key = 'idem-key-2026-0001';
    const first = await request(app)
      .post('/api/orders')
      .set('Idempotency-Key', key)
      .send(validOrder())
      .expect(201);

    const replay = await request(app)
      .post('/api/orders')
      .set('Idempotency-Key', key)
      .send(validOrder())
      .expect(201);

    expect(replay.headers['idempotent-replay']).toBe('true');
    expect(replay.body.data.id).toBe(first.body.data.id);
    expect((await request(app).get('/api/orders').expect(200)).body.meta.total).toBe(1);
  });
});

describe('GET /api/orders sorting, filtering and paging', () => {
  async function seed() {
    const today = todayInKualaLumpur();
    const specs = [
      { productName: 'SMT PCB Controller Rev-D', quantity: 500, dueDate: addDays(today, 1) },
      { productName: 'CNC Aerospace Aluminum Housing', quantity: 1, dueDate: addDays(today, 1) },
      { productName: 'Hydraulic Manifold Block', quantity: 500, dueDate: addDays(today, 20) },
    ];
    const created = [];
    for (const spec of specs) {
      const response = await request(app).post('/api/orders').send(spec).expect(201);
      created.push(response.body.data);
    }
    return created;
  }

  it('sorts by priority score descending', async () => {
    await seed();

    const response = await request(app).get('/api/orders').expect(200);
    const scores = response.body.data.map((order) => order.priority_score);

    expect(scores).toEqual([80, 60, 20]);
    expect(response.body.data[0].product_name).toBe('SMT PCB Controller Rev-D');
  });

  it('breaks a priority tie with the earlier due date', async () => {
    const today = todayInKualaLumpur();
    await request(app)
      .post('/api/orders')
      .send({ productName: 'Servo Actuator', quantity: 125, dueDate: addDays(today, 7) })
      .expect(201);
    await request(app)
      .post('/api/orders')
      .send({ productName: 'Manifold Block', quantity: 25, dueDate: addDays(today, 6) })
      .expect(201);

    const response = await request(app).get('/api/orders').expect(200);

    expect(response.body.data.map((order) => order.priority_score)).toEqual([45, 45]);
    expect(response.body.data.map((order) => order.product_name)).toEqual([
      'Manifold Block',
      'Servo Actuator',
    ]);
  });

  it('filters by status and searches product name or order code', async () => {
    const [first, second] = await seed();
    await request(app).patch(`/api/orders/${second.id}`).send({ status: 'In Progress' }).expect(200);

    const inProgress = await request(app)
      .get('/api/orders')
      .query({ status: 'in progress' })
      .expect(200);
    expect(inProgress.body.data).toHaveLength(1);
    expect(inProgress.body.data[0].id).toBe(second.id);

    const byName = await request(app).get('/api/orders').query({ q: 'manifold' }).expect(200);
    expect(byName.body.data).toHaveLength(1);
    expect(byName.body.data[0].product_name).toBe('Hydraulic Manifold Block');

    const byCode = await request(app)
      .get('/api/orders')
      .query({ q: first.order_code })
      .expect(200);
    expect(byCode.body.data).toHaveLength(1);
    expect(byCode.body.data[0].id).toBe(first.id);
  });

  it('pages the result set with correct meta', async () => {
    await seed();

    const response = await request(app).get('/api/orders').query({ limit: 2, page: 2 }).expect(200);

    expect(response.body.data).toHaveLength(1);
    expect(response.body.meta).toEqual({ total: 3, page: 2, limit: 2, totalPages: 2 });
  });

  it('filters by priority tier for the KPI count', async () => {
    await seed();

    const critical = await request(app).get('/api/orders').query({ tier: 'Critical' }).expect(200);
    expect(critical.body.data.map((order) => order.priority_tier)).toEqual(['Critical']);
    expect(critical.body.meta.total).toBe(1);

    const normal = await request(app).get('/api/orders').query({ tier: 'Normal' }).expect(200);
    expect(normal.body.meta.total).toBe(1);
  });
});

describe('envelope and headers', () => {
  it('adds the server time and correlation headers to every response', async () => {
    const response = await request(app).get('/api/orders').expect(200);

    expect(new Date(response.headers['x-server-time']).toString()).not.toBe('Invalid Date');
    expect(response.headers['x-correlation-id']).toEqual(expect.any(String));
  });

  it('returns the error envelope for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist').expect(404);

    expect(response.body).toMatchObject({ success: false, errors: [] });
    expect(response.body.correlationId).toEqual(expect.any(String));
  });

  it('keeps the seeded business timezone in Kuala Lumpur', () => {
    expect(todayInKualaLumpur(new Date('2026-12-13T17:00:00.000Z'))).toBe('2026-12-14');
  });
});
