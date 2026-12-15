import env from '../config/env.js';
import { AppError } from '../errors.js';
import { createCircuitBreaker } from '../infrastructure/circuitBreaker.js';

const breaker = createCircuitBreaker({
  name: 'recaptcha',
  failureThreshold: 5,
  timeoutMs: 3000,
});

let warned = false;

async function siteverify(token) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.recaptcha.timeoutMs);
  try {
    const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: env.recaptcha.secret, response: token }),
      signal: controller.signal,
    });
    if (!response.ok) throw new AppError(503, 'reCAPTCHA verification is unavailable');
    return response.json();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(503, 'reCAPTCHA verification is unavailable', {
      code: 'RECAPTCHA_UNAVAILABLE',
    });
  } finally {
    clearTimeout(timer);
  }
}

export function resetCircuit() {
  breaker.reset();
}

export async function verify(token, action) {
  if (!env.recaptcha.enabled) {
    if (!warned) {
      console.warn('[recaptcha] RECAPTCHA_ENABLED is false; skipping verification');
      warned = true;
    }
    return;
  }

  if (!token) {
    throw new AppError(400, 'Complete the reCAPTCHA check and try again', {
      code: 'RECAPTCHA_FAILED',
    });
  }

  const result = await breaker.run(() => siteverify(token));
  const hostnameAllowed =
    env.recaptcha.hostnames.length === 0 || env.recaptcha.hostnames.includes(result.hostname);

  if (
    result.success !== true ||
    typeof result.score !== 'number' ||
    result.score < env.recaptcha.minScore ||
    result.action !== action ||
    !hostnameAllowed
  ) {
    throw new AppError(400, 'We could not verify this request. Please try again.', {
      code: 'RECAPTCHA_FAILED',
    });
  }
}
