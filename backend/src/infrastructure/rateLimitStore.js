const windows = new Map();
const failures = new Map();
const MAX_ENTRIES = 10_000;

function sweep(map, now, expired) {
  if (map.size < MAX_ENTRIES) return;
  for (const [key, entry] of map) if (expired(entry, now)) map.delete(key);
}

export function hit(key, limit, windowMs, now = Date.now()) {
  sweep(windows, now, (entry) => entry.resetAt <= now);
  let bucket = windows.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    windows.set(key, bucket);
  }
  bucket.count += 1;
  return {
    allowed: bucket.count <= limit,
    retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

export function clear(key) {
  windows.delete(key);
}

export function loginLocked(key, now = Date.now()) {
  const entry = failures.get(key);
  if (!entry || entry.lockedUntil <= now) return 0;
  return Math.max(1, Math.ceil((entry.lockedUntil - now) / 1000));
}

export function recordLoginFailure(key, limit, windowMs, now = Date.now()) {
  sweep(failures, now, (entry) => entry.lockedUntil <= now && entry.failures === 0);
  let entry = failures.get(key) ?? { failures: 0, level: 0, lockedUntil: 0, firstAt: now };
  if (now - entry.firstAt > windowMs) {
    entry = { failures: 0, level: entry.level, lockedUntil: 0, firstAt: now };
  }
  entry.failures += 1;
  if (entry.failures >= limit) {
    entry.lockedUntil = now + Math.min(windowMs * 2 ** entry.level, 24 * 60 * 60_000);
    entry.failures = 0;
    entry.level += 1;
  }
  failures.set(key, entry);
  return loginLocked(key, now);
}

export function clearLoginFailures(key) {
  failures.delete(key);
}

export function resetAll() {
  windows.clear();
  failures.clear();
}
