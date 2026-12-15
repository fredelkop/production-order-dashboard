import { ref } from 'vue';
import { defineStore } from 'pinia';
import { api } from '../api/client.js';

const PAGE_LIMIT = 10;

export const useDlqStore = defineStore('dlq', () => {
  const rows = ref([]);
  const meta = ref({ total: 0, page: 1, limit: PAGE_LIMIT, totalPages: 0 });
  const filters = ref({ status: '', page: 1, limit: PAGE_LIMIT, sort: '' });
  const loading = ref(false);
  const error = ref('');
  const busyId = ref(null);
  const bulkRunning = ref(false);

  async function fetchJobs(patch) {
    if (patch) Object.assign(filters.value, patch);
    const { status, page, limit, sort } = filters.value;
    loading.value = true;
    error.value = '';
    try {
      const { data, meta: pageMeta } = await api.dlq.list({
        page,
        limit,
        ...(status ? { status } : {}),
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

  async function retry(job) {
    busyId.value = job.id;
    try {
      await api.dlq.retry(job.id);
      await fetchJobs();
    } finally {
      busyId.value = null;
    }
  }

  async function purge(job) {
    busyId.value = job.id;
    try {
      await api.dlq.remove(job.id);
      await fetchJobs();
    } finally {
      busyId.value = null;
    }
  }

  async function retryPendingOnPage() {
    const pending = rows.value.filter((job) => job.status === 'pending');
    bulkRunning.value = true;
    try {
      await Promise.allSettled(pending.map((job) => api.dlq.retry(job.id)));
      await fetchJobs();
    } finally {
      bulkRunning.value = false;
    }
  }

  return {
    rows,
    meta,
    filters,
    loading,
    error,
    busyId,
    bulkRunning,
    fetchJobs,
    retry,
    purge,
    retryPendingOnPage,
  };
});
