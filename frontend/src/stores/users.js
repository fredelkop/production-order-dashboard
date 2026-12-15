import { ref } from 'vue';
import { defineStore } from 'pinia';
import { api } from '../api/client.js';

const PAGE_LIMIT = 10;

export const useUserStore = defineStore('users', () => {
  const rows = ref([]);
  const meta = ref({ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 0 });
  const filters = ref({ q: '', status: '', role: '', page: 1, limit: PAGE_LIMIT, sort: '' });
  const loading = ref(false);
  const error = ref('');
  const saving = ref(false);
  const busyId = ref(null);
  const pendingCount = ref(0);

  function queryParams() {
    const { q, status, role, page, limit, sort } = filters.value;
    return {
      page,
      limit,
      ...(q ? { q } : {}),
      ...(status ? { status } : {}),
      ...(role ? { role } : {}),
      ...(sort ? { sort } : {}),
    };
  }

  async function fetchUsers(patch) {
    if (patch) Object.assign(filters.value, patch);
    loading.value = true;
    error.value = '';
    try {
      const { data, meta: pageMeta } = await api.users.list(queryParams());
      rows.value = data;
      meta.value = pageMeta;
    } catch (caught) {
      error.value = caught.message;
      rows.value = [];
    } finally {
      loading.value = false;
    }
  }

  // The header badge reads this: one limit=1 request is cheaper than a count endpoint.
  async function loadPendingCount() {
    try {
      const { meta: pageMeta } = await api.users.list({ status: 'pending', limit: 1 });
      pendingCount.value = pageMeta.total;
    } catch {
      // The badge is decoration; the page's own error state is what the user acts on.
    }
  }

  async function createUser(body) {
    saving.value = true;
    try {
      const { data } = await api.users.create(body);
      await Promise.all([fetchUsers({ page: 1 }), loadPendingCount()]);
      return data;
    } finally {
      saving.value = false;
    }
  }

  async function updateUser(id, body) {
    busyId.value = id;
    try {
      const { data } = await api.users.update(id, body);
      const index = rows.value.findIndex((row) => row.id === id);
      if (index !== -1) rows.value[index] = data;
      loadPendingCount();
      return data;
    } finally {
      busyId.value = null;
    }
  }

  async function fetchDetail(id) {
    const { data } = await api.users.get(id);
    return data;
  }

  async function sendReset(id) {
    busyId.value = id;
    try {
      return await api.users.sendReset(id);
    } finally {
      busyId.value = null;
    }
  }

  async function removeUser(id) {
    busyId.value = id;
    try {
      await api.users.remove(id);
      rows.value = rows.value.filter((row) => row.id !== id);
      meta.value = { ...meta.value, total: Math.max(0, meta.value.total - 1) };
      loadPendingCount();
    } finally {
      busyId.value = null;
    }
  }

  return {
    rows,
    meta,
    filters,
    loading,
    error,
    saving,
    busyId,
    pendingCount,
    fetchUsers,
    loadPendingCount,
    fetchDetail,
    createUser,
    updateUser,
    sendReset,
    removeUser,
  };
});
