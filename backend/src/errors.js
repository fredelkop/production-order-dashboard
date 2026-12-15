export class AppError extends Error {
  constructor(status, message, { errors = [], data, code, retryAfter } = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.errors = errors;
    this.data = data;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export class QueueOverflowError extends AppError {
  constructor(limit) {
    super(429, `Job queue is full (${limit} jobs), retry when capacity frees up`);
    this.name = 'QueueOverflowError';
  }
}
