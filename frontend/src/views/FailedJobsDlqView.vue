<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import BaseDialog from '../components/BaseDialog.vue';
import DataTable from '../components/DataTable.vue';
import MorphButton from '../components/MorphButton.vue';
import RollingNumber from '../components/RollingNumber.vue';
import { useAuthStore } from '../stores/auth.js';
import { useDlqStore } from '../stores/dlq.js';
import { useFeedback } from '../composables/useFeedback.js';
import { useStagger } from '../composables/useStagger.js';
import { useTableSort } from '../composables/useTableSort.js';
import { confirmDestructive } from '../composables/useConfirm.js';
import { formatDateTime } from '../format.js';

const auth = useAuthStore();
const store = useDlqStore();
const feedback = useFeedback();
const stagger = useStagger();

const COLUMNS = [
  { key: 'job_id', label: 'Job', field: 'job_id', class: 'cell-code' },
  { key: 'job_type', label: 'Type', field: 'job_type' },
  { key: 'attempts', label: 'Attempts', field: 'attempts', class: 'cell-number' },
  { key: 'status', label: 'Status', field: 'status' },
  { key: 'failed_at', label: 'Failed at', field: 'failed_at', class: 'cell-date' },
  { key: 'actions', label: 'Actions', class: 'cell-actions' },
];

const { sort: tableSort, toggle: toggleSort } = useTableSort({
  fields: ['job_id', 'job_type', 'attempts', 'status', 'failed_at'],
  onChange: (value) => store.fetchJobs({ sort: value, page: 1 }),
});

const statusFilter = ref('');
const inspecting = ref(null);
const dialogOpen = ref(false);

const pendingOnPage = computed(() => store.rows.filter((job) => job.status === 'pending').length);

function load() {
  if (auth.isAdmin) store.fetchJobs({ sort: tableSort.value, page: 1 });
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
    throw caught;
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
    throw caught;
  }
}

async function purge(job) {
  const confirmed = await confirmDestructive({
    title: 'Purge this dead letter?',
    text: `${job.job_type} for ${job.job_id} will be deleted permanently. The job is not re-run.`,
    confirmLabel: 'Purge',
  });
  if (!confirmed) return 'skip';
  try {
    await store.purge(job);
    feedback.success('Dead letter purged', job.job_id);
  } catch (caught) {
    feedback.error(caught, 'Could not purge the dead letter');
    throw caught;
  }
}
</script>

<template>
  <div class="page">
    <header class="page__header">
      <div class="page__intro">
        <h1>Dead letter queue (DLQ)</h1>
        <p class="muted prose">
          Jobs that used every retry. Inspect the payload, retry once the cause is fixed, or purge.
        </p>
      </div>
      <MorphButton
        v-if="auth.isAdmin"
        variant="secondary"
        icon="refresh"
        :label="`Retry pending on this page (${pendingOnPage})`"
        done-label="Retries queued"
        :disabled="store.bulkRunning || pendingOnPage === 0"
        :run="retryAll"
      />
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

      <DataTable
        :columns="COLUMNS"
        :rows="store.rows"
        :loading="store.loading"
        :sort="tableSort"
        :view-key="`${store.filters.status}|${store.meta.page}|${tableSort}`"
        caption="Failed jobs in the dead letter queue"
        @sort="toggleSort"
      >
        <tr
          v-for="(job, index) in store.rows"
          :key="job.id"
          :style="stagger(index)"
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
              <MorphButton
                v-if="job.status === 'pending'"
                variant="secondary"
                label="Retry"
                done-label="Queued"
                :aria-label="`Retry job ${job.job_id}`"
                :disabled="store.busyId === job.id"
                :run="() => retry(job)"
              />
              <MorphButton
                variant="ghost"
                icon="trash"
                done-label="Purged"
                :aria-label="`Purge job ${job.job_id}`"
                :disabled="store.busyId === job.id"
                :run="() => purge(job)"
              />
            </div>
          </td>
        </tr>

        <template #empty>
          <div class="empty">
            <p class="prose"><strong>Nothing in the dead letter queue.</strong></p>
            <p class="prose">
              Jobs that exhaust their retries land here. Nothing to retry right now.
            </p>
          </div>
        </template>

        <template #footer>
          <div v-if="store.meta.total" class="pagination">
            <p class="muted">
              Showing {{ store.rows.length }} of
              <RollingNumber :value="store.meta.total" description="dead letters in total" />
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
        </template>
      </DataTable>
    </template>

    <div v-else class="empty">
      <p class="prose"><strong>Admin role required.</strong></p>
      <p class="prose">Ask an administrator for access to dead letters.</p>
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
