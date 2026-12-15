import env from '../config/env.js';
import * as store from './rateLimitStore.js';

const limits = env.rateLimits;

function accountKey(email, ip) {
  return `${String(email).trim().toLowerCase()}|${ip}`;
}

function ipKey(ip) {
  return `ip|${ip}`;
}

export function retryAfter(email, ip, now = Date.now()) {
  return store.loginLocked(accountKey(email, ip), now) || store.loginLocked(ipKey(ip), now) || 0;
}

export function recordFailure(email, ip, now = Date.now()) {
  return (
    store.recordLoginFailure(
      accountKey(email, ip),
      limits.loginAccount,
      limits.loginWindowMs,
      now,
    ) ||
    store.recordLoginFailure(ipKey(ip), limits.loginIp, limits.loginWindowMs, now) ||
    0
  );
}

export function recordSuccess(email, ip) {
  store.clearLoginFailures(accountKey(email, ip));
}
