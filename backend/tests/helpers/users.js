import fs from 'node:fs';
import path from 'node:path';
import { getDb } from '../../src/config/db.js';
import env from '../../src/config/env.js';
import { resetAll } from '../../src/infrastructure/rateLimitStore.js';
import { insert } from '../../src/repositories/userRepository.js';
import { hashPassword } from '../../src/services/passwordService.js';

export const TEST_ACCOUNTS = {
  admin: {
    id: 'usr-admin',
    name: 'Aina Rahman',
    email: 'admin@sudo.ai',
    role: 'Admin',
    password: 'Admin123!',
  },
  manager: {
    id: 'usr-manager',
    name: 'Lim Wei Sheng',
    email: 'manager@sudo.ai',
    role: 'Production Manager',
    password: 'Manager123!',
  },
  operator: {
    id: 'usr-operator',
    name: 'Siti Nurhaliza',
    email: 'operator@sudo.ai',
    role: 'Shop Floor Operator',
    password: 'Operator123!',
  },
};

export function seedTestUsers() {
  for (const account of Object.values(TEST_ACCOUNTS)) {
    insert({
      id: account.id,
      email: account.email,
      name: account.name,
      passwordHash: hashPassword(account.password),
      emailVerifiedAt: new Date().toISOString(),
      role: account.role,
      status: 'approved',
    });
  }
}

export function uniqueEmail(prefix = 'user') {
  return `${prefix}.${Date.now()}.${Math.random().toString(16).slice(2)}@example.com`;
}

export function resetWorld() {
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
     DELETE FROM users WHERE id NOT IN ('usr-admin', 'usr-manager', 'usr-operator');`,
  );
  resetAll();
  fs.rmSync(env.mail.outboxDir, { recursive: true, force: true });
}

export function mailFiles() {
  if (!fs.existsSync(env.mail.outboxDir)) return [];
  return fs
    .readdirSync(env.mail.outboxDir)
    .filter((file) => file.endsWith('.eml'))
    .sort();
}

export function readLastMail() {
  const files = mailFiles();
  if (!files.length) return null;
  return fs.readFileSync(path.join(env.mail.outboxDir, files.at(-1)), 'utf8');
}

export function cookiesOf(response) {
  const jar = {};
  for (const line of response.headers['set-cookie'] ?? []) {
    const pair = line.split(';')[0];
    const split = pair.indexOf('=');
    jar[pair.slice(0, split)] = pair.slice(split + 1);
  }
  return jar;
}

export function cookieHeader(jar) {
  return `refresh_token=${jar.refresh_token}; csrf_token=${jar.csrf_token}`;
}
