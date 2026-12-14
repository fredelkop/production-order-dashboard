import { ok } from '../envelope.js';
import { subscriberCount } from '../infrastructure/eventBus.js';
import { snapshot } from '../infrastructure/healthMonitor.js';

export function get(req, res) {
  ok(res, {
    ...snapshot(),
    subscribers: subscriberCount(),
    uptimeSeconds: Math.round(process.uptime()),
  });
}
