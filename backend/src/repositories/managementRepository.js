import { getDb } from '../config/db.js';
import { orderBy } from '../sort.js';

const COLUMNS = 'id, code, name, site, daily_capacity, active, created_at, updated_at';

export function findById(id) {
  return getDb().prepare(`SELECT ${COLUMNS} FROM managements WHERE id = ?`).get(id);
}

export function findByCode(code) {
  return getDb().prepare(`SELECT ${COLUMNS} FROM managements WHERE code = ?`).get(code);
}

export function list({ search, active, page, limit, sort }) {
  const filters = [];
  const params = [];
  if (search) {
    filters.push("(name LIKE ? ESCAPE '\\' OR code LIKE ? ESCAPE '\\')");
    const like = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    params.push(like, like);
  }
  if (active !== undefined) {
    filters.push('active = ?');
    params.push(active ? 1 : 0);
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const db = getDb();
  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM managements ${where}`)
    .get(...params).total;
  const rows = db
    .prepare(
      `SELECT ${COLUMNS} FROM managements ${where} ORDER BY ${orderBy('managements', sort)} LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, (page - 1) * limit);
  return { rows, total };
}

export function insert(record) {
  const now = new Date().toISOString();
  const info = getDb()
    .prepare(
      `INSERT INTO managements (code, name, site, daily_capacity, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      record.code,
      record.name,
      record.site,
      record.dailyCapacity,
      record.active ? 1 : 0,
      now,
      now,
    );
  return findById(info.lastInsertRowid);
}

export function update(id, changes) {
  const current = findById(id);
  if (!current) return null;
  const next = {
    name: changes.name ?? current.name,
    site: changes.site ?? current.site,
    dailyCapacity: changes.dailyCapacity ?? current.daily_capacity,
    active: changes.active ?? current.active === 1,
  };
  getDb()
    .prepare(
      'UPDATE managements SET name = ?, site = ?, daily_capacity = ?, active = ?, updated_at = ? WHERE id = ?',
    )
    .run(
      next.name,
      next.site,
      next.dailyCapacity,
      next.active ? 1 : 0,
      new Date().toISOString(),
      id,
    );
  return findById(id);
}

export function remove(id) {
  return getDb().prepare('DELETE FROM managements WHERE id = ?').run(id).changes === 1;
}
