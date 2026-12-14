import env from '../config/env.js';
import { AppError } from '../errors.js';

// Double-submit check for the cookie-authenticated refresh and logout routes.
// Bearer-authenticated requests carry no ambient credential, so CSRF does not apply to them.
export function csrfProtection(req, res, next) {
  if (!env.authEnabled) return next();

  const cookieToken = req.cookies?.csrf_token;
  const headerToken = req.get('X-CSRF-Token');
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(new AppError(403, 'CSRF token is missing or invalid'));
  }
  next();
}
