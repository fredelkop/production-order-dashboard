import { getDb } from '../config/db.js';
import { orderBy } from '../sort.js';

const COLUMNS = 'id, user_id, type, severity, title, body, link, read_at, deleted_at, created_at';

export function insert(notification) {
  const result = getDb()
    .prepare(
      `INSERT INTO notifications (user_id, type, severity, title, body, link, read_at, deleted_at,
        created_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?)`,
    )
    .run(
      notification.userId,
      notification.type,
      notification.severity ?? 'info',
      notification.title,
      notification.body,
      notification.link ?? null,
      new Date().toISOString(),
    );
  return findById(result.lastInsertRowid, notification.userId);
}

export function findById(id, userId) {
  return getDb()
    .prepare(`SELECT ${COLUMNS} FROM notifications WHERE id = ? AND user_id = ?`)
    .get(id, userId);
}

export function list({ userId, unread = false, page = 1, limit = 20, sort }) {
  const where = 'user_id = ? AND deleted_at IS NULL' + (unread ? ' AND read_at IS NULL' : '');
  const total = getDb()
    .prepare(`SELECT COUNT(*) AS total FROM notifications WHERE ${where}`)
    .get(userId).total;
  const rows = getDb()
    .prepare(
      `SELECT ${COLUMNS} FROM notifications WHERE ${where}
       ORDER BY ${orderBy('notifications', sort)} LIMIT ? OFFSET ?`,
    )
    .all(userId, limit, (page - 1) * limit);
  return { rows, total };
}

export function unreadCount(userId) {
  return getDb()
    .prepare(
      'SELECT COUNT(*) AS total FROM notifications WHERE user_id = ? AND read_at IS NULL AND deleted_at IS NULL',
    )
    .get(userId).total;
}

export function markRead(id, userId) {
  return (
    getDb()
      .prepare(
        'UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL AND deleted_at IS NULL',
      )
      .run(new Date().toISOString(), id, userId).changes === 1
  );
}

export function markAllRead(userId) {
  return getDb()
    .prepare(
      'UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND deleted_at IS NULL',
    )
    .run(new Date().toISOString(), userId).changes;
}

export function softDelete(id, userId) {
  return (
    getDb()
      .prepare(
        'UPDATE notifications SET deleted_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
      )
      .run(new Date().toISOString(), id, userId).changes === 1
  );
}

export function restore(id, userId) {
  return (
    getDb()
      .prepare(
        'UPDATE notifications SET deleted_at = NULL WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL',
      )
      .run(id, userId).changes === 1
  );
}
