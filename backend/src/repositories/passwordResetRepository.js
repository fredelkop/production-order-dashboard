import { getDb } from '../config/db.js';

export function insert({ id, userId, tokenHash, expiresAt }) {
  getDb()
    .prepare(
      `INSERT INTO password_resets (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
    )
    .run(id, userId, tokenHash, expiresAt, new Date().toISOString());
}

export function findByHash(tokenHash) {
  return getDb()
    .prepare(
      `SELECT id, user_id, token_hash, expires_at, used_at, created_at
       FROM password_resets WHERE token_hash = ?`,
    )
    .get(tokenHash);
}

export function markUsed(id, now = new Date().toISOString()) {
  return (
    getDb()
      .prepare('UPDATE password_resets SET used_at = ? WHERE id = ? AND used_at IS NULL')
      .run(now, id).changes === 1
  );
}

export function invalidateForUser(userId, now = new Date().toISOString()) {
  getDb()
    .prepare('UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL')
    .run(now, userId);
}
