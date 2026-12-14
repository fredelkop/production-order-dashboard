import env from '../config/env.js';
import { AppError } from '../errors.js';

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!env.authEnabled) return next();
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError(403, `This action is limited to ${roles.join(' or ')}`));
    }
    next();
  };
}
