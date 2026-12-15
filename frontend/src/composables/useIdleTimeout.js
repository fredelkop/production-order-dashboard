import { getCurrentInstance, onBeforeUnmount, ref, toValue, watch } from 'vue';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
const STORAGE_KEY = 'sudo.auth.activity';
const CHANNEL = 'sudo.auth';

/**
 * Client half of the 30-minute idle timeout. It compares timestamps instead of counting ticks,
 * so a slept laptop or a throttled background tab still signs out at the right moment.
 */
export function useIdleTimeout({
  enabled,
  onTimeout,
  limitMs = 30 * 60_000,
  warnMs = 29 * 60_000,
}) {
  const warning = ref(false);
  const remaining = ref(0);

  let last = Date.now();
  let lastBroadcast = 0;
  let ticker = null;
  let channel = null;
  let started = false;

  function broadcast(at) {
    channel?.postMessage({ type: 'activity', at });
    try {
      localStorage.setItem(STORAGE_KEY, String(at));
    } catch {
      // Private mode: cross-tab sync degrades to this tab only.
    }
  }

  function activity({ announce = true } = {}) {
    last = Date.now();
    warning.value = false;
    remaining.value = 0;
    if (!announce) return;
    if (last - lastBroadcast < 2000) return;
    lastBroadcast = last;
    broadcast(last);
  }

  function tick() {
    const idle = Date.now() - last;
    if (idle >= limitMs) {
      warning.value = false;
      stop();
      onTimeout?.();
      return;
    }
    if (idle >= warnMs) {
      warning.value = true;
      remaining.value = Math.max(0, Math.ceil((limitMs - idle) / 1000));
    }
  }

  function onActivity() {
    activity();
  }

  function onStorage(event) {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    last = Math.max(last, Number(event.newValue) || 0);
    warning.value = false;
  }

  function onVisibility() {
    if (!document.hidden) tick();
  }

  function start() {
    if (started) return;
    started = true;
    last = Date.now();
    ACTIVITY_EVENTS.forEach((name) =>
      window.addEventListener(name, onActivity, { passive: true }),
    );
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibility);
    try {
      channel = new BroadcastChannel(CHANNEL);
      channel.onmessage = (event) => {
        if (event.data?.type === 'activity') activity({ announce: false });
      };
    } catch {
      channel = null;
    }
    ticker = setInterval(tick, 1000);
  }

  function stop() {
    started = false;
    if (ticker) clearInterval(ticker);
    ticker = null;
    ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity));
    window.removeEventListener('storage', onStorage);
    document.removeEventListener('visibilitychange', onVisibility);
    channel?.close();
    channel = null;
  }

  watch(
    () => toValue(enabled),
    (on) => (on ? start() : stop()),
    { immediate: true },
  );

  if (getCurrentInstance()) onBeforeUnmount(stop);

  return {
    warning,
    remaining,
    activity,
    stop,
  };
}
