import { onBeforeUnmount, ref, watch } from 'vue';
import { api } from '../api/client.js';

const TYPES = ['order.created', 'order.updated', 'job.failed'];

/**
 * Live order feed: SSE through a single-use ticket, long-poll when SSE cannot hold.
 * Reconnects with exponential backoff and asks the caller to resync after a gap.
 */
export function useRealtimeSync({ onEvent, onResync, enabled }) {
  const state = ref('idle');
  let source = null;
  let timer = null;
  let lastEventId = 0;
  let failures = 0;
  let stopped = true;

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function stop() {
    stopped = true;
    clearTimer();
    source?.close();
    source = null;
  }

  function schedule(next) {
    if (stopped) return;
    clearTimer();
    const delay = Math.min(30_000, 1000 * 2 ** Math.max(0, failures - 1));
    timer = setTimeout(next, delay);
  }

  function handle(payload) {
    try {
      const event = JSON.parse(payload);
      if (!Number.isInteger(event.id)) return;
      lastEventId = Math.max(lastEventId, event.id);
      onEvent(event);
    } catch {
      // A malformed frame is not worth tearing the stream down.
    }
  }

  async function connect() {
    if (stopped) return;
    if (typeof EventSource === 'undefined') {
      await poll();
      return;
    }
    try {
      const { data } = await api.events.ticket();
      if (stopped) return;
      source = new EventSource(`/api/events/stream?ticket=${encodeURIComponent(data.ticket)}`);
      source.addEventListener('ready', (frame) => {
        const wasFailing = failures > 0;
        try {
          const ready = JSON.parse(frame.data);
          lastEventId = Math.max(lastEventId, ready.lastEventId ?? 0);
        } catch {
          // Ready payload is informational only.
        }
        failures = 0;
        state.value = 'live';
        if (wasFailing) onResync?.();
      });
      TYPES.forEach((type) => source.addEventListener(type, (frame) => handle(frame.data)));
      source.onerror = () => {
        source?.close();
        source = null;
        failures += 1;
        state.value = failures >= 2 ? 'polling' : 'live';
        schedule(failures >= 2 ? poll : connect);
      };
    } catch {
      failures += 1;
      state.value = 'polling';
      schedule(poll);
    }
  }

  async function poll() {
    if (stopped) return;
    state.value = 'polling';
    try {
      const { data } = await api.events.poll({ since: lastEventId, timeoutMs: 20_000 });
      if (stopped) return;
      failures = 0;
      lastEventId = Math.max(lastEventId, data.lastEventId ?? 0);
      (data.events ?? []).forEach(onEvent);
      clearTimer();
      timer = setTimeout(poll, 0);
    } catch {
      if (stopped) return;
      failures += 1;
      state.value = 'offline';
      schedule(poll);
    }
  }

  watch(
    enabled,
    (on) => {
      if (on) {
        stopped = false;
        failures = 0;
        connect();
      } else {
        stop();
        state.value = 'idle';
      }
    },
    { immediate: true },
  );

  onBeforeUnmount(stop);

  return { state, stop };
}
