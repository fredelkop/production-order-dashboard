import { getDb } from '../config/db.js';
import { orderBy } from '../sort.js';

const COLUMNS = 'id, job_id, job_type, payload, error, attempts, status, failed_at, created_at';

export function insert({ jobId, jobType, payload, error, attempts }) {
  const now = new Date().toISOString();
  const info = getDb()
    .prepare(
      `INSERT INTO dead_letters (job_id, job_type, payload, error, attempts, status, failed_at, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
    )
    .run(jobId, jobType, JSON.stringify(payload), error, attempts, now, now);
  return findById(info.lastInsertRowid);
}

export function findById(id) {
  return getDb().prepare(`SELECT ${COLUMNS} FROM dead_letters WHERE id = ?`).get(id);
}

export function list({ status, page, limit, sort }) {
  const where = status ? 'WHERE status = ?' : '';
  const params = status ? [status] : [];
  const db = getDb();
  const total = db
    .prepare(`SELECT COUNT(*) AS total FROM dead_letters ${where}`)
    .get(...params).total;
  const rows = db
    .prepare(
      `SELECT ${COLUMNS} FROM dead_letters ${where} ORDER BY ${orderBy('dlq', sort)} LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, (page - 1) * limit);
  return { rows, total };
}

export function countPending() {
  return getDb()
    .prepare("SELECT COUNT(*) AS total FROM dead_letters WHERE status = 'pending'")
    .get().total;
}

export function markStatus(id, status) {
  return (
    getDb().prepare('UPDATE dead_letters SET status = ? WHERE id = ?').run(status, id).changes === 1
  );
}

export function remove(id) {
  return getDb().prepare('DELETE FROM dead_letters WHERE id = ?').run(id).changes === 1;
}
