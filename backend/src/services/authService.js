import { randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { AppError } from '../errors.js';
import * as authRepository from '../repositories/authRepository.js';

const ACCESS_KID = 'access-v1';
const REFRESH_KID = 'refresh-v1';

const DURATION_UNITS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

export function parseDuration(value) {
  const match = /^(\d+)\s*([smhd])$/.exec(value);
  if (!match) throw new Error(`Unsupported duration "${value}"`);
  return Number(match[1]) * DURATION_UNITS[match[2]];
}

// Demo accounts from the brief. Passwords are hashed at boot so no plaintext sits in memory after start.
const DEMO_USERS = [
  {
    id: 'usr-admin',
    name: 'Aina Rahman',
    email: 'admin@sudo.ai',
    role: 'Admin',
    password: 'Admin123!',
  },
  {
    id: 'usr-manager',
    name: 'Lim Wei Sheng',
    email: 'manager@sudo.ai',
    role: 'Production Manager',
    password: 'Manager123!',
  },
  {
    id: 'usr-operator',
    name: 'Siti Nurhaliza',
    email: 'operator@sudo.ai',
    role: 'Shop Floor Operator',
    password: 'Operator123!',
  },
];

const users = DEMO_USERS.map(({ password, ...user }) => {
  const salt = randomUUID();
  return { ...user, salt, passwordHash: scryptSync(password, salt, 32).toString('hex') };
});

function verifyPassword(password, user) {
  const candidate = scryptSync(password, user.salt, 32);
  return timingSafeEqual(candidate, Buffer.from(user.passwordHash, 'hex'));
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function createAccessToken(user) {
  return jwt.sign(
    { sub: user.id, name: user.name, email: user.email, role: user.role },
    env.accessSecret,
    { algorithm: 'HS256', keyid: ACCESS_KID, expiresIn: env.accessTtl },
  );
}

function createRefreshToken(user) {
  const jti = randomUUID();
  const expiresAt = new Date(Date.now() + parseDuration(env.refreshTtl)).toISOString();
  authRepository.insertToken({ jti, userId: user.id, expiresAt });
  const token = jwt.sign({ sub: user.id, jti }, env.refreshSecret, {
    algorithm: 'HS256',
    keyid: REFRESH_KID,
    expiresIn: env.refreshTtl,
  });
  return token;
}

function session(user) {
  return {
    user: publicUser(user),
    accessToken: createAccessToken(user),
    refreshToken: createRefreshToken(user),
    csrfToken: randomUUID(),
  };
}

export function login({ email, password }) {
  const user = users.find((candidate) => candidate.email === email);
  if (!user || !verifyPassword(password, user)) {
    throw new AppError(401, 'Email or password is incorrect');
  }
  authRepository.purgeExpired(new Date().toISOString());
  return session(user);
}

export function rotateRefreshToken(refreshToken) {
  let payload;
  try {
    payload = jwt.verify(refreshToken, env.refreshSecret, {
      algorithms: ['HS256'],
      keyid: REFRESH_KID,
    });
  } catch {
    throw new AppError(401, 'Refresh token is invalid or expired');
  }

  const record = authRepository.findToken(payload.jti);
  const user = record && users.find((candidate) => candidate.id === record.user_id);
  if (!user) throw new AppError(401, 'Refresh token is no longer valid');

  if (record.used_at) {
    authRepository.revokeUser(user.id, new Date().toISOString());
    throw new AppError(
      401,
      'Refresh token was already used, every session for this user was revoked',
    );
  }
  if (new Date(record.expires_at) <= new Date())
    throw new AppError(401, 'Refresh token has expired');
  if (!authRepository.markUsed(payload.jti, new Date().toISOString())) {
    throw new AppError(401, 'Refresh token was already used');
  }

  return session(user);
}

export function revokeRefreshToken(refreshToken) {
  try {
    const payload = jwt.verify(refreshToken, env.refreshSecret, {
      algorithms: ['HS256'],
      keyid: REFRESH_KID,
    });
    authRepository.markUsed(payload.jti, new Date().toISOString());
  } catch {
    // Logging out with an unusable token still clears the client cookie.
  }
}
