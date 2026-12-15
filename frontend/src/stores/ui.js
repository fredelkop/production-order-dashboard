import { ref } from 'vue';
import { defineStore } from 'pinia';

const THEME_KEY = 'sudo.theme';

export const useUiStore = defineStore('ui', () => {
  const theme = ref(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const alerts = ref([]);
  const health = ref({ state: 'unknown', snapshot: null, checkedAt: null });
  const timers = new Map();
  let alertId = 0;

  function applyTheme(value) {
    theme.value = value;
    document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem(THEME_KEY, value);
    } catch {
      // Private mode: the theme still applies for this session.
    }
  }

  function toggleTheme() {
    applyTheme(theme.value === 'dark' ? 'light' : 'dark');
  }

  function dismissAlert(id) {
    const timer = timers.get(id);
    if (timer) clearTimeout(timer);
    timers.delete(id);
    alerts.value = alerts.value.filter((item) => item.id !== id);
  }

  function pushAlert(kind, title, message = '', { action = null, duration = 5000 } = {}) {
    const id = (alertId += 1);
    alerts.value.push({ id, kind, title, message, action });
    timers.set(
      id,
      setTimeout(() => dismissAlert(id), duration),
    );
    return id;
  }

  function runAlertAction(alert) {
    dismissAlert(alert.id);
    alert.action?.run?.();
  }

  function setHealth(state, snapshot = null) {
    health.value = { state, snapshot, checkedAt: new Date().toISOString() };
  }

  return {
    theme,
    alerts,
    health,
    applyTheme,
    toggleTheme,
    dismissAlert,
    pushAlert,
    runAlertAction,
    setHealth,
  };
});
