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

function flag(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return raw.toLowerCase() === 'true';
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
  authEnabled: flag('AUTH_ENABLED', true),
  accessSecret: secret('JWT_ACCESS_SECRET', 'dev-only-access-secret-not-for-production'),
  refreshSecret: secret('JWT_REFRESH_SECRET', 'dev-only-refresh-secret-not-for-production'),
  accessTtl: process.env.ACCESS_TOKEN_TTL ?? '15m',
  refreshTtl: process.env.REFRESH_TOKEN_TTL ?? '7d',
  sessionIdleTimeoutMin: positiveInt('SESSION_IDLE_TIMEOUT_MIN', 30),
  appBaseUrl: (process.env.APP_BASE_URL ?? 'http://localhost:5173').replace(/\/+$/, ''),
  bootstrap: {
    email: process.env.ADMIN_BOOTSTRAP_EMAIL ?? 'syazwanmarzuki7103@gmail.com',
    password: process.env.ADMIN_BOOTSTRAP_PASSWORD ?? '',
  },
  demo: {
    // Demo accounts carry a published password, so a production build never seeds them even if
    // SEED_DEMO_USERS is set by mistake.
    users: !isProduction && flag('SEED_DEMO_USERS', true),
    password: process.env.DEMO_PASSWORD ?? 'Demo123!',
  },
  mail: {
    from: process.env.MAIL_FROM ?? 'SuDu AI <syazwanmarzuki7103@gmail.com>',
    host: process.env.SMTP_HOST ?? '',
    port: positiveInt('SMTP_PORT', 587),
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    outboxDir: path.resolve(backendRoot, process.env.MAIL_OUTBOX_DIR ?? '.mail-outbox'),
  },
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? '',
  recaptcha: {
    enabled: flag('RECAPTCHA_ENABLED', false),
    secret: process.env.RECAPTCHA_SECRET_KEY ?? '',
    minScore: fraction('RECAPTCHA_MIN_SCORE', 0.5),
    hostnames: (process.env.RECAPTCHA_HOSTNAMES ?? '')
      .split(',')
      .map((host) => host.trim())
      .filter(Boolean),
    timeoutMs: 3000,
  },
  rateLimits: {
    loginAccount: positiveInt('LOGIN_ACCOUNT_MAX', 5),
    loginIp: positiveInt('LOGIN_IP_MAX', 20),
    loginWindowMs: positiveInt('LOGIN_WINDOW_MS', 15 * 60_000),
    register: positiveInt('REGISTER_MAX', 5),
    registerWindowMs: positiveInt('REGISTER_WINDOW_MS', 60 * 60_000),
    forgotEmail: positiveInt('FORGOT_EMAIL_MAX', 3),
    forgotIp: positiveInt('FORGOT_IP_MAX', 10),
    forgotWindowMs: positiveInt('FORGOT_WINDOW_MS', 60 * 60_000),
    reset: positiveInt('RESET_MAX', 10),
    resetWindowMs: positiveInt('RESET_WINDOW_MS', 60 * 60_000),
  },
  passwordHashN: positiveInt('SCRYPT_N', 2 ** 17),
  corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  rateLimit: {
    windowMs: positiveInt('RATE_LIMIT_WINDOW_MS', 60_000),
    max: positiveInt('RATE_LIMIT_MAX', 300),
  },
  mesFailureRate: fraction('MES_FAILURE_RATE', 0.1),
  timezone: 'Asia/Kuala_Lumpur',
};

// A production build with auth off has no way back except a restart, so it refuses to start.
if (isProduction && !env.authEnabled) {
  throw new Error('AUTH_ENABLED=false is not allowed when NODE_ENV=production');
}
if (env.recaptcha.enabled && !env.recaptcha.secret) {
  throw new Error('RECAPTCHA_SECRET_KEY is required when RECAPTCHA_ENABLED=true');
}

export default env;
