import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { AppError } from '../errors.js';
import * as authRepository from '../repositories/authRepository.js';
import * as userRepository from '../repositories/userRepository.js';
import * as authService from '../services/authService.js';

const ACCESS_KID = 'access-v1';

// Background traffic (streams, polling, health) must not keep an idle session alive.
export function backgroundTraffic(req, res, next) {
  req.touchesSession = false;
  next();
}

function statusError(user) {
  if (user.status === 'pending')
    return new AppError(403, 'Your account is waiting for administrator approval', {
      code: 'ACCOUNT_PENDING',
    });
  if (user.status === 'rejected')
    return new AppError(403, 'Your registration was not approved', {
      code: 'ACCOUNT_REJECTED',
      data: { reason: user.status_reason },
    });
  return new AppError(403, 'This account is suspended', { code: 'ACCOUNT_SUSPENDED' });
}

export function authenticate(req, res, next) {
  if (!env.authEnabled) {
    req.user = {
      id: 'demo-user',
      name: 'Demo User',
      email: 'demo@sudo.ai',
      role: 'Admin',
      status: 'approved',
    };
    return next();
  }

  const [scheme, token] = (req.get('Authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError(401, 'Authorization header is missing or malformed'));
  }

  let payload;
  try {
    payload = jwt.verify(token, env.accessSecret, {
      algorithms: ['HS256'],
      keyid: ACCESS_KID,
    });
  } catch (error) {
    const message =
      error.name === 'TokenExpiredError' ? 'Access token has expired' : 'Access token is invalid';
    return next(new AppError(401, message));
  }

  // Look the user up on every request so a suspended or deleted account loses access immediately.
  const user = userRepository.findById(payload.sub);
  if (!user)
    return next(new AppError(401, 'This account no longer exists', { code: 'ACCOUNT_MISSING' }));
  if (user.status !== 'approved') return next(statusError(user));

  if (req.touchesSession !== false) {
    const idle = authService.idleState(payload.sid);
    if (idle.timedOut) {
      return next(
        new AppError(
          401,
          `Session timed out after ${env.sessionIdleTimeoutMin} minutes of inactivity`,
          {
            code: 'SESSION_IDLE_TIMEOUT',
          },
        ),
      );
    }
    // One write per minute keeps the session fresh without a write on every request.
    if (idle.touch) authRepository.touch(payload.sid);
  }

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
  };
  req.sessionId = payload.sid;
  next();
}

export function authenticatePending(req, res, next) {
  const [scheme, token] = (req.get('Authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError(401, 'Authorization header is missing or malformed'));
  }
  try {
    const pending = authService.readPendingToken(token);
    const user = userRepository.findById(pending.id);
    if (!user)
      throw new AppError(401, 'This account no longer exists', { code: 'ACCOUNT_MISSING' });
    req.pendingUser = user;
    next();
  } catch (error) {
    next(error);
  }
}
