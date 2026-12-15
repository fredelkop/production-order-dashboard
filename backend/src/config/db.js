import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import env from './env.js';
import { seedDatabase } from './seed.js';

const migrationsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

let connection = null;

function migrate(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)',
  );
  const applied = new Set(
    db
      .prepare('SELECT version FROM schema_migrations')
      .all()
      .map((row) => row.version),
  );
  const record = db.prepare(
    'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
  );
  const files = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const version = Number.parseInt(file.split('_')[0], 10);
    if (applied.has(version)) continue;
    db.transaction(() => {
      db.exec(fs.readFileSync(path.join(migrationsDir, file), 'utf8'));
      record.run(version, file, new Date().toISOString());
    })();
  }
}

function open() {
  if (env.dbPath !== ':memory:') fs.mkdirSync(path.dirname(env.dbPath), { recursive: true });
  const db = new Database(env.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  migrate(db);
  return db;
}

export function getDb() {
  if (!connection) {
    connection = open();
    if (!env.isTest) seedDatabase();
  }
  return connection;
}

export function closeDb() {
  if (!connection) return;
  connection.close();
  connection = null;
}

// Used by `npm run db:reset`. Deleting the file is the only honest way to drop every table, index
// and pragma; the fresh connection then migrates and seeds.
export function resetDatabase() {
  if (env.isProduction) throw new Error('db:reset refuses to run when NODE_ENV=production');
  const path = env.dbPath;
  closeDb();
  if (path !== ':memory:') {
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(`${path}${suffix}`, { force: true });
  }
  getDb();
  seedDatabase();
}
