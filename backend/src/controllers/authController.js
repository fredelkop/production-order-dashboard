import env from '../config/env.js';
import { AppError } from '../errors.js';
import { ok } from '../envelope.js';
import * as authService from '../services/authService.js';

const REFRESH_COOKIE = 'refresh_token';
const CSRF_COOKIE = 'csrf_token';

function setAuthCookies(res, refreshToken, csrfToken) {
  const maxAge = authService.parseDuration(env.refreshTtl);
  const shared = { sameSite: 'lax', secure: env.isProduction, path: '/', maxAge };
  res.cookie(REFRESH_COOKIE, refreshToken, { ...shared, httpOnly: true });
  res.cookie(CSRF_COOKIE, csrfToken, { ...shared, httpOnly: false });
}

function sessionBody(session) {
  return { user: session.user, accessToken: session.accessToken, csrfToken: session.csrfToken };
}

export function login(req, res) {
  const session = authService.login(req.valid.body);
  setAuthCookies(res, session.refreshToken, session.csrfToken);
  ok(res, sessionBody(session));
}

export function refresh(req, res) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw new AppError(401, 'Refresh cookie is missing');
  const session = authService.rotateRefreshToken(token);
  setAuthCookies(res, session.refreshToken, session.csrfToken);
  ok(res, sessionBody(session));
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
