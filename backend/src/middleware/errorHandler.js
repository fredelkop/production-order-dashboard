import { randomUUID } from 'node:crypto';
import env from '../config/env.js';
import { AppError } from '../errors.js';

export function requestContext(req, res, next) {
  req.correlationId = (req.get('X-Correlation-Id') ?? '').slice(0, 64) || randomUUID();
  res.setHeader('X-Correlation-Id', req.correlationId);
  res.setHeader('X-Server-Time', new Date().toISOString());
  res.setHeader('X-Server-Timezone', env.timezone);
  next();
}

export function notFound(req, res, next) {
  next(new AppError(404, `Route ${req.method} ${req.originalUrl} does not exist`));
}

export function errorHandler(error, req, res, _next) {
  const correlationId = req.correlationId ?? randomUUID();
  const body = {
    success: false,
    message: 'Something went wrong on our side',
    errors: [],
    correlationId,
  };

  if (error instanceof AppError) {
    body.message = error.message;
    body.errors = error.errors;
    if (error.code) body.code = error.code;
    if (error.data !== undefined) body.data = error.data;
    if (error.retryAfter) res.setHeader('Retry-After', String(error.retryAfter));
  } else if (error.type === 'entity.parse.failed') {
    error.status = 400;
    body.message = 'Request body is not valid JSON';
  } else if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    error.status = 409;
    body.message = 'A record with those details already exists';
  } else {
    error.status = 500;
    console.error(`[${correlationId}]`, error);
  }

  res.status(error.status ?? 500).json(body);
}
