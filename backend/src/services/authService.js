import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { AppError } from '../errors.js';
import { publish } from '../infrastructure/eventBus.js';
import * as loginThrottle from '../infrastructure/loginThrottle.js';
import * as authRepository from '../repositories/authRepository.js';
import * as passwordResetRepository from '../repositories/passwordResetRepository.js';
import * as userRepository from '../repositories/userRepository.js';
import * as googleAuthService from './googleAuthService.js';
import * as mailService from './mailService.js';
import * as passwordService from './passwordService.js';
import * as recaptchaService from './recaptchaService.js';

const ACCESS_KID = 'access-v1';
const REFRESH_KID = 'refresh-v1';
const PENDING_KID = 'pending-v1';
const SIGNUP_KID = 'signup-v1';

const DURATION_UNITS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };

export function parseDuration(value) {
  const match = /^(\d+)\s*([smhd])$/.exec(value);
  if (!match) throw new Error(`Unsupported duration "${value}"`);
  return Number(match[1]) * DURATION_UNITS[match[2]];
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function sameHash(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, status: user.status };
}

function createAccessToken(user, sessionId) {
  return jwt.sign(
    { sub: user.id, sid: sessionId, name: user.name, email: user.email, role: user.role },
    env.accessSecret,
    { algorithm: 'HS256', keyid: ACCESS_KID, expiresIn: env.accessTtl },
  );
}

function createPendingToken(user) {
  return jwt.sign({ sub: user.id, scope: 'pending' }, env.accessSecret, {
    algorithm: 'HS256',
    keyid: PENDING_KID,
    expiresIn: '10m',
  });
}

function createSignupTicket(payload) {
  return jwt.sign({ ...payload, scope: 'signup', jti: randomUUID() }, env.accessSecret, {
    algorithm: 'HS256',
    keyid: SIGNUP_KID,
    expiresIn: '10m',
  });
}

function issueSession(user, meta = {}, familyId = randomUUID()) {
  const now = new Date();
  const sid = randomUUID();
  const refreshToken = jwt.sign({ sub: user.id, sid, typ: 'refresh' }, env.refreshSecret, {
    algorithm: 'HS256',
    keyid: REFRESH_KID,
    expiresIn: env.refreshTtl,
  });

  authRepository.insertSession({
    id: sid,
    userId: user.id,
    familyId,
    refreshHash: hashToken(refreshToken),
    createdAt: now.toISOString(),
    lastActivityAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + parseDuration(env.refreshTtl)).toISOString(),
    ip: meta.ip,
    userAgent: meta.userAgent,
  });

  return {
    user: publicUser(user),
    accessToken: createAccessToken(user, sid),
    refreshToken,
    csrfToken: randomUUID(),
  };
}

function blockByStatus(user) {
  if (user.status === 'approved') return;
  if (user.status === 'pending') {
    throw new AppError(403, 'Your account is waiting for administrator approval', {
      code: 'ACCOUNT_PENDING',
      data: { pendingToken: createPendingToken(user) },
    });
  }
  if (user.status === 'rejected') {
    throw new AppError(403, 'Your registration was not approved', {
      code: 'ACCOUNT_REJECTED',
      data: { reason: user.status_reason },
    });
  }
  throw new AppError(403, 'This account is suspended', { code: 'ACCOUNT_SUSPENDED' });
}

function failLogin(email, ip) {
  const retryAfter = loginThrottle.recordFailure(email, ip);
  if (retryAfter) {
    throw new AppError(429, 'Too many requests, please try again later', { retryAfter });
  }
  throw new AppError(401, 'Email or password is incorrect');
}

// Shared by the browser login and the curl token endpoint so both share one lockout budget.
function verifyCredentials(email, password, ip) {
  const user = userRepository.findByEmail(email);
  if (!user || !user.password_hash) {
    passwordService.verifyDummy(password);
    failLogin(email, ip);
  }
  if (!passwordService.verifyPassword(password, user.password_hash)) {
    failLogin(email, ip);
  }

  loginThrottle.recordSuccess(email, ip);
  return user;
}

export async function login({ email, password, recaptchaToken }, meta = {}) {
  await recaptchaService.verify(recaptchaToken, 'login');

  const user = verifyCredentials(email, password, meta.ip);
  blockByStatus(user);
  userRepository.markLogin(user.id);
  return issueSession(user, meta);
}

// Curl cannot solve a CAPTCHA, so /auth/token takes the same credentials without one. The token
// pair comes back in the body instead of a cookie, which keeps CSRF out of the picture.
export function tokenLogin({ email, password }, meta = {}) {
  const user = verifyCredentials(email, password, meta.ip);
  blockByStatus(user);
  userRepository.markLogin(user.id);
  return tokenResponse(issueSession(user, meta));
}

export function tokenResponse(session) {
  return {
    user: session.user,
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresIn: Math.floor(parseDuration(env.accessTtl) / 1000),
  };
}

const IDLE_TOUCH_MS = 60_000;

export function isIdle(lastActivityAt, now = Date.now()) {
  return now - Date.parse(lastActivityAt) > env.sessionIdleTimeoutMin * 60_000;
}

// A session nobody has used for the idle limit is finished, even if its refresh token has not
// expired yet. Background routes ask for the state without touching it.
export function idleState(sessionId, now = Date.now()) {
  if (!sessionId) return { timedOut: false, touch: false, missing: false };
  const record = authRepository.findSession(sessionId);
  // A purged row means the session was already over; the access token is short-lived either way.
  if (!record) return { timedOut: false, touch: false, missing: true };
  const idleFor = now - Date.parse(record.last_activity_at);
  return {
    timedOut: idleFor > env.sessionIdleTimeoutMin * 60_000,
    touch: idleFor > IDLE_TOUCH_MS,
    missing: false,
  };
}

export async function register({ name, email, password, requestedRole, website, recaptchaToken }) {
  if (website) return { status: 'pending' };

  await recaptchaService.verify(recaptchaToken, 'register');
  passwordService.validatePassword(password, email);

  const existing = userRepository.findByEmail(email);
  if (existing) {
    await mailService.send(mailService.accountExists(existing));
    return { status: 'pending' };
  }

  const user = userRepository.insert({
    id: `usr_${randomUUID()}`,
    email,
    name,
    passwordHash: passwordService.hashPassword(password),
    role: requestedRole,
    requestedRole,
    status: 'pending',
  });

  publish('user.registered', user);
  await mailService.send(mailService.newRegistration(user));
  return { status: 'pending' };
}

export function status(pendingUser) {
  const user = userRepository.findById(pendingUser.id);
  if (!user) throw new AppError(401, 'This account no longer exists', { code: 'ACCOUNT_MISSING' });
  return { status: user.status, role: user.role, reason: user.status_reason ?? undefined };
}

export async function googleLogin({ credential, nonce, recaptchaToken }, meta = {}) {
  await recaptchaService.verify(recaptchaToken, 'google');
  const payload = await googleAuthService.verifyCredential(credential);
  if (payload.nonce !== nonce) {
    throw new AppError(401, 'Google sign-in could not be verified', { code: 'GOOGLE_INVALID' });
  }

  let user =
    userRepository.findByGoogleSub(payload.sub) ?? userRepository.findByEmail(payload.email);
  if (!user) {
    return {
      needsRole: true,
      signupTicket: createSignupTicket({
        email: payload.email,
        googleSub: payload.sub,
        name: payload.name ?? payload.email.split('@')[0],
      }),
    };
  }

  if (!user.google_sub) {
    const wasVerified = Boolean(user.email_verified_at);
    user = userRepository.linkGoogle(user.id, payload.sub, new Date().toISOString());
    if (!wasVerified) {
      // The local password was never proven to belong to this Google account, so drop it.
      userRepository.clearPassword(user.id);
      authRepository.revokeUser(user.id);
    }
  }

  blockByStatus(user);
  userRepository.markLogin(user.id);
  return issueSession(user, meta);
}

const usedSignupTickets = new Map();

function readSignupTicket(ticket) {
  let payload;
  try {
    payload = jwt.verify(ticket, env.accessSecret, {
      algorithms: ['HS256'],
      keyid: SIGNUP_KID,
    });
  } catch {
    throw new AppError(400, 'This sign-up step expired. Try Google sign-in again.', {
      code: 'SIGNUP_TICKET_INVALID',
    });
  }
  if (payload.scope !== 'signup' || usedSignupTickets.has(payload.jti)) {
    throw new AppError(400, 'This sign-up step was already used. Try Google sign-in again.', {
      code: 'SIGNUP_TICKET_INVALID',
    });
  }
  usedSignupTickets.set(payload.jti, Date.now());
  for (const [id, at] of usedSignupTickets) {
    if (Date.now() - at > 15 * 60_000) usedSignupTickets.delete(id);
  }
  return payload;
}

export async function googleComplete({ signupTicket, requestedRole }) {
  const claims = readSignupTicket(signupTicket);
  if (userRepository.findByEmail(claims.email)) {
    throw new AppError(409, 'An account for this email already exists. Sign in instead.', {
      code: 'ACCOUNT_EXISTS',
    });
  }

  const user = userRepository.insert({
    id: `usr_${randomUUID()}`,
    email: claims.email,
    name: claims.name,
    googleSub: claims.googleSub,
    emailVerifiedAt: new Date().toISOString(),
    role: requestedRole,
    requestedRole,
    status: 'pending',
  });

  publish('user.registered', user);
  await mailService.send(mailService.newRegistration(user));
  return { status: 'pending' };
}

// One reset-link implementation: the owner's "forgot password" and an administrator's "send reset"
// both write the same hashed, single-use 30-minute token.
export async function issuePasswordReset(user) {
  passwordResetRepository.invalidateForUser(user.id);
  const token = randomBytes(32).toString('base64url');
  passwordResetRepository.insert({
    id: `pr_${randomUUID()}`,
    userId: user.id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
  });
  const link = `${env.appBaseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  await mailService.send(mailService.passwordReset(user, link));
}

export async function forgot({ email, recaptchaToken }) {
  await recaptchaService.verify(recaptchaToken, 'forgot');
  const user = userRepository.findByEmail(email);

  if (user) await issuePasswordReset(user);

  return { sent: true };
}

export async function reset({ token, password }) {
  const record = passwordResetRepository.findByHash(hashToken(token));
  if (!record || record.used_at || new Date(record.expires_at) <= new Date()) {
    throw new AppError(400, 'This reset link is invalid or has expired', {
      code: 'RESET_INVALID',
    });
  }
  const user = userRepository.findById(record.user_id);
  if (!user)
    throw new AppError(400, 'This reset link is invalid or has expired', { code: 'RESET_INVALID' });

  passwordService.validatePassword(password, user.email);
  userRepository.setPassword(user.id, passwordService.hashPassword(password));
  passwordResetRepository.markUsed(record.id);
  passwordResetRepository.invalidateForUser(user.id);
  authRepository.revokeUser(user.id);
  await mailService.send(mailService.passwordChanged(user));
  return { reset: true };
}

export function readPendingToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.accessSecret, { algorithms: ['HS256'], keyid: PENDING_KID });
  } catch {
    throw new AppError(401, 'This status link has expired. Sign in again.', {
      code: 'PENDING_TOKEN_INVALID',
    });
  }
  if (payload.scope !== 'pending') {
    throw new AppError(401, 'This status link is not valid', { code: 'PENDING_TOKEN_INVALID' });
  }
  return { id: payload.sub };
}

export function rotateRefreshToken(refreshToken, meta = {}) {
  let payload;
  try {
    payload = jwt.verify(refreshToken, env.refreshSecret, {
      algorithms: ['HS256'],
      keyid: REFRESH_KID,
    });
  } catch {
    throw new AppError(401, 'Refresh token is invalid or expired');
  }
  if (payload.typ !== 'refresh') throw new AppError(401, 'Refresh token is invalid or expired');

  const record = authRepository.findSession(payload.sid);
  if (!record) throw new AppError(401, 'Refresh token is no longer valid');

  if (record.revoked_at) {
    authRepository.revokeFamily(record.family_id);
    throw new AppError(
      401,
      'Refresh token was already used, every session for this user was revoked',
    );
  }
  if (!sameHash(hashToken(refreshToken), record.refresh_hash)) {
    authRepository.revokeFamily(record.family_id);
    throw new AppError(401, 'Refresh token is invalid or expired');
  }
  if (new Date(record.expires_at) <= new Date()) {
    throw new AppError(401, 'Refresh token has expired');
  }
  if (isIdle(record.last_activity_at)) {
    throw new AppError(
      401,
      `Session timed out after ${env.sessionIdleTimeoutMin} minutes of inactivity`,
      { code: 'SESSION_IDLE_TIMEOUT' },
    );
  }

  const user = userRepository.findById(record.user_id);
  if (!user) throw new AppError(401, 'Refresh token is no longer valid');
  if (user.status !== 'approved') {
    throw new AppError(401, 'This account is not active', { code: 'ACCOUNT_INACTIVE' });
  }

  authRepository.revokeSession(record.id);
  return issueSession(user, meta, record.family_id);
}

export function revokeRefreshToken(refreshToken) {
  try {
    const payload = jwt.verify(refreshToken, env.refreshSecret, {
      algorithms: ['HS256'],
      keyid: REFRESH_KID,
    });
    authRepository.revokeSession(payload.sid);
  } catch {
    // Logging out with an unusable token still clears the client cookie.
  }
}
