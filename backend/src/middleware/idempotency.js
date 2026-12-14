import { AppError } from '../errors.js';
import * as idempotencyRepository from '../repositories/idempotencyRepository.js';

export function idempotency(req, res, next) {
  const key = req.get('Idempotency-Key');
  if (!key) return next();

  if (key.length < 8 || key.length > 128) {
    return next(new AppError(400, 'Idempotency-Key must be between 8 and 128 characters'));
  }

  const stored = idempotencyRepository.find(key);
  if (stored) {
    res.setHeader('Idempotent-Replay', 'true');
    return res.status(stored.status_code).json(JSON.parse(stored.response_body));
  }

  const sendJson = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      idempotencyRepository.save({
        key,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        responseBody: JSON.stringify(body),
      });
    }
    return sendJson(body);
  };

  next();
}
