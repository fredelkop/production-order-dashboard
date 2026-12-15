<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import BaseDialog from '../components/BaseDialog.vue';
import DataTable from '../components/DataTable.vue';
import MorphButton from '../components/MorphButton.vue';
import RollingNumber from '../components/RollingNumber.vue';
import UserDetailDialog from '../components/UserDetailDialog.vue';
import UserFormDialog from '../components/UserFormDialog.vue';
import { useUserStore } from '../stores/users.js';
import { useDebounce } from '../composables/useDebounce.js';
import { useFeedback } from '../composables/useFeedback.js';
import { useMorphModal } from '../composables/useMorphModal.js';
import { useStagger } from '../composables/useStagger.js';
import { useTableSort } from '../composables/useTableSort.js';
import { confirmDestructive } from '../composables/useConfirm.js';
import { formatDateTime } from '../format.js';

const store = useUserStore();
const feedback = useFeedback();
const debounce = useDebounce(250);
const stagger = useStagger();
const { trigger: dialogTrigger, openWith } = useMorphModal();

const COLUMNS = [
  { key: 'select', label: '', class: 'cell-select' },
  { key: 'name', label: 'Name', field: 'name' },
  { key: 'email', label: 'Email', field: 'email' },
  { key: 'role', label: 'Role', field: 'role' },
  { key: 'status', label: 'Status', field: 'status' },
  { key: 'requested_role', label: 'Requested', field: 'requested_role', class: 'cell-secondary' },
  { key: 'last_login_at', label: 'Last login', field: 'last_login_at', class: 'cell-secondary' },
  { key: 'actions', label: 'Actions', class: 'cell-actions' },
];

const { sort: tableSort, toggle: toggleSort } = useTableSort({
  fields: ['name', 'email', 'role', 'status', 'requested_role', 'last_login_at'],
  onChange: (value) => store.fetchUsers({ sort: value, page: 1 }),
});

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'suspended', label: 'Suspended' },
];
const STATUS_LABEL = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};
const STATUS_BADGE = {
  pending: 'badge--pending',
  approved: 'badge--completed',
  rejected: 'badge--critical',
  suspended: 'badge--high',
};

const query = ref('');
const roleFilter = ref('');
const selected = ref([]);
const formOpen = ref(false);
const editing = ref(null);
const detailOpen = ref(false);
const detail = ref(null);
const detailLoading = ref(false);
const rejectOpen = ref(false);
const rejectIds = ref([]);
const rejectReason = ref('');
const rejectError = ref('');

const pendingSelected = computed(() =>
  store.rows.filter((user) => user.status === 'pending' && selected.value.includes(user.id)),
);

onMounted(() => {
  store.fetchUsers({ sort: tableSort.value, page: 1 });
  store.loadPendingCount();
});

watch(query, (value) => debounce(() => store.fetchUsers({ q: value.trim(), page: 1 })));

function setStatus(status) {
  selected.value = [];
  store.fetchUsers({ status, page: 1 });
}

function setRole(role) {
  selected.value = [];
  store.fetchUsers({ role, page: 1 });
}

function toggleSelected(id) {
  selected.value = selected.value.includes(id)
    ? selected.value.filter((item) => item !== id)
    : [...selected.value, id];
}

async function confirmAdmin(role, name) {
  if (role !== 'Admin') return true;
  return confirmDestructive({
    title: 'Grant Admin access?',
    text: `${name} will be able to manage every user, approve accounts and read dead letters.`,
    confirmLabel: 'Grant Admin',
  });
}

async function run(user, body, done) {
  try {
    await store.updateUser(user.id, { ...body, version: user.version });
    feedback.success(done, user.name);
  } catch (caught) {
    if (caught.status === 409) {
      feedback.error(caught, 'Someone else changed this user. The list has been refreshed.');
      store.fetchUsers();
    } else {
      feedback.error(caught, `Could not update ${user.name}`);
    }
    throw caught;
  }
}

async function approve(user) {
  if (!(await confirmAdmin(user.role, user.name))) return 'skip';
  await run(user, { status: 'approved', role: user.role }, 'Account approved');
}

function rejectOne(user) {
  rejectIds.value = [user.id];
  rejectReason.value = '';
  rejectError.value = '';
  rejectOpen.value = true;
}

async function suspend(user) {
  await run(user, { status: 'suspended' }, 'Account suspended');
}

async function reactivate(user) {
  await run(user, { status: 'approved' }, 'Account reactivated');
}

async function bulkApprove() {
  const users = pendingSelected.value;
  if (!users.length) return;
  if (
    users.some((user) => user.role === 'Admin') &&
    !(await confirmAdmin('Admin', 'One of the selected accounts'))
  ) {
    return;
  }
  const results = await Promise.allSettled(
    users.map((user) => store.updateUser(user.id, { status: 'approved', version: user.version })),
  );
  const failed = results.filter((result) => result.status === 'rejected').length;
  selected.value = [];
  if (failed)
    feedback.error(
      { message: `${failed} of ${users.length} could not be approved` },
      'Bulk approve partly failed',
    );
  else feedback.success(`${users.length} accounts approved`);
  return !failed;
}

function bulkReject() {
  rejectIds.value = pendingSelected.value.map((user) => user.id);
  rejectReason.value = '';
  rejectError.value = '';
  rejectOpen.value = true;
}

async function submitReject() {
  const reason = rejectReason.value.trim();
  if (reason.length < 3) {
    rejectError.value = 'Give a reason of at least 3 characters.';
    return false;
  }
  const targets = store.rows.filter((user) => rejectIds.value.includes(user.id));
  const results = await Promise.allSettled(
    targets.map((user) =>
      store.updateUser(user.id, {
        status: 'rejected',
        statusReason: reason,
        version: user.version,
      }),
    ),
  );
  const failed = results.filter((result) => result.status === 'rejected').length;
  rejectOpen.value = false;
  selected.value = [];
  if (failed)
    feedback.error(
      { message: `${failed} of ${targets.length} could not be rejected` },
      'Bulk reject partly failed',
    );
  else feedback.success(`${targets.length} account${targets.length === 1 ? '' : 's'} rejected`);
  return !failed;
}

function openCreate(event) {
  openWith(event);
  editing.value = null;
  formOpen.value = true;
}

function openEdit(user, event) {
  openWith(event);
  editing.value = user;
  formOpen.value = true;
}

async function submitForm(payload) {
  const grantingAdmin = payload.role === 'Admin' && editing.value?.role !== 'Admin';
  if (grantingAdmin && !(await confirmAdmin('Admin', payload.name))) return 'skip';
  try {
    if (payload.id) {
      await store.updateUser(payload.id, {
        name: payload.name,
        role: payload.role,
        status: payload.status,
        version: payload.version,
      });
      feedback.success('User updated', payload.name);
    } else {
      await store.createUser({
        name: payload.name,
        email: payload.email,
        role: payload.role,
        status: payload.status,
        sendInvite: payload.sendInvite,
      });
      feedback.success('User created', payload.email);
    }
    formOpen.value = false;
  } catch (caught) {
    feedback.error(caught, 'Could not save the user');
    throw caught;
  }
}

async function remove(user) {
  const confirmed = await confirmDestructive({
    title: 'Delete this user?',
    text: `${user.name} (${user.email}) and their sessions will be removed permanently. The audit trail is kept.`,
    confirmLabel: 'Delete user',
  });
  if (!confirmed) return 'skip';
  try {
    await store.removeUser(user.id);
    feedback.success('User deleted', user.email);
  } catch (caught) {
    if (caught.status === 409) store.fetchUsers();
    feedback.error(caught, 'Could not delete the user');
    throw caught;
  }
}

async function openDetail(user) {
  detail.value = user;
  detailOpen.value = true;
  detailLoading.value = true;
  try {
    detail.value = await store.fetchDetail(user.id);
  } catch (caught) {
    feedback.error(caught, 'Could not load the user record');
  } finally {
    detailLoading.value = false;
  }
}

async function sendReset(user) {
  try {
    await store.sendReset(user.id);
    feedback.success('Reset link sent', user.email);
  } catch (caught) {
    feedback.error(caught, 'Could not send the reset link');
    throw caught;
  }
}
</script>

<template>
  <div class="page">
    <header class="page__header">
      <div class="page__intro">
        <h1>Users</h1>
        <p class="muted prose">
          Approve new accounts, set roles and revoke access. A change takes effect immediately.
        </p>
      </div>
      <MorphButton label="New user" icon="plus" @click="openCreate" />
    </header>

    <div class="toolbar">
      <div class="search">
        <AppIcon name="search" class="search__icon" />
        <input
          v-model="query"
          class="search__input"
          type="search"
          aria-label="Search users by name or email"
          placeholder="Search by name or email…"
          autocomplete="off"
          spellcheck="false"
        />
      </div>
      <label class="visually-hidden" for="user-role-filter">Filter by role</label>
      <select
        id="user-role-filter"
        v-model="roleFilter"
        class="role-select"
        @change="setRole(roleFilter)"
      >
        <option value="">All roles</option>
        <option value="Admin">Admin</option>
        <option value="Production Manager">Production Manager</option>
        <option value="Shop Floor Operator">Shop Floor Operator</option>
      </select>
    </div>

    <div class="toolbar toolbar--pills">
      <div class="tabs" role="group" aria-label="Filter by account status">
        <button
          v-for="tab in STATUS_TABS"
          :key="tab.value"
          type="button"
          class="tab"
          :data-text="tab.label"
          :aria-pressed="store.filters.status === tab.value"
          @click="setStatus(tab.value)"
        >
          <span>
            {{ tab.label }}
            <span v-if="tab.value === 'pending' && store.pendingCount" class="tab__count">
              <RollingNumber :value="store.pendingCount" />
            </span>
          </span>
        </button>
      </div>

      <div v-if="pendingSelected.length" class="bulk-bar" role="group" aria-label="Bulk actions">
        <span class="muted">{{ pendingSelected.length }} selected</span>
        <MorphButton variant="secondary" label="Approve selected" :run="bulkApprove" />
        <MorphButton variant="secondary" label="Reject selected" @click="bulkReject" />
      </div>
    </div>

    <p v-if="store.error" class="form__error" role="alert">{{ store.error }}</p>

    <DataTable
      :columns="COLUMNS"
      :rows="store.rows"
      :loading="store.loading"
      :sort="tableSort"
      :view-key="`${store.filters.status}|${store.filters.role}|${store.filters.q}|${store.meta.page}|${tableSort}`"
      caption="User accounts"
      @sort="toggleSort"
    >
      <tr v-for="(user, index) in store.rows" :key="user.id" :style="stagger(index)">
        <td
          class="cell-select"
          :class="{ 'cell-select--empty': user.status !== 'pending' }"
          data-label="Select"
        >
          <input
            v-if="user.status === 'pending'"
            type="checkbox"
            :checked="selected.includes(user.id)"
            :aria-label="`Select ${user.name}`"
            @change="toggleSelected(user.id)"
          />
        </td>
        <td data-label="Name">
          <button type="button" class="link-btn" @click="openDetail(user)">{{ user.name }}</button>
        </td>
        <td class="cell-email" data-label="Email">{{ user.email }}</td>
        <td data-label="Role">
          <span class="badge badge--role">{{ user.role }}</span>
        </td>
        <td data-label="Status">
          <span class="badge" :class="STATUS_BADGE[user.status]">
            {{ STATUS_LABEL[user.status] }}
          </span>
        </td>
        <td class="cell-secondary" data-label="Requested">{{ user.requested_role ?? '' }}</td>
        <td class="cell-secondary cell-date" data-label="Last login">
          {{ user.last_login_at ? formatDateTime(user.last_login_at) : 'Never' }}
        </td>
        <td class="cell-actions" data-label="Actions">
          <div class="row-actions">
            <MorphButton
              v-if="user.status === 'pending'"
              variant="secondary"
              label="Approve"
              done-label="Approved"
              :aria-label="`Approve ${user.name}`"
              :disabled="store.busyId === user.id"
              :run="() => approve(user)"
            />
            <MorphButton
              v-if="user.status === 'pending'"
              variant="secondary"
              label="Reject"
              :aria-label="`Reject ${user.name}`"
              :disabled="store.busyId === user.id"
              @click="rejectOne(user)"
            />
            <MorphButton
              v-if="user.status === 'approved'"
              variant="secondary"
              label="Suspend"
              done-label="Suspended"
              :aria-label="`Suspend ${user.name}`"
              :disabled="store.busyId === user.id"
              :run="() => suspend(user)"
            />
            <MorphButton
              v-if="user.status === 'suspended' || user.status === 'rejected'"
              variant="secondary"
              label="Reactivate"
              done-label="Reactivated"
              :aria-label="`Reactivate ${user.name}`"
              :disabled="store.busyId === user.id"
              :run="() => reactivate(user)"
            />
            <MorphButton
              variant="secondary"
              label="Edit"
              :aria-label="`Edit ${user.name}`"
              @click="openEdit(user, $event)"
            />
            <MorphButton
              variant="ghost"
              icon="trash"
              done-label="User deleted"
              :aria-label="`Delete ${user.name}`"
              :disabled="store.busyId === user.id"
              :run="() => remove(user)"
            />
          </div>
        </td>
      </tr>

      <template #empty>
        <div class="empty">
          <p class="prose"><strong>No accounts match this view.</strong></p>
          <p class="prose">Clear the search, role or status filter to see every account.</p>
        </div>
      </template>

      <template #footer>
        <div v-if="store.rows.length" class="pagination">
          <p class="muted">
            Showing {{ store.rows.length }} of
            <RollingNumber :value="store.meta.total" description="accounts in total" />
            <template v-if="pendingSelected.length">
              · {{ pendingSelected.length }} selected</template
            >
          </p>
          <div class="row">
            <button
              type="button"
              class="btn btn--secondary"
              aria-label="Previous page"
              :disabled="store.meta.page <= 1 || store.loading"
              @click="store.fetchUsers({ page: store.meta.page - 1 })"
            >
              <AppIcon name="chevron-left" />
            </button>
            <span class="muted">
              Page {{ store.meta.page }} of {{ Math.max(1, store.meta.totalPages) }}
            </span>
            <button
              type="button"
              class="btn btn--secondary"
              aria-label="Next page"
              :disabled="store.meta.page >= store.meta.totalPages || store.loading"
              @click="store.fetchUsers({ page: store.meta.page + 1 })"
            >
              <AppIcon name="chevron-right" />
            </button>
          </div>
        </div>
      </template>
    </DataTable>

    <UserFormDialog
      :open="formOpen"
      :user="editing"
      :trigger="dialogTrigger"
      :on-submit="submitForm"
      @close="formOpen = false"
    />

    <UserDetailDialog
      :open="detailOpen"
      :detail="detail"
      :loading="detailLoading"
      :on-reset="sendReset"
      @close="detailOpen = false"
    />

    <BaseDialog :open="rejectOpen" title="Reject the account" @close="rejectOpen = false">
      <p class="prose">
        The applicant is told the reason and cannot sign in. You can reactivate the account later.
      </p>
      <div class="field">
        <label class="field__label" for="reject-reason">Reason</label>
        <textarea
          id="reject-reason"
          v-model="rejectReason"
          class="input"
          rows="3"
          maxlength="300"
          data-autofocus
          :aria-invalid="Boolean(rejectError)"
          aria-describedby="reject-reason-error"
        />
        <p v-show="rejectError" id="reject-reason-error" class="field__error">
          {{ rejectError }}
        </p>
      </div>
      <template #footer>
        <MorphButton variant="danger" label="Reject" done-label="Rejected" :run="submitReject" />
        <button type="button" class="btn btn--ghost" @click="rejectOpen = false">Cancel</button>
      </template>
    </BaseDialog>
  </div>
</template>
