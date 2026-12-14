import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import { AppError } from '../errors.js';

const ACCESS_KID = 'access-v1';

export function authenticate(req, res, next) {
  if (!env.authEnabled) {
    req.user = { id: 'demo-user', name: 'Demo User', email: 'demo@sudo.ai', role: 'Admin' };
    return next();
  }

  const [scheme, token] = (req.get('Authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new AppError(401, 'Authorization header is missing or malformed'));
  }

  try {
    const payload = jwt.verify(token, env.accessSecret, {
      algorithms: ['HS256'],
      keyid: ACCESS_KID,
    });
    req.user = { id: payload.sub, name: payload.name, email: payload.email, role: payload.role };
    next();
  } catch (error) {
    const message =
      error.name === 'TokenExpiredError' ? 'Access token has expired' : 'Access token is invalid';
    next(new AppError(401, message));
  }
}
