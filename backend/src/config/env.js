import path from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile();
} catch {
  // No .env on disk: use the real process environment.
}

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const nodeEnv = process.env.NODE_ENV ?? 'development';
const isTest = nodeEnv === 'test';
const isProduction = nodeEnv === 'production';

function positiveInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a positive integer`);
  return value;
}

function fraction(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1)
    throw new Error(`${name} must be between 0 and 1`);
  return value;
}

function secret(name, devFallback) {
  const value = process.env[name];
  if (value) {
    if (isProduction && value.length < 32)
      throw new Error(`${name} must be at least 32 characters`);
    return value;
  }
  if (isProduction) throw new Error(`${name} is required when NODE_ENV=production`);
  return devFallback;
}

const env = {
  nodeEnv,
  isTest,
  isProduction,
  port: positiveInt('PORT', 3001),
  dbPath: isTest
    ? ':memory:'
    : path.resolve(backendRoot, process.env.DB_PATH ?? './data/production-orders.sqlite'),
  authEnabled: (process.env.AUTH_ENABLED ?? 'true').toLowerCase() !== 'false',
  accessSecret: secret('JWT_ACCESS_SECRET', 'dev-only-access-secret-not-for-production'),
  refreshSecret: secret('JWT_REFRESH_SECRET', 'dev-only-refresh-secret-not-for-production'),
  accessTtl: process.env.ACCESS_TOKEN_TTL ?? '15m',
  refreshTtl: process.env.REFRESH_TOKEN_TTL ?? '7d',
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  rateLimit: {
    windowMs: positiveInt('RATE_LIMIT_WINDOW_MS', 60_000),
    max: positiveInt('RATE_LIMIT_MAX', 300),
    authMax: positiveInt('AUTH_RATE_LIMIT_MAX', 20),
  },
  mesFailureRate: fraction('MES_FAILURE_RATE', 0.1),
  timezone: 'Asia/Kuala_Lumpur',
};

export default env;
