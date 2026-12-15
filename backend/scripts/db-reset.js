import { closeDb, getDb, resetDatabase } from '../src/config/db.js';
import env from '../src/config/env.js';

resetDatabase();
const db = getDb();
const count = (table) => db.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total;

console.log(`Reset ${env.dbPath}`);
console.log(
  `orders ${count('production_orders')}, managements ${count('managements')}, users ${count('users')}, notifications ${count('notifications')}`,
);
closeDb();
