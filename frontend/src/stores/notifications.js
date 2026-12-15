import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { api } from '../api/client.js';

const PAGE_LIMIT = 20;

/** The signed-in user's notification feed. Every change lands in the UI before the request. */
export const useNotificationStore = defineStore('notifications', () => {
  const rows = ref([]);
  const meta = ref({ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 0, unread: 0 });
  const filters = ref({ page: 1, limit: PAGE_LIMIT, sort: 'created_at:desc' });
  const loading = ref(false);
  const error = ref('');

  const unreadCount = computed(() => meta.value.unread ?? 0);
  const empty = computed(() => !loading.value && rows.value.length === 0);
  const sortDescending = computed(() => filters.value.sort !== 'created_at:asc');

  async function fetchNotifications(patch) {
    if (patch) Object.assign(filters.value, patch);
    loading.value = true;
    error.value = '';
    try {
      const { data, meta: pageMeta } = await api.notifications.list(filters.value);
      rows.value = data;
      meta.value = pageMeta;
    } catch (caught) {
      error.value = caught.message;
    } finally {
      loading.value = false;
    }
  }

  async function loadUnreadCount() {
    try {
      const { meta: pageMeta } = await api.notifications.list({ limit: 1 });
      meta.value = { ...meta.value, unread: pageMeta.unread };
    } catch {
      // The badge is decoration; the drawer shows its own error state.
    }
  }

  function patchRow(id, changes) {
    const index = rows.value.findIndex((row) => row.id === id);
    if (index === -1) return null;
    const previous = rows.value[index];
    rows.value[index] = { ...previous, ...changes };
    return { index, previous };
  }

  async function markRead(item) {
    if (item.read_at) return item;
    const snapshot = patchRow(item.id, { read_at: new Date().toISOString() });
    meta.value = { ...meta.value, unread: Math.max(0, unreadCount.value - 1) };
    try {
      const { data } = await api.notifications.read(item.id);
      if (snapshot) rows.value[snapshot.index] = data;
      return data;
    } catch (caught) {
      if (snapshot) rows.value[snapshot.index] = snapshot.previous;
      meta.value = { ...meta.value, unread: unreadCount.value + 1 };
      throw caught;
    }
  }

  async function markAllRead() {
    const previous = rows.value.map((row) => ({ ...row }));
    const previousUnread = unreadCount.value;
    const now = new Date().toISOString();
    rows.value = rows.value.map((row) => (row.read_at ? row : { ...row, read_at: now }));
    meta.value = { ...meta.value, unread: 0 };
    try {
      await api.notifications.readAll();
    } catch (caught) {
      rows.value = previous;
      meta.value = { ...meta.value, unread: previousUnread };
      throw caught;
    }
  }

  async function remove(item) {
    const index = rows.value.findIndex((row) => row.id === item.id);
    if (index === -1) return null;
    const snapshot = { item: rows.value[index], index };
    rows.value.splice(index, 1);
    meta.value = {
      ...meta.value,
      total: Math.max(0, meta.value.total - 1),
      unread: snapshot.item.read_at ? unreadCount.value : Math.max(0, unreadCount.value - 1),
    };
    try {
      await api.notifications.remove(item.id);
      return snapshot;
    } catch (caught) {
      rows.value.splice(index, 0, snapshot.item);
      meta.value = {
        ...meta.value,
        total: meta.value.total + 1,
        unread: unreadCount.value + (snapshot.item.read_at ? 0 : 1),
      };
      throw caught;
    }
  }

  async function restore(snapshot) {
    if (!snapshot) return null;
    const { data } = await api.notifications.restore(snapshot.item.id);
    rows.value.splice(Math.min(snapshot.index, rows.value.length), 0, data);
    meta.value = {
      ...meta.value,
      total: meta.value.total + 1,
      unread: unreadCount.value + (data.read_at ? 0 : 1),
    };
    return data;
  }

  async function setSort(direction) {
    await fetchNotifications({
      sort: direction === 'asc' ? 'created_at:asc' : 'created_at:desc',
      page: 1,
    });
  }

  let syncTimer = null;

  /** New rows arrive through SSE; coalesce a burst into one refresh. */
  function refreshSoon() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      loadUnreadCount();
      if (rows.value.length) fetchNotifications();
    }, 400);
  }

  function reset() {
    rows.value = [];
    meta.value = { total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 0, unread: 0 };
    filters.value = { page: 1, limit: PAGE_LIMIT, sort: 'created_at:desc' };
    loading.value = false;
    error.value = '';
  }

  return {
    rows,
    meta,
    filters,
    loading,
    error,
    unreadCount,
    empty,
    sortDescending,
    fetchNotifications,
    loadUnreadCount,
    markRead,
    markAllRead,
    remove,
    restore,
    setSort,
    refreshSoon,
    reset,
  };
});
