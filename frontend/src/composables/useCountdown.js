import { computed, getCurrentInstance, onBeforeUnmount, ref } from 'vue';

/** A live "Try again in 0:42" countdown for a 429's Retry-After. */
export function useCountdown() {
  const seconds = ref(0);
  let timer = null;

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function start(value) {
    stop();
    seconds.value = Math.max(0, Math.ceil(Number(value) || 0));
    if (!seconds.value) return;
    timer = setInterval(() => {
      seconds.value -= 1;
      if (seconds.value <= 0) stop();
    }, 1000);
  }

  const label = computed(() => {
    const whole = Math.max(0, seconds.value);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  });

  if (getCurrentInstance()) onBeforeUnmount(stop);

  return { seconds, label, active: computed(() => seconds.value > 0), start, stop };
}
