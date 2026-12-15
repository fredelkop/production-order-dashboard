import { getDb } from '../config/db.js';

export function insert({ entity, entityId, action, payload }) {
  getDb()
    .prepare(
      'INSERT INTO audit_log (entity, entity_id, action, payload, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(
      entity,
      String(entityId),
      action,
      payload ? JSON.stringify(payload) : null,
      new Date().toISOString(),
    );
}

export function list({ entityId, limit = 50 }) {
  return getDb()
    .prepare(
      'SELECT id, entity, entity_id, action, payload, created_at FROM audit_log WHERE entity_id = ? ORDER BY id DESC LIMIT ?',
    )
    .all(String(entityId), limit);
}

export function insertUserAudit({ actorId, targetId, action, detail }) {
  getDb()
    .prepare(
      'INSERT INTO user_audit (actor_id, target_id, action, detail, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(
      actorId ?? null,
      targetId,
      action,
      detail ? JSON.stringify(detail) : null,
      new Date().toISOString(),
    );
}

export function listUserAudit(targetId, limit = 50) {
  return getDb()
    .prepare(
      'SELECT id, actor_id, target_id, action, detail, created_at FROM user_audit WHERE target_id = ? ORDER BY id DESC LIMIT ?',
    )
    .all(targetId, limit);
}
