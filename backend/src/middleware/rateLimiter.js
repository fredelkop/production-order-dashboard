import { rateLimit } from 'express-rate-limit';
import env from '../config/env.js';
import { hit } from '../infrastructure/rateLimitStore.js';
import * as loginThrottle from '../infrastructure/loginThrottle.js';

function limited(message) {
  return (req, res) => {
    res.status(429).json({ success: false, message, errors: [], correlationId: req.correlationId });
  };
}

const shared = {
  windowMs: env.rateLimit.windowMs,
  standardHeaders: 'draft-7',
  legacyHeaders: true,
  handler: limited('Too many requests, please retry shortly'),
};

export const apiLimiter = rateLimit({ ...shared, max: env.rateLimit.max });

function tooMany(req, res, retryAfter) {
  res.setHeader('Retry-After', String(retryAfter));
  return res.status(429).json({
    success: false,
    message: 'Too many requests, please try again later',
    errors: [],
    correlationId: req.correlationId,
  });
}

export function windowLimiter({ limit, windowMs, key }) {
  return (req, res, next) => {
    const id = key(req);
    if (!id) return next();
    const result = hit(id, limit, windowMs);
    if (!result.allowed) return tooMany(req, res, result.retryAfterSec);
    next();
  };
}

export function loginLimiter(req, res, next) {
  const email = String(req.body?.email ?? '');
  const retryAfter = loginThrottle.retryAfter(email, req.ip);
  if (retryAfter) return tooMany(req, res, retryAfter);
  next();
}

const bodyEmail = (req) =>
  String(req.body?.email ?? '')
    .trim()
    .toLowerCase() || null;

export const registerLimiter = windowLimiter({
  limit: env.rateLimits.register,
  windowMs: env.rateLimits.registerWindowMs,
  key: (req) => req.ip,
});

export const googleLimiter = windowLimiter({
  limit: env.rateLimits.loginIp,
  windowMs: env.rateLimits.loginWindowMs,
  key: (req) => req.ip,
});

export const forgotEmailLimiter = windowLimiter({
  limit: env.rateLimits.forgotEmail,
  windowMs: env.rateLimits.forgotWindowMs,
  key: bodyEmail,
});

export const forgotIpLimiter = windowLimiter({
  limit: env.rateLimits.forgotIp,
  windowMs: env.rateLimits.forgotWindowMs,
  key: (req) => req.ip,
});

export const resetLimiter = windowLimiter({
  limit: env.rateLimits.reset,
  windowMs: env.rateLimits.resetWindowMs,
  key: (req) => req.ip,
});

// Curl access cannot solve a CAPTCHA, so it gets the same per-IP ceiling as a password login.
export const tokenLimiter = windowLimiter({
  limit: env.rateLimits.loginIp,
  windowMs: env.rateLimits.loginWindowMs,
  key: (req) => req.ip,
});
