import { getDb } from '../config/db.js';

const COLUMNS =
  'id, email, name, password_hash, google_sub, email_verified_at, role, requested_role, status, status_reason, approved_by, approved_at, last_login_at, version, created_at, updated_at';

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
