import { getDb, resetDatabase } from '../src/config/db.js';
import { seedDatabase } from '../src/config/seed.js';
import * as authRepository from '../src/repositories/authRepository.js';
import * as notificationRepository from '../src/repositories/notificationRepository.js';
import { insert as insertOrder } from '../src/repositories/orderRepository.js';
import * as passwordResetRepository from '../src/repositories/passwordResetRepository.js';
import * as userRepository from '../src/repositories/userRepository.js';
import { runCleanup } from '../src/services/maintenanceService.js';
import { addDays, todayInKualaLumpur } from '../src/services/orderService.js';

const DAY = 86_400_000;

function clearAll() {
  getDb().exec(
    `DELETE FROM notifications;
     DELETE FROM password_resets;
     DELETE FROM sessions;
     DELETE FROM production_orders;
     DELETE FROM idempotency_keys;
     DELETE FROM audit_log;
     DELETE FROM dead_letters;
     DELETE FROM managements;
     DELETE FROM user_audit;
     DELETE FROM users;`,
  );
}

const count = (table, where = '') =>
  getDb().prepare(`SELECT COUNT(*) AS total FROM ${table} ${where}`).get().total;

beforeEach(clearAll);

describe('demo seed', () => {
  it('creates 14 orders with the tier and status coverage the brief asks for', () => {
    seedDatabase();

    expect(count('production_orders')).toBe(14);
    expect(count('managements')).toBe(6);
    expect(count('notifications')).toBe(12);
    expect(count('users')).toBe(8);

    const tiers = Object.fromEntries(
      getDb()
        .prepare(
          'SELECT priority_tier AS tier, COUNT(*) AS total FROM production_orders GROUP BY 1',
        )
        .all()
        .map((row) => [row.tier, row.total]),
    );
    expect(tiers.Critical).toBeGreaterThanOrEqual(2);
    expect(tiers.High).toBeGreaterThanOrEqual(3);
    expect(tiers.Normal).toBeGreaterThanOrEqual(3);

    const statuses = getDb()
      .prepare('SELECT DISTINCT status FROM production_orders')
      .all()
      .map((row) => row.status)
      .sort();
    expect(statuses).toEqual(['Completed', 'In Progress', 'Pending']);

    const overdue = getDb()
      .prepare('SELECT COUNT(*) AS total FROM production_orders WHERE due_date < ?')
      .get(todayInKualaLumpur()).total;
    expect(overdue).toBeGreaterThanOrEqual(1);
  });

  it('spans every account state the admin page has to show', () => {
    seedDatabase();

    const states = getDb()
      .prepare('SELECT status, COUNT(*) AS total FROM users GROUP BY 1')
      .all()
      .map((row) => `${row.status}:${row.total}`)
      .sort();
    expect(states).toEqual(['approved:4', 'pending:2', 'rejected:1', 'suspended:1']);

    const unread = count('notifications', 'WHERE read_at IS NULL');
    expect(unread).toBe(8);
  });

  it('is idempotent: seeding twice keeps the same counts', () => {
    seedDatabase();
    const first = {
      orders: count('production_orders'),
      managements: count('managements'),
      notifications: count('notifications'),
      users: count('users'),
    };

    seedDatabase();

    expect({
      orders: count('production_orders'),
      managements: count('managements'),
      notifications: count('notifications'),
      users: count('users'),
    }).toEqual(first);
  });

  it('keeps due dates relative to today in Asia/Kuala_Lumpur', () => {
    seedDatabase();

    const dueDates = getDb()
      .prepare('SELECT DISTINCT due_date FROM production_orders ORDER BY due_date')
      .all()
      .map((row) => row.due_date);

    const today = todayInKualaLumpur();
    expect(dueDates).toContain(addDays(today, 2));
    expect(dueDates).toContain(addDays(today, -1));
  });
});

describe('db:reset', () => {
  it('rebuilds the schema and leaves no duplicate seed rows', () => {
    resetDatabase();
    const first = {
      orders: count('production_orders'),
      managements: count('managements'),
      users: count('users'),
      notifications: count('notifications'),
    };

    resetDatabase();

    expect({
      orders: count('production_orders'),
      managements: count('managements'),
      users: count('users'),
      notifications: count('notifications'),
    }).toEqual(first);
    expect(getDb().prepare('SELECT COUNT(*) AS total FROM schema_migrations').get().total).toBe(4);
  });
});

describe('retention cleanup', () => {
  it('removes only rows past their retention window', () => {
    const now = new Date();
    const old = (days) => new Date(now.getTime() - days * DAY).toISOString();
    const user = userRepository.insert({
      id: 'usr-cleanup',
      email: 'cleanup@sudo.ai',
      name: 'Cleanup Subject',
      role: 'Shop Floor Operator',
      status: 'approved',
    });

    authRepository.insertSession({
      id: 'ses-expired',
      userId: user.id,
      familyId: 'fam-expired',
      refreshHash: 'hash',
      createdAt: old(60),
      lastActivityAt: old(60),
      expiresAt: old(1),
    });
    passwordResetRepository.insert({
      id: 'pr-expired',
      userId: user.id,
      tokenHash: 'pr-hash',
      expiresAt: old(1),
    });
    getDb()
      .prepare(
        'INSERT INTO idempotency_keys (key, method, path, status_code, response_body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run('stale-key', 'POST', '/api/orders', 201, '{}', old(2));

    const read = notificationRepository.insert({
      userId: user.id,
      type: 'system',
      title: 'Old read notification',
      body: 'Ninety days is the retention window for a notification the user has read',
    });
    getDb()
      .prepare('UPDATE notifications SET read_at = ?, created_at = ? WHERE id = ?')
      .run(old(100), old(100), read.id);
    const unread = notificationRepository.insert({
      userId: user.id,
      type: 'system',
      title: 'Old unread notification',
      body: 'An unread notification is never removed by the cleanup job',
    });
    getDb()
      .prepare('UPDATE notifications SET created_at = ? WHERE id = ?')
      .run(old(200), unread.id);

    const deletedOrder = insertOrder({
      productName: 'Deleted Forty Days Ago',
      quantity: 10,
      status: 'Pending',
      dueDate: addDays(todayInKualaLumpur(), 5),
      priorityScore: 50,
      priorityTier: 'High',
      createdAt: old(45),
    });
    getDb()
      .prepare('UPDATE production_orders SET deleted_at = ? WHERE id = ?')
      .run(old(40), deletedOrder.id);
    const recentOrder = insertOrder({
      productName: 'Deleted Yesterday',
      quantity: 10,
      status: 'Pending',
      dueDate: addDays(todayInKualaLumpur(), 5),
      priorityScore: 50,
      priorityTier: 'High',
      createdAt: old(2),
    });
    getDb()
      .prepare('UPDATE production_orders SET deleted_at = ? WHERE id = ?')
      .run(old(1), recentOrder.id);

    const counts = runCleanup(now);

    expect(counts).toMatchObject({
      sessions: 1,
      passwordResets: 1,
      idempotencyKeys: 1,
      notifications: 1,
      deletedOrders: 1,
    });
    expect(count('sessions')).toBe(0);
    expect(count('password_resets')).toBe(0);
    expect(count('idempotency_keys')).toBe(0);
    expect(count('notifications')).toBe(1);
    expect(count('production_orders')).toBe(1);
    expect(count('users')).toBe(1);
  });
});
