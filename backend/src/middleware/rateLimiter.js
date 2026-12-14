import { rateLimit } from 'express-rate-limit';
import env from '../config/env.js';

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

export const loginLimiter = rateLimit({ ...shared, max: env.rateLimit.authMax });
