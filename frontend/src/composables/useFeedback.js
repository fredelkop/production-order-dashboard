import { useUiStore } from '../stores/ui.js';

/** Flash alerts for the global toast container. */
export function useFeedback() {
  const ui = useUiStore();
  return {
    success: (title, message = '') => ui.pushAlert('success', title, message),
    info: (title, message = '') => ui.pushAlert('info', title, message),
    error: (caught, fallback = 'That did not work') =>
      ui.pushAlert('error', fallback, caught?.message ?? ''),
  };
}
