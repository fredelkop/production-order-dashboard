import { getDb } from '../config/db.js';

export function find(key) {
  return getDb()
    .prepare(
      'SELECT key, method, path, status_code, response_body, created_at FROM idempotency_keys WHERE key = ?',
    )
    .get(key);
}

export function save({ key, method, path, statusCode, responseBody }) {
  const now = new Date();
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const db = getDb();
  db.prepare('DELETE FROM idempotency_keys WHERE created_at < ?').run(cutoff);
  db.prepare(
    'INSERT OR REPLACE INTO idempotency_keys (key, method, path, status_code, response_body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(key, method, path, statusCode, responseBody, now.toISOString());
}
