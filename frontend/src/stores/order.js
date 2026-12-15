import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { api } from '../api/client.js';

const PAGE_LIMIT = 10;

export const useOrderStore = defineStore('orders', () => {
  const rows = ref([]);
  const meta = ref({ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 0 });
  const filters = ref({ status: '', q: '', page: 1, limit: PAGE_LIMIT, sort: '' });
  const loading = ref(false);
  const error = ref('');
  const saving = ref(false);
  const busyId = ref(null);
  const counts = ref({ total: 0, pending: 0, inProgress: 0, critical: 0 });
  const countsLoading = ref(false);
  const cloneSeed = ref(null);

  const isEmpty = computed(() => !loading.value && rows.value.length === 0);
  const hasFilters = computed(() => Boolean(filters.value.status || filters.value.q));

  function queryParams() {
    const { status, q, page, limit, sort } = filters.value;
    return {
      page,
      limit,
      ...(status ? { status } : {}),
      ...(q ? { q } : {}),
      ...(sort ? { sort } : {}),
    };
  }

  async function fetchOrders(patch) {
    if (patch) Object.assign(filters.value, patch);
    loading.value = true;
    error.value = '';
    try {
      const { data, meta: pageMeta } = await api.orders.list(queryParams());
      rows.value = data;
      meta.value = pageMeta;
    } catch (caught) {
      error.value = caught.message;
      rows.value = [];
    } finally {
      loading.value = false;
    }
  }

  async function setFilter(patch) {
    Object.assign(filters.value, { page: 1 }, patch);
    await fetchOrders();
  }

  async function loadCounts() {
    countsLoading.value = true;
    try {
      const [all, pending, progress, critical] = await Promise.all([
        api.orders.list({ limit: 1 }),
        api.orders.list({ limit: 1, status: 'Pending' }),
        api.orders.list({ limit: 1, status: 'In Progress' }),
        api.orders.list({ limit: 1, tier: 'Critical' }),
      ]);
      counts.value = {
        total: all.meta.total,
        pending: pending.meta.total,
        inProgress: progress.meta.total,
        critical: critical.meta.total,
      };
    } catch {
      // The table's own error state is the one the user acts on; counts retry with it.
    } finally {
      countsLoading.value = false;
    }
  }

  async function createOrder(payload) {
    saving.value = true;
    try {
      const { data } = await api.orders.create(payload);
      Object.assign(filters.value, { status: '', q: '', page: 1 });
      await Promise.all([fetchOrders(), loadCounts()]);
      return data;
    } finally {
      saving.value = false;
    }
  }

  async function cloneOrder(order) {
    saving.value = true;
    try {
      const { data } = await api.orders.clone(order.id);
      await Promise.all([fetchOrders({ page: 1 }), loadCounts()]);
      cloneSeed.value = {
        productName: data.product_name,
        quantity: String(data.quantity),
        dueDate: data.due_date,
      };
      return data;
    } finally {
      saving.value = false;
    }
  }

  async function updateStatus(order, status) {
    const index = rows.value.findIndex((row) => row.id === order.id);
    if (index === -1) return null;
    const previous = { ...rows.value[index] };
    busyId.value = order.id;
    rows.value[index] = { ...previous, status };
    try {
      const { data } = await api.orders.updateStatus(order.id, {
        status,
        version: previous.version,
      });
      rows.value[index] = data;
      loadCounts();
      return data;
    } catch (caught) {
      // Roll the optimistic change back; a 409 also hands us the latest record.
      rows.value[index] = caught.status === 409 && caught.data ? caught.data : previous;
      throw caught;
    } finally {
      busyId.value = null;
    }
  }

  let syncTimer = null;

  // Delete removes the row now and only lands the request afterwards; Undo restores it in place.
  async function removeOrder(order) {
    const index = rows.value.findIndex((row) => row.id === order.id);
    if (index === -1) return null;
    const snapshot = { order: rows.value[index], index };
    rows.value.splice(index, 1);
    meta.value = { ...meta.value, total: Math.max(0, meta.value.total - 1) };
    try {
      await api.orders.remove(order.id, { version: snapshot.order.version });
      loadCounts();
      return snapshot;
    } catch (caught) {
      rows.value.splice(index, 0, snapshot.order);
      meta.value = { ...meta.value, total: meta.value.total + 1 };
      throw caught;
    }
  }

  async function restoreOrder(snapshot) {
    if (!snapshot) return null;
    const { data } = await api.orders.restore(snapshot.order.id);
    rows.value.splice(Math.min(snapshot.index, rows.value.length), 0, data);
    meta.value = { ...meta.value, total: meta.value.total + 1 };
    loadCounts();
    return data;
  }

  function syncEvent(event) {
    const order = event?.data;
    if (event?.type === 'order.updated' && order) {
      const index = rows.value.findIndex((row) => row.id === order.id);
      if (index !== -1) rows.value[index] = order;
      loadCounts();
      return;
    }
    if (event?.type === 'order.created') {
      loadCounts();
      clearTimeout(syncTimer);
      syncTimer = setTimeout(fetchOrders, 400);
    }
  }

  function consumeCloneSeed() {
    const seed = cloneSeed.value;
    cloneSeed.value = null;
    return seed;
  }

  return {
    rows,
    meta,
    filters,
    loading,
    error,
    saving,
    busyId,
    counts,
    countsLoading,
    cloneSeed,
    isEmpty,
    hasFilters,
    fetchOrders,
    setFilter,
    loadCounts,
    createOrder,
    cloneOrder,
    updateStatus,
    removeOrder,
    restoreOrder,
    syncEvent,
    consumeCloneSeed,
  };
});
