import { getDb } from '../config/db.js';
import { enqueue, registerHandler } from '../infrastructure/jobQueue.js';

const DAY = 86_400_000;

// Retention keeps the SQLite file from growing without bound: a demo order deleted months ago has
// no value, but one deleted a minute ago is still undoable.
const RETENTION = {
  revokedSession: 30 * DAY,
  usedResetToken: 30 * DAY,
  idempotencyKey: DAY,
  readNotification: 90 * DAY,
  softDeletedRow: 30 * DAY,
};

export function runCleanup(now = new Date()) {
  const before = (ms) => new Date(now.getTime() - ms).toISOString();
  const db = getDb();

  const counts = db.transaction(() => ({
    sessions: db
      .prepare(
        'DELETE FROM sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)',
      )
      .run(now.toISOString(), before(RETENTION.revokedSession)).changes,
    passwordResets: db
      .prepare(
        'DELETE FROM password_resets WHERE expires_at < ? OR (used_at IS NOT NULL AND used_at < ?)',
      )
      .run(now.toISOString(), before(RETENTION.usedResetToken)).changes,
    idempotencyKeys: db
      .prepare('DELETE FROM idempotency_keys WHERE created_at < ?')
      .run(before(RETENTION.idempotencyKey)).changes,
    notifications: db
      .prepare('DELETE FROM notifications WHERE read_at IS NOT NULL AND created_at < ?')
      .run(before(RETENTION.readNotification)).changes,
    deletedNotifications: db
      .prepare('DELETE FROM notifications WHERE deleted_at IS NOT NULL AND deleted_at < ?')
      .run(before(RETENTION.softDeletedRow)).changes,
    deletedOrders: db
      .prepare('DELETE FROM production_orders WHERE deleted_at IS NOT NULL AND deleted_at < ?')
      .run(before(RETENTION.softDeletedRow)).changes,
  }))();

  db.pragma('optimize');
  db.exec('VACUUM');
  return counts;
}

export function registerCleanupJob() {
  registerHandler('maintenance.cleanup', () => runCleanup());
  const timer = setInterval(() => {
    try {
      enqueue('maintenance.cleanup', {});
    } catch {
      // Queue full already means the box is busy; tomorrow's tick will catch up.
    }
  }, DAY);
  timer.unref?.();
}
