import { getDb } from '../config/db.js';
import { orderBy } from '../sort.js';

const COLUMNS =
  'id, order_code, product_name, quantity, status, due_date, priority_score, priority_tier, version, created_at, updated_at';

const LIKE_ESCAPE = /[\\%_]/g;

function likePattern(value) {
  return `%${value.replace(LIKE_ESCAPE, '\\$&')}%`;
}

export function findById(id) {
  return getDb()
    .prepare(`SELECT ${COLUMNS} FROM production_orders WHERE id = ? AND deleted_at IS NULL`)
    .get(id);
}

export function count() {
  return getDb()
    .prepare('SELECT COUNT(*) AS total FROM production_orders WHERE deleted_at IS NULL')
    .get().total;
}

export function list({ status, tier, search, page, limit, sort }) {
  const filters = ['deleted_at IS NULL'];
  const params = [];
  if (status) {
    filters.push('status = ?');
    params.push(status);
  }
  if (tier) {
    filters.push('priority_tier = ?');
    params.push(tier);
  }
  if (search) {
    filters.push("(product_name LIKE ? ESCAPE '\\' OR order_code LIKE ? ESCAPE '\\')");
    params.push(likePattern(search), likePattern(search));
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const db = getDb();
  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM production_orders ${where}`)
    .get(...params).total;
  const rows = db
    .prepare(
      `SELECT ${COLUMNS} FROM production_orders ${where} ORDER BY ${orderBy('orders', sort)} LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, (page - 1) * limit);
  return { rows, total };
}

export function findAnyById(id) {
  return getDb()
    .prepare(`SELECT ${COLUMNS}, deleted_at FROM production_orders WHERE id = ?`)
    .get(id);
}

export function existsByName(productName) {
  return Boolean(
    getDb()
      .prepare('SELECT 1 AS hit FROM production_orders WHERE product_name = ? LIMIT 1')
      .get(productName),
  );
}

export function insert(order) {
  const db = getDb();
  return db.transaction(() => {
    const next = db
      .prepare(
        'SELECT COALESCE(MAX(CAST(SUBSTR(order_code, 4) AS INTEGER)), 0) + 1 AS next FROM production_orders',
      )
      .get().next;
    const orderCode = `PO-${String(next).padStart(6, '0')}`;
    const info = db
      .prepare(
        `INSERT INTO production_orders
           (order_code, product_name, quantity, status, due_date, priority_score, priority_tier, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(
        orderCode,
        order.productName,
        order.quantity,
        order.status,
        order.dueDate,
        order.priorityScore,
        order.priorityTier,
        order.createdAt,
        order.createdAt,
      );
    return findById(info.lastInsertRowid);
  })();
}

export function updateStatus(id, status, expectedVersion, updatedAt) {
  const db = getDb();
  const result = expectedVersion
    ? db
        .prepare(
          'UPDATE production_orders SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ? AND deleted_at IS NULL',
        )
        .run(status, updatedAt, id, expectedVersion)
    : db
        .prepare(
          'UPDATE production_orders SET status = ?, version = version + 1, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        )
        .run(status, updatedAt, id);
  return result.changes === 1 ? findById(id) : null;
}

export function softDelete(id, expectedVersion, deletedAt) {
  const db = getDb();
  const result = expectedVersion
    ? db
        .prepare(
          'UPDATE production_orders SET deleted_at = ?, version = version + 1 WHERE id = ? AND version = ? AND deleted_at IS NULL',
        )
        .run(deletedAt, id, expectedVersion)
    : db
        .prepare(
          'UPDATE production_orders SET deleted_at = ?, version = version + 1 WHERE id = ? AND deleted_at IS NULL',
        )
        .run(deletedAt, id);
  return result.changes === 1;
}

export function restore(id, updatedAt) {
  return (
    getDb()
      .prepare(
        'UPDATE production_orders SET deleted_at = NULL, version = version + 1, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL',
      )
      .run(updatedAt, id).changes === 1
  );
}
