import env from '../config/env.js';
import { AppError } from '../errors.js';
import { accepted, ok } from '../envelope.js';
import * as authService from '../services/authService.js';

const REFRESH_COOKIE = 'refresh_token';
const CSRF_COOKIE = 'csrf_token';

function sessionMeta(req) {
  return { ip: req.ip, userAgent: req.get('user-agent') };
}

function setAuthCookies(res, refreshToken, csrfToken) {
  const maxAge = authService.parseDuration(env.refreshTtl);
  const shared = { sameSite: 'lax', secure: env.isProduction, path: '/', maxAge };
  res.cookie(REFRESH_COOKIE, refreshToken, { ...shared, httpOnly: true });
  res.cookie(CSRF_COOKIE, csrfToken, { ...shared, httpOnly: false });
}

function sessionBody(session) {
  return { user: session.user, accessToken: session.accessToken, csrfToken: session.csrfToken };
}

export async function login(req, res) {
  const session = await authService.login(req.valid.body, sessionMeta(req));
  setAuthCookies(res, session.refreshToken, session.csrfToken);
  ok(res, sessionBody(session));
}

export async function register(req, res) {
  const result = await authService.register(req.valid.body);
  accepted(res, result);
}

export function status(req, res) {
  ok(res, authService.status(req.pendingUser));
}

export async function google(req, res) {
  const result = await authService.googleLogin(req.valid.body, sessionMeta(req));
  if (result.needsRole) return ok(res, result);
  setAuthCookies(res, result.refreshToken, result.csrfToken);
  ok(res, sessionBody(result));
}

export async function googleComplete(req, res) {
  const result = await authService.googleComplete(req.valid.body);
  accepted(res, result);
}

export async function forgot(req, res) {
  await authService.forgot(req.valid.body);
  accepted(res, { sent: true });
}

export async function reset(req, res) {
  const result = await authService.reset(req.valid.body);
  ok(res, result);
}

export function refresh(req, res) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw new AppError(401, 'Refresh cookie is missing');
  const session = authService.rotateRefreshToken(token, sessionMeta(req));
  setAuthCookies(res, session.refreshToken, session.csrfToken);
  ok(res, sessionBody(session));
}

export function token(req, res) {
  ok(res, authService.tokenLogin(req.valid.body, sessionMeta(req)));
}

export function tokenRefresh(req, res) {
  const session = authService.rotateRefreshToken(req.valid.body.refreshToken, sessionMeta(req));
  ok(res, authService.tokenResponse(session));
}

export function logout(req, res) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (token) authService.revokeRefreshToken(token);
  res.clearCookie(REFRESH_COOKIE, { path: '/' });
  res.clearCookie(CSRF_COOKIE, { path: '/' });
  ok(res, { loggedOut: true });
}

export function me(req, res) {
  ok(res, req.user);
}
