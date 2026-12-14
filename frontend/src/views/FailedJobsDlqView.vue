<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import AppIcon from '../components/AppIcon.vue';
import BaseDialog from '../components/BaseDialog.vue';
import { useAuthStore } from '../stores/auth.js';
import { useDlqStore } from '../stores/dlq.js';
import { useFeedback } from '../composables/useFeedback.js';
import { confirmDestructive } from '../composables/useConfirm.js';
import { formatDateTime, formatNumber } from '../format.js';

const auth = useAuthStore();
const store = useDlqStore();
const feedback = useFeedback();

const statusFilter = ref('');
const inspecting = ref(null);
const dialogOpen = ref(false);

const pendingOnPage = computed(() => store.rows.filter((job) => job.status === 'pending').length);

function load() {
  if (auth.isAdmin) store.fetchJobs();
}

onMounted(load);
watch(() => auth.isAdmin, load);
watch(statusFilter, (value) => store.fetchJobs({ status: value, page: 1 }));

function inspect(job) {
  inspecting.value = job;
  dialogOpen.value = true;
}

function prettyPayload(value) {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value ?? '';
  }
}

function splitId(value = '') {
  return value.length <= 18
    ? { head: value, tail: '' }
    : { head: value.slice(0, 12), tail: value.slice(-6) };
}

async function retry(job) {
  try {
    await store.retry(job);
    feedback.success('Retry queued', `${job.job_type} for ${job.job_id}`);
  } catch (caught) {
    feedback.error(caught, 'Could not retry the job');
  }
}

async function retryAll() {
  const count = pendingOnPage.value;
  try {
    await store.retryPendingOnPage();
    feedback.success(
      `Retried ${count} job${count === 1 ? '' : 's'}`,
      'Check the queue for results.',
    );
  } catch (caught) {
    feedback.error(caught, 'Bulk retry failed');
  }
}

async function purge(job) {
  const confirmed = await confirmDestructive({
    title: 'Purge this dead letter?',
    text: `${job.job_type} for ${job.job_id} will be deleted permanently. The job is not re-run.`,
    confirmLabel: 'Purge',
  });
  if (!confirmed) return;
  try {
    await store.purge(job);
    feedback.success('Dead letter purged', job.job_id);
  } catch (caught) {
    feedback.error(caught, 'Could not purge the dead letter');
  }
}
</script>

<template>
  <div class="page">
    <header class="page__header">
      <div class="page__intro">
        <h1>Dead letters</h1>
        <p class="muted prose">
          Jobs that used every retry. Inspect the payload, retry once the cause is fixed, or purge.
        </p>
      </div>
      <button
        v-if="auth.isAdmin"
        type="button"
        class="btn btn--secondary"
        :disabled="store.bulkRunning || pendingOnPage === 0"
        @click="retryAll"
      >
        <AppIcon name="refresh" />
        Retry pending on this page ({{ pendingOnPage }})
      </button>
    </header>

    <template v-if="auth.isAdmin">
      <div class="toolbar">
        <label class="visually-hidden" for="dlq-status">Filter by status</label>
        <select id="dlq-status" v-model="statusFilter" class="role-select">
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="retried">Retried</option>
        </select>
        <button type="button" class="btn btn--ghost" :disabled="store.loading" @click="load">
          Refresh
        </button>
      </div>

      <p v-if="store.error" class="form__error" role="alert">{{ store.error }}</p>

      <div class="table-card">
        <div v-if="store.loading || store.rows.length" class="table-scroll">
          <table class="table" :aria-busy="store.loading">
            <caption class="visually-hidden">
              Failed jobs in the dead letter queue
            </caption>
            <thead>
              <tr>
                <th scope="col">Job</th>
                <th scope="col">Type</th>
                <th scope="col" class="cell-number">Attempts</th>
                <th scope="col">Status</th>
                <th scope="col">Failed at</th>
                <th scope="col" class="cell-actions">
                  <span class="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody v-if="store.loading">
              <tr v-for="index in 5" :key="`skeleton-${index}`" aria-hidden="true">
                <td v-for="column in 6" :key="column"><div class="skeleton skeleton--row" /></td>
              </tr>
            </tbody>
            <tbody v-else>
              <tr
                v-for="(job, index) in store.rows"
                :key="job.id"
                :style="{ '--i': Math.min(index, 6) }"
              >
                <td class="cell-code" data-label="Job">
                  <span class="mid" :title="job.job_id">
                    <span class="mid__head">{{ splitId(job.job_id).head }}</span>
                    <span class="mid__tail">{{ splitId(job.job_id).tail }}</span>
                  </span>
                </td>
                <td class="mono" data-label="Type">{{ job.job_type }}</td>
                <td class="cell-number" data-label="Attempts">{{ job.attempts }}</td>
                <td data-label="Status">
                  <span
                    class="badge"
                    :class="job.status === 'pending' ? 'badge--critical' : 'badge--completed'"
                  >
                    {{ job.status === 'pending' ? 'Pending' : 'Retried' }}
                  </span>
                </td>
                <td class="cell-date" data-label="Failed at">
                  {{ formatDateTime(job.failed_at) }}
                </td>
                <td class="cell-actions" data-label="Actions">
                  <div class="row-actions">
                    <button
                      type="button"
                      class="btn btn--secondary"
                      :aria-label="`Inspect job ${job.job_id}`"
                      @click="inspect(job)"
                    >
                      Inspect
                    </button>
                    <button
                      v-if="job.status === 'pending'"
                      type="button"
                      class="btn btn--secondary"
                      :disabled="store.busyId === job.id"
                      :aria-label="`Retry job ${job.job_id}`"
                      @click="retry(job)"
                    >
                      Retry
                    </button>
                    <button
                      type="button"
                      class="btn btn--ghost"
                      :disabled="store.busyId === job.id"
                      :aria-label="`Purge job ${job.job_id}`"
                      @click="purge(job)"
                    >
                      <AppIcon name="trash" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-else class="empty">
          <p class="prose"><strong>Nothing in the dead letter queue.</strong></p>
          <p class="prose">
            Jobs that exhaust their retries land here. Nothing to retry right now.
          </p>
        </div>

        <div v-if="store.meta.total" class="pagination">
          <p class="muted">
            Showing {{ store.rows.length }} of {{ formatNumber(store.meta.total) }}
          </p>
          <div class="row">
            <button
              type="button"
              class="btn btn--secondary"
              aria-label="Previous page"
              :disabled="store.meta.page <= 1 || store.loading"
              @click="store.fetchJobs({ page: store.meta.page - 1 })"
            >
              <AppIcon name="chevron-left" />
            </button>
            <span class="muted"
              >Page {{ store.meta.page }} of {{ Math.max(1, store.meta.totalPages) }}</span
            >
            <button
              type="button"
              class="btn btn--secondary"
              aria-label="Next page"
              :disabled="store.meta.page >= store.meta.totalPages || store.loading"
              @click="store.fetchJobs({ page: store.meta.page + 1 })"
            >
              <AppIcon name="chevron-right" />
            </button>
          </div>
        </div>
      </div>
    </template>

    <div v-else class="empty">
      <p class="prose"><strong>Admin role required.</strong></p>
      <p class="prose">Switch the demo role to Admin in the header to inspect dead letters.</p>
    </div>

    <BaseDialog :open="dialogOpen" title="Dead letter detail" @close="dialogOpen = false">
      <template v-if="inspecting">
        <dl class="detail-grid">
          <dt>Job ID</dt>
          <dd class="mono">{{ inspecting.job_id }}</dd>
          <dt>Type</dt>
          <dd class="mono">{{ inspecting.job_type }}</dd>
          <dt>Attempts</dt>
          <dd class="tabular">{{ inspecting.attempts }}</dd>
          <dt>Status</dt>
          <dd>{{ inspecting.status === 'pending' ? 'Pending' : 'Retried' }}</dd>
          <dt>Failed at</dt>
          <dd>{{ formatDateTime(inspecting.failed_at) }}</dd>
        </dl>
        <div>
          <h3>Payload</h3>
          <pre class="code-block">{{ prettyPayload(inspecting.payload) }}</pre>
        </div>
        <div>
          <h3>Failure reason</h3>
          <pre class="code-block">{{ inspecting.error }}</pre>
        </div>
      </template>
      <template #footer>
        <button type="button" class="btn btn--secondary" @click="dialogOpen = false">Close</button>
      </template>
    </BaseDialog>
  </div>
</template>
