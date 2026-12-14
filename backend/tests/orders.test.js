import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/config/db.js';
import env from '../src/config/env.js';
import { calculatePriority, todayInKualaLumpur } from '../src/services/orderService.js';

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
