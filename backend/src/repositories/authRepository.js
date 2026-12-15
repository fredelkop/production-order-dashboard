import { getDb } from '../config/db.js';

const COLUMNS =
  'id, user_id, family_id, refresh_hash, created_at, last_activity_at, expires_at, revoked_at, ip, user_agent';

export function insertSession(session) {
  getDb()
    .prepare(
      `INSERT INTO sessions (id, user_id, family_id, refresh_hash, created_at, last_activity_at,
        expires_at, revoked_at, ip, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    )
    .run(
      session.id,
      session.userId,
      session.familyId,
      session.refreshHash,
      session.createdAt,
      session.lastActivityAt,
      session.expiresAt,
      session.ip ?? null,
      session.userAgent ?? null,
    );
}

export function findSession(id) {
  return getDb().prepare(`SELECT ${COLUMNS} FROM sessions WHERE id = ?`).get(id);
}

export function revokeSession(id, now = new Date().toISOString()) {
  return (
    getDb()
      .prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL')
      .run(now, id).changes === 1
  );
}

export function revokeFamily(familyId, now = new Date().toISOString()) {
  getDb()
    .prepare('UPDATE sessions SET revoked_at = ? WHERE family_id = ? AND revoked_at IS NULL')
    .run(now, familyId);
}

export function revokeUser(userId, now = new Date().toISOString()) {
  getDb()
    .prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
    .run(now, userId);
}

export function touch(id, now = new Date().toISOString()) {
  getDb().prepare('UPDATE sessions SET last_activity_at = ? WHERE id = ?').run(now, id);
}

export function purgeExpired(now = new Date().toISOString()) {
  getDb().prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
}
