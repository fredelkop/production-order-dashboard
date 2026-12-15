import { randomUUID } from 'node:crypto';
import { AppError } from '../errors.js';
import { ok } from '../envelope.js';
import { eventsSince, latestEventId, subscribe } from '../infrastructure/eventBus.js';
import * as authService from '../services/authService.js';

const TICKET_TTL_MS = 30_000;
const HEARTBEAT_MS = 15_000;
const tickets = new Map();

export function issueTicket(req, res) {
  const now = Date.now();
  for (const [id, ticket] of tickets) {
    if (ticket.expiresAt < now) tickets.delete(id);
  }
  const ticket = randomUUID();
  tickets.set(ticket, {
    userId: req.user.id,
    sessionId: req.sessionId,
    expiresAt: now + TICKET_TTL_MS,
  });
  ok(res, { ticket, expiresInMs: TICKET_TTL_MS });
}

export function stream(req, res) {
  const ticketId = typeof req.query.ticket === 'string' ? req.query.ticket : '';
  const ticket = tickets.get(ticketId);
  if (!ticket || ticket.expiresAt < Date.now()) {
    throw new AppError(401, 'Stream ticket is missing, expired or already used');
  }
  tickets.delete(ticketId);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 5000\n\n');
  res.write(`event: ready\ndata: ${JSON.stringify({ lastEventId: latestEventId() })}\n\n`);

  const unsubscribe = subscribe((event) => {
    res.write(`id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  });
  const stop = () => {
    clearInterval(heartbeat);
    unsubscribe();
    res.end();
  };
  // The heartbeat is also where an idle session is noticed: a stream must not outlive its session.
  const heartbeat = setInterval(() => {
    const state = authService.idleState(ticket.sessionId);
    if (state.timedOut || state.missing) return stop();
    res.write(': heartbeat\n\n');
  }, HEARTBEAT_MS);

  req.on('close', stop);
}

export function poll(req, res) {
  const { since, timeoutMs } = req.valid.query;
  const pending = eventsSince(since);
  if (pending.length || timeoutMs === 0) {
    return ok(res, { events: pending, lastEventId: latestEventId() });
  }

  let settled = false;
  const finish = (events) => {
    if (settled) return;
    settled = true;
    unsubscribe();
    clearTimeout(timer);
    req.off('close', onClose);
    if (!res.headersSent) ok(res, { events, lastEventId: latestEventId() });
  };

  const unsubscribe = subscribe((event) => finish([event]));
  const timer = setTimeout(() => finish([]), timeoutMs);
  timer.unref?.();
  const onClose = () => {
    if (settled) return;
    settled = true;
    unsubscribe();
    clearTimeout(timer);
  };
  req.on('close', onClose);
}
