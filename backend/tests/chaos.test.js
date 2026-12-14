import { jest } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDb } from '../src/config/db.js';
import env from '../src/config/env.js';
import { createCircuitBreaker } from '../src/infrastructure/circuitBreaker.js';
import { subscribe } from '../src/infrastructure/eventBus.js';
import {
  MAX_QUEUE_SIZE,
  MAX_RETRIES,
  enqueue,
  registerHandler,
  stats,
  stop,
} from '../src/infrastructure/jobQueue.js';
import * as dlqRepository from '../src/repositories/dlqRepository.js';

env.authEnabled = false;
env.mesFailureRate = 0;
const app = createApp();

beforeEach(() => {
  jest.useFakeTimers();
  getDb().exec('DELETE FROM audit_log; DELETE FROM dead_letters; DELETE FROM production_orders;');
});

afterEach(() => {
  stop();
  jest.useRealTimers();
});

describe('job queue', () => {
  it('retries a transient failure with backoff, then succeeds', async () => {
    const events = [];
    const unsubscribe = subscribe((event) => events.push(event.type));
    const processedBefore = stats().processed;
    let calls = 0;

    registerHandler('chaos.transient', () => {
      calls += 1;
      if (calls < 3) throw new Error('MES gateway did not acknowledge the schedule');
    });

    enqueue('chaos.transient', { orderId: 1 });
    await jest.advanceTimersByTimeAsync(0);
    expect(calls).toBe(1);

    await jest.advanceTimersByTimeAsync(5_000);
    unsubscribe();

    expect(calls).toBe(3);
    expect(stats().processed - processedBefore).toBe(1);
    expect(events.filter((type) => type === 'job.succeeded')).toHaveLength(1);
    expect(events).not.toContain('job.failed');
  });

  it('parks a permanent failure in the DLQ without crashing', async () => {
    const failedBefore = stats().failed;

    registerHandler('chaos.permanent', () => {
      throw new Error('ERP rejected the payload');
    });

    enqueue('chaos.permanent', { orderId: 2 });
    await jest.advanceTimersByTimeAsync(20_000);

    const { rows, total } = dlqRepository.list({ page: 1, limit: 10 });
    expect(total).toBe(1);
    expect(rows[0]).toMatchObject({
      job_type: 'chaos.permanent',
      error: 'ERP rejected the payload',
      status: 'pending',
      attempts: MAX_RETRIES + 1,
    });
    expect(stats().failed - failedBefore).toBe(1);
    expect(stats().inFlight).toBe(0);
  });

  it('returns 429 when the queue is full', async () => {
    const dead = dlqRepository.insert({
      jobId: 'chaos-overflow',
      jobType: 'audit.record',
      payload: { entity: 'order', entityId: 1, action: 'order.created' },
      error: 'MES gateway did not acknowledge the schedule',
      attempts: 4,
    });
    for (let index = 0; index < MAX_QUEUE_SIZE; index += 1) enqueue('chaos.hold', { index });

    const response = await request(app)
      .post(`/api/admin/dlq/${dead.id}/retry`)
      .expect(429);

    expect(response.body.success).toBe(false);
    expect(response.body.message).toMatch(/queue is full/);
  });
});

describe('circuit breaker', () => {
  it('opens after the failure threshold, half-opens and recovers', async () => {
    const breaker = createCircuitBreaker({
      name: 'chaos-breaker',
      failureThreshold: 2,
      resetTimeoutMs: 1_000,
    });
    const failing = () => Promise.reject(new Error('MES is down'));

    await expect(breaker.run(failing)).rejects.toThrow('MES is down');
    expect(breaker.state()).toBe('CLOSED');
    await expect(breaker.run(failing)).rejects.toThrow('MES is down');
    expect(breaker.state()).toBe('OPEN');

    await expect(breaker.run(() => Promise.resolve('never runs'))).rejects.toThrow(
      /circuit is open/,
    );

    await jest.advanceTimersByTimeAsync(1_000);
    await expect(breaker.run(() => Promise.resolve('recovered'))).resolves.toBe('recovered');
    expect(breaker.state()).toBe('CLOSED');
  });

  it('reopens when the half-open trial fails', async () => {
    const breaker = createCircuitBreaker({
      name: 'chaos-half-open',
      failureThreshold: 1,
      resetTimeoutMs: 500,
    });

    await expect(breaker.run(() => Promise.reject(new Error('down')))).rejects.toThrow('down');
    expect(breaker.state()).toBe('OPEN');

    await jest.advanceTimersByTimeAsync(500);
    await expect(breaker.run(() => Promise.reject(new Error('still down')))).rejects.toThrow(
      'still down',
    );
    expect(breaker.state()).toBe('OPEN');
  });
});
