import { getDb } from '../config/db.js';
import { orderBy } from '../sort.js';

const COLUMNS =
  'id, email, name, password_hash, google_sub, email_verified_at, role, requested_role, status, status_reason, approved_by, approved_at, last_login_at, version, created_at, updated_at';

// Everything an administrator may see: the password hash never leaves the repository.
const PUBLIC_COLUMNS =
  'id, email, name, google_sub, email_verified_at, role, requested_role, status, status_reason, approved_by, approved_at, last_login_at, version, created_at, updated_at';

export function insert(user) {
  const now = user.now ?? new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO users (id, email, name, password_hash, google_sub, email_verified_at, role,
        requested_role, status, status_reason, approved_by, approved_at, last_login_at, version,
        created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?)`,
    )
    .run(
      user.id,
      user.email,
      user.name,
      user.passwordHash ?? null,
      user.googleSub ?? null,
      user.emailVerifiedAt ?? null,
      user.role,
      user.requestedRole ?? null,
      user.status,
      user.statusReason ?? null,
      user.approvedBy ?? null,
      user.approvedAt ?? null,
      now,
      now,
    );
  return findById(user.id);
}

export function findById(id) {
  return getDb().prepare(`SELECT ${COLUMNS} FROM users WHERE id = ?`).get(id);
}

export function findByEmail(email) {
  return getDb().prepare(`SELECT ${COLUMNS} FROM users WHERE email = ?`).get(email);
}

export function findPublicById(id) {
  return getDb().prepare(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ?`).get(id);
}

export function list({ search, status, role, page, limit, sort }) {
  const filters = [];
  const params = [];
  if (status) {
    filters.push('status = ?');
    params.push(status);
  }
  if (role) {
    filters.push('role = ?');
    params.push(role);
  }
  if (search) {
    filters.push("(name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')");
    const like = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    params.push(like, like);
  }
  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  const db = getDb();
  const total = db.prepare(`SELECT COUNT(*) AS total FROM users ${where}`).get(...params).total;
  const rows = db
    .prepare(
      `SELECT ${PUBLIC_COLUMNS} FROM users ${where} ORDER BY ${orderBy('users', sort)} LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, (page - 1) * limit);
  return { rows, total };
}

export function countPending() {
  return getDb().prepare("SELECT COUNT(*) AS total FROM users WHERE status = 'pending'").get()
    .total;
}

/** Returns `{ record, conflict }`: a stale version is a conflict, not a silent overwrite. */
export function update(id, changes) {
  const current = findById(id);
  if (!current) return { record: null, conflict: false };
  if (changes.version !== undefined && changes.version !== current.version) {
    return { record: findPublicById(id), conflict: true };
  }
  const info = getDb()
    .prepare(
      `UPDATE users SET name = ?, role = ?, status = ?, status_reason = ?, approved_by = ?,
        approved_at = ?, version = version + 1, updated_at = ?
       WHERE id = ? AND version = ?`,
    )
    .run(
      changes.name,
      changes.role,
      changes.status,
      changes.statusReason ?? null,
      changes.approvedBy ?? null,
      changes.approvedAt ?? null,
      new Date().toISOString(),
      id,
      current.version,
    );
  return { record: findPublicById(id), conflict: info.changes === 0 };
}

export function remove(id) {
  return getDb().prepare('DELETE FROM users WHERE id = ?').run(id).changes === 1;
}

export function findByGoogleSub(googleSub) {
  return getDb().prepare(`SELECT ${COLUMNS} FROM users WHERE google_sub = ?`).get(googleSub);
}

export function listActiveByRoles(roles) {
  const placeholders = roles.map(() => '?').join(', ');
  return getDb()
    .prepare(
      `SELECT id, email, name, role FROM users WHERE status = 'approved' AND role IN (${placeholders})`,
    )
    .all(...roles);
}

export function setStatus(id, { status, role, reason, approvedBy, approvedAt }) {
  getDb()
    .prepare(
      `UPDATE users SET status = ?, role = COALESCE(?, role), status_reason = ?,
        approved_by = ?, approved_at = ?, version = version + 1, updated_at = ?
       WHERE id = ?`,
    )
    .run(
      status,
      role ?? null,
      reason ?? null,
      approvedBy ?? null,
      approvedAt ?? null,
      new Date().toISOString(),
      id,
    );
  return findById(id);
}

export function setPassword(id, passwordHash) {
  getDb()
    .prepare(
      `UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?),
        version = version + 1, updated_at = ? WHERE id = ?`,
    )
    .run(passwordHash, new Date().toISOString(), new Date().toISOString(), id);
  return findById(id);
}

export function clearPassword(id) {
  getDb()
    .prepare(
      `UPDATE users SET password_hash = NULL, version = version + 1, updated_at = ? WHERE id = ?`,
    )
    .run(new Date().toISOString(), id);
  return findById(id);
}

export function linkGoogle(id, googleSub, verifiedAt) {
  getDb()
    .prepare(
      `UPDATE users SET google_sub = ?, email_verified_at = ?, version = version + 1,
        updated_at = ? WHERE id = ?`,
    )
    .run(googleSub, verifiedAt, new Date().toISOString(), id);
  return findById(id);
}

export function markLogin(id) {
  getDb()
    .prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?')
    .run(new Date().toISOString(), new Date().toISOString(), id);
}

export function countActiveAdmins() {
  return getDb()
    .prepare("SELECT COUNT(*) AS total FROM users WHERE role = 'Admin' AND status = 'approved'")
    .get().total;
}
