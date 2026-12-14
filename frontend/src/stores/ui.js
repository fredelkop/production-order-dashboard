import { computed, ref } from 'vue';
import { defineStore } from 'pinia';

const THEME_KEY = 'sudo.theme';

export const useUiStore = defineStore('ui', () => {
  const theme = ref(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const alerts = ref([]);
  const notifications = ref([]);
  const health = ref({ state: 'unknown', snapshot: null, checkedAt: null });
  let alertId = 0;
  let notificationId = 0;

  const unreadCount = computed(() => notifications.value.filter((item) => !item.read).length);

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
    alerts.value = alerts.value.filter((item) => item.id !== id);
  }

  function pushAlert(kind, title, message = '') {
    const id = (alertId += 1);
    alerts.value.push({ id, kind, title, message });
    setTimeout(() => dismissAlert(id), 5000);
    return id;
  }

  function notify(title, message, kind = 'info') {
    notifications.value.unshift({
      id: (notificationId += 1),
      title,
      message,
      kind,
      at: new Date().toISOString(),
      read: false,
    });
    if (notifications.value.length > 30) notifications.value.length = 30;
  }

  function markAllRead() {
    notifications.value.forEach((item) => {
      item.read = true;
    });
  }

  function setHealth(state, snapshot = null) {
    health.value = { state, snapshot, checkedAt: new Date().toISOString() };
  }

  return {
    theme,
    alerts,
    notifications,
    health,
    unreadCount,
    applyTheme,
    toggleTheme,
    dismissAlert,
    pushAlert,
    notify,
    markAllRead,
    setHealth,
  };
});
