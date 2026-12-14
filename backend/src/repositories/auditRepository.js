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
