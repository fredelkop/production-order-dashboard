import { ref } from 'vue';
import { defineStore } from 'pinia';
import { api } from '../api/client.js';

const PAGE_LIMIT = 10;

export const useManagementStore = defineStore('managements', () => {
  const rows = ref([]);
  const meta = ref({ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 0 });
  const filters = ref({ q: '', active: '', page: 1, limit: PAGE_LIMIT, sort: '' });
  const loading = ref(false);
  const error = ref('');
  const saving = ref(false);

  async function fetchManagements(patch) {
    if (patch) Object.assign(filters.value, patch);
    const { q, active, page, limit, sort } = filters.value;
    loading.value = true;
    error.value = '';
    try {
      const { data, meta: pageMeta } = await api.managements.list({
        page,
        limit,
        ...(q ? { q } : {}),
        ...(active ? { active } : {}),
        ...(sort ? { sort } : {}),
      });
      rows.value = data;
      meta.value = pageMeta;
    } catch (caught) {
      error.value = caught.message;
      rows.value = [];
    } finally {
      loading.value = false;
    }
  }

  async function save(record) {
    saving.value = true;
    try {
      const { id, code, name, site, dailyCapacity, active } = record;
      const body = { code, name, site, dailyCapacity, active };
      if (id) await api.managements.update(id, body);
      else await api.managements.create(body);
      await fetchManagements();
    } finally {
      saving.value = false;
    }
  }

  async function remove(id) {
    saving.value = true;
    try {
      await api.managements.remove(id);
      await fetchManagements({ page: 1 });
    } finally {
      saving.value = false;
    }
  }

  return { rows, meta, filters, loading, error, saving, fetchManagements, save, remove };
});
