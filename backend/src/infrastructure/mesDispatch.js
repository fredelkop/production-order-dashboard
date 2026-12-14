import env from '../config/env.js';
import { createCircuitBreaker } from './circuitBreaker.js';

export const mesBreaker = createCircuitBreaker({
  name: 'erp-to-mes',
  failureThreshold: 5,
  timeoutMs: 3000,
});

// Stands in for the ERP -> MES hand-off; failures here are what the queue, breaker and DLQ exist for.
export function dispatchToMes(payload) {
  return mesBreaker.run(
    () =>
      new Promise((resolve, reject) => {
        setTimeout(() => {
          if (Math.random() < env.mesFailureRate)
            reject(new Error('MES gateway did not acknowledge the schedule'));
          else resolve({ ...payload, acknowledgedAt: new Date().toISOString() });
        }, 20);
      }),
  );
}
