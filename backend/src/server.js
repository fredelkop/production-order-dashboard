import { createApp } from './app.js';
import { closeDb } from './config/db.js';
import env from './config/env.js';
import { startMonitor, stopMonitor } from './infrastructure/healthMonitor.js';
import { stop as stopQueue } from './infrastructure/jobQueue.js';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`SuDu AI Production Order API on http://localhost:${env.port} (${env.timezone})`);
});

startMonitor();

function shutdown(signal) {
  console.log(`${signal} received, shutting down`);
  stopMonitor();
  stopQueue();
  server.close(() => {
    closeDb();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection', reason);
});
