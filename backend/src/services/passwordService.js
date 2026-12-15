import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { COMMON_PASSWORDS } from '../../../shared/commonPasswords.js';
import env from '../config/env.js';
import { AppError } from '../errors.js';

const KEY_LENGTH = 64;
const MAX_MEMORY = 256 * 1024 * 1024;
const MIN_LENGTH = 10;
const MAX_LENGTH = 128;

function derive(password, salt, { N, r, p }) {
  return scryptSync(password.normalize('NFKC'), salt, KEY_LENGTH, {
    N,
    r,
    p,
    maxmem: MAX_MEMORY,
  });
}

export function hashPassword(password) {
  const salt = randomBytes(16);
  const params = { N: env.passwordHashN, r: 8, p: 1 };
  const hash = derive(password, salt, params);
  return [
    'scrypt',
    params.N,
    params.r,
    params.p,
    salt.toString('base64'),
    hash.toString('base64'),
  ].join('$');
}

export function verifyPassword(password, stored) {
  if (!stored) return false;
  const [scheme, N, r, p, saltB64, hashB64] = stored.split('$');
  if (scheme !== 'scrypt') return false;
  const expected = Buffer.from(hashB64, 'base64');
  const candidate = derive(password, Buffer.from(saltB64, 'base64'), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
  });
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

// Unknown emails pay the same hashing cost, so timing cannot reveal which accounts exist.
let dummyHash = null;
export function verifyDummy(password) {
  dummyHash ??= hashPassword(randomBytes(16).toString('hex'));
  verifyPassword(password, dummyHash);
}

export function validatePassword(password, email) {
  const value = typeof password === 'string' ? password.normalize('NFKC') : '';
  let message = '';

  if (value.length < MIN_LENGTH) message = `Use at least ${MIN_LENGTH} characters`;
  else if (value.length > MAX_LENGTH) message = `Use no more than ${MAX_LENGTH} characters`;
  else if (COMMON_PASSWORDS.has(value.toLowerCase()))
    message = 'This password is on a list of commonly used passwords. Try something longer';
  else {
    const local = email.split('@')[0]?.toLowerCase() ?? '';
    if (local.length >= 3 && value.toLowerCase().includes(local))
      message = 'Keep your email address out of your password';
  }

  if (message) throw new AppError(400, message, { errors: [{ field: 'password', message }] });
  return value;
}
