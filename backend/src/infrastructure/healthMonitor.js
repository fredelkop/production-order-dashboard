import env from '../config/env.js';
import { getDb } from '../config/db.js';
import { countPending } from '../repositories/dlqRepository.js';
import { publish } from './eventBus.js';
import { stats as queueStats } from './jobQueue.js';

const INTERVAL_MS = 30_000;
const startEpoch = Date.now();
const startHrtime = process.hrtime.bigint();

let timer = null;

export function snapshot() {
  const startedAt = process.hrtime.bigint();
  const db = getDb();
  db.prepare('SELECT 1').get();
  const dbLatencyMs = Number(process.hrtime.bigint() - startedAt) / 1e6;

  const queue = queueStats();
  const heapUsedMb = Math.round(process.memoryUsage().heapUsed / 1024 / 1024);
  const dlqPending = countPending();

  const elapsedMs = Number(process.hrtime.bigint() - startHrtime) / 1e6;
  const clockSkewMs = Math.round(Date.now() - startEpoch - elapsedMs);

  const walMode = db.pragma('journal_mode', { simple: true });
  const degraded = dbLatencyMs > 50 || queue.depth > 800 || dlqPending > 50 || heapUsedMb > 512;

  return {
    db: { latencyMs: Number(dbLatencyMs.toFixed(2)), wal: walMode === 'wal' },
    queue,
    dlq: { pending: dlqPending },
    heap: { usedMb: heapUsedMb },
    clock: { skewMs: clockSkewMs, timezone: env.timezone, serverTime: new Date().toISOString() },
    degraded,
  };
}

export function startMonitor() {
  if (timer) return;
  timer = setInterval(() => {
    const health = snapshot();
    if (health.degraded) publish('health.degraded', health);
  }, INTERVAL_MS);
  timer.unref?.();
}

export function stopMonitor() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}
