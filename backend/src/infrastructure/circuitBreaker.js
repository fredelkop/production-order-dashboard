import { AppError } from '../errors.js';

export function createCircuitBreaker({
  name,
  failureThreshold = 5,
  resetTimeoutMs = 10_000,
  timeoutMs = 3_000,
} = {}) {
  let state = 'CLOSED';
  let failures = 0;
  let openedAt = 0;

  function withTimeout(promise) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new AppError(503, `${name} timed out after ${timeoutMs}ms`)),
        timeoutMs,
      );
      timer.unref?.();
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error) => {
          clearTimeout(timer);
          reject(error);
        },
      );
    });
  }

  async function run(fn) {
    if (state === 'OPEN') {
      if (Date.now() - openedAt < resetTimeoutMs)
        throw new AppError(503, `${name} circuit is open`);
      state = 'HALF_OPEN';
    }

    try {
      const result = await withTimeout(Promise.resolve().then(fn));
      failures = 0;
      state = 'CLOSED';
      return result;
    } catch (error) {
      failures += 1;
      if (state === 'HALF_OPEN' || failures >= failureThreshold) {
        state = 'OPEN';
        openedAt = Date.now();
      }
      throw error;
    }
  }

  return {
    run,
    state: () => state,
    reset: () => {
      state = 'CLOSED';
      failures = 0;
    },
  };
}
