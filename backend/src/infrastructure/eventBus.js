import { EventEmitter } from 'node:events';

const emitter = new EventEmitter();
emitter.setMaxListeners(500);

const HISTORY_LIMIT = 100;
const history = [];
let sequence = 0;

export function publish(type, data) {
  sequence += 1;
  const event = { id: sequence, type, data, at: new Date().toISOString() };
  history.push(event);
  if (history.length > HISTORY_LIMIT) history.shift();
  emitter.emit('event', event);
  return event;
}

export function subscribe(listener) {
  emitter.on('event', listener);
  return () => emitter.off('event', listener);
}

export function subscriberCount() {
  return emitter.listenerCount('event');
}

export function eventsSince(id = 0) {
  return history.filter((event) => event.id > id);
}

export function latestEventId() {
  return sequence;
}
