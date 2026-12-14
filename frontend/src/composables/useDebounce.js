import { onBeforeUnmount } from 'vue';

/** Trailing-edge debounce: returns `run(fn)`; the last call within `delay` wins. */
export function useDebounce(delay = 250) {
  let timer = null;

  function run(fn) {
    clearTimeout(timer);
    timer = setTimeout(fn, delay);
  }

  onBeforeUnmount(() => clearTimeout(timer));

  return run;
}
