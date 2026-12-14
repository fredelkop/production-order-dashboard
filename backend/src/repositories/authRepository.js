import { getDb } from '../config/db.js';

export function insertToken({ jti, userId, expiresAt }) {
  getDb()
    .prepare(
      'INSERT INTO refresh_tokens (jti, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
    )
    .run(jti, userId, expiresAt, new Date().toISOString());
}

export function findToken(jti) {
  return getDb()
    .prepare('SELECT jti, user_id, expires_at, used_at FROM refresh_tokens WHERE jti = ?')
    .get(jti);
}

export function markUsed(jti, usedAt) {
  return (
    getDb()
      .prepare('UPDATE refresh_tokens SET used_at = ? WHERE jti = ? AND used_at IS NULL')
      .run(usedAt, jti).changes === 1
  );
}

export function revokeUser(userId, usedAt) {
  getDb()
    .prepare('UPDATE refresh_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL')
    .run(usedAt, userId);
}

export function purgeExpired(now) {
  getDb().prepare('DELETE FROM refresh_tokens WHERE expires_at < ?').run(now);
}
