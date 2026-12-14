export class AppError extends Error {
  constructor(status, message, { errors = [], data } = {}) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.errors = errors;
    this.data = data;
  }
}

export class QueueOverflowError extends AppError {
  constructor(limit) {
    super(429, `Job queue is full (${limit} jobs), retry when capacity frees up`);
    this.name = 'QueueOverflowError';
  }
}
