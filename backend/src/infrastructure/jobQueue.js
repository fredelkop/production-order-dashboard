import { randomUUID } from 'node:crypto';
import { QueueOverflowError } from '../errors.js';
import { publish } from './eventBus.js';

export const MAX_QUEUE_SIZE = 1000;
export const MAX_RETRIES = 3;

const queue = [];
const handlers = new Map();
let inFlight = false;
let timer = null;
let processed = 0;
let failed = 0;

function backoffMs(attempt) {
  return 500 * 2 ** (attempt - 1) + Math.random() * 100;
}

function schedule(delayMs = 0) {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    pump();
  }, delayMs);
  timer.unref?.();
}

function retry(job, error) {
  job.attempts += 1;
  if (job.attempts > MAX_RETRIES) {
    failed += 1;
    publish('job.failed', {
      jobId: job.id,
      jobType: job.type,
      payload: job.payload,
      error: error.message,
      attempts: job.attempts,
    });
    return;
  }
  queue.unshift(job);
  schedule(backoffMs(job.attempts));
}

function pump() {
  if (inFlight || queue.length === 0) return;
  const job = queue.shift();
  inFlight = true;

  const settle = (error) => {
    inFlight = false;
    if (error) retry(job, error);
    else {
      processed += 1;
      publish('job.succeeded', { jobId: job.id, jobType: job.type, attempts: job.attempts });
    }
    schedule();
  };

  try {
    const handler = handlers.get(job.type);
    if (!handler) throw new Error(`No handler registered for job type "${job.type}"`);
    const result = handler(job.payload);
    if (result && typeof result.then === 'function') result.then(() => settle(null), settle);
    else settle(null);
  } catch (error) {
    settle(error);
  }
}

export function enqueue(type, payload) {
  if (queue.length >= MAX_QUEUE_SIZE) throw new QueueOverflowError(MAX_QUEUE_SIZE);
  const job = { id: randomUUID(), type, payload, attempts: 0 };
  queue.push(job);
  schedule();
  return job.id;
}

export function registerHandler(type, handler) {
  handlers.set(type, handler);
}

export function stats() {
  return { depth: queue.length, inFlight: inFlight ? 1 : 0, processed, failed };
}

export function stop() {
  if (timer) clearTimeout(timer);
  timer = null;
  queue.length = 0;
}
