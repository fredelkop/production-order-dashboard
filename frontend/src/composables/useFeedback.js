import { useUiStore } from '../stores/ui.js';

/** Flash alerts for the global toast container. */
export function useFeedback() {
  const ui = useUiStore();
  return {
    success: (title, message = '') => ui.pushAlert('success', title, message),
    info: (title, message = '') => ui.pushAlert('info', title, message),
    /** An Undo toast: the action runs when the user takes it, and the toast then closes. */
    undo: (title, message, run) =>
      ui.pushAlert('info', title, message, { action: { label: 'Undo', run }, duration: 8000 }),
    error: (caught, fallback = 'That did not work') =>
      ui.pushAlert('error', fallback, caught?.message ?? ''),
  };
}
