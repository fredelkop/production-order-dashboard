<script setup>
import { nextTick, reactive, ref, watch } from 'vue';
import BaseDialog from '../components/BaseDialog.vue';
import DataTable from '../components/DataTable.vue';
import MorphButton from '../components/MorphButton.vue';
import RollingNumber from '../components/RollingNumber.vue';
import { useAuthStore } from '../stores/auth.js';
import { useManagementStore } from '../stores/management.js';
import { useDebounce } from '../composables/useDebounce.js';
import { useFeedback } from '../composables/useFeedback.js';
import { useMorphModal } from '../composables/useMorphModal.js';
import { useStagger } from '../composables/useStagger.js';
import { useTableSort } from '../composables/useTableSort.js';
import { confirmDestructive } from '../composables/useConfirm.js';
import { formatNumber } from '../format.js';

const auth = useAuthStore();
const store = useManagementStore();
const feedback = useFeedback();
const debounce = useDebounce(250);
const stagger = useStagger();
const { trigger: dialogTrigger, openWith } = useMorphModal();

const COLUMNS = [
  { key: 'code', label: 'Code', field: 'code', class: 'cell-code' },
  { key: 'name', label: 'Name', field: 'name' },
  { key: 'site', label: 'Site', field: 'site' },
  { key: 'daily_capacity', label: 'Daily capacity', field: 'daily_capacity', class: 'cell-number' },
  { key: 'active', label: 'State', field: 'active' },
  { key: 'actions', label: 'Actions', class: 'cell-actions' },
];

const { sort: tableSort, toggle: toggleSort } = useTableSort({
  fields: ['code', 'name', 'site', 'daily_capacity', 'active'],
  onChange: (value) => store.fetchManagements({ sort: value, page: 1 }),
});

const query = ref('');
const activeFilter = ref('');
const dialogOpen = ref(false);
const editingId = ref(null);
const form = reactive({ code: '', name: '', site: '', dailyCapacity: '', active: true });
const errors = reactive({ code: '', name: '', site: '', dailyCapacity: '' });
const submitButton = ref(null);

const codeInput = ref(null);
const nameInput = ref(null);
const siteInput = ref(null);
const capacityInput = ref(null);
const fields = [
  { key: 'code', input: codeInput },
  { key: 'name', input: nameInput },
  { key: 'site', input: siteInput },
  { key: 'dailyCapacity', input: capacityInput },
];

watch(query, (value) => debounce(() => store.fetchManagements({ q: value.trim(), page: 1 })));

// The app signs in during its own mount; fetch once the session exists.
watch(
  () => auth.user,
  (user) => {
    if (user) store.fetchManagements({ sort: tableSort.value, page: 1 });
  },
  { immediate: true },
);

function clearErrors() {
  Object.keys(errors).forEach((key) => {
    errors[key] = '';
  });
}

function openCreate(event) {
  openWith(event);
  clearErrors();
  editingId.value = null;
  Object.assign(form, { code: '', name: '', site: '', dailyCapacity: '', active: true });
  dialogOpen.value = true;
  nextTick(() => codeInput.value?.focus());
}

function openEdit(row, event) {
  openWith(event);
  clearErrors();
  editingId.value = row.id;
  Object.assign(form, {
    code: row.code,
    name: row.name,
    site: row.site,
    dailyCapacity: String(row.daily_capacity),
    active: Boolean(row.active),
  });
  dialogOpen.value = true;
}

function validate() {
  const code = form.code.trim();
  const name = form.name.trim();
  const site = form.site.trim();
  const capacity = Number(form.dailyCapacity);

  errors.code = /^[A-Za-z0-9-]{2,20}$/.test(code) ? '' : 'Use 2–20 letters, numbers or hyphens.';
  errors.name = name.length >= 2 && name.length <= 120 ? '' : 'Use 2–120 characters.';
  errors.site = site.length >= 2 && site.length <= 120 ? '' : 'Use 2–120 characters.';
  errors.dailyCapacity =
    Number.isInteger(capacity) && capacity >= 1 && capacity <= 1_000_000
      ? ''
      : 'Use a whole number from 1 to 1,000,000.';

  return !Object.values(errors).some(Boolean);
}

async function submit() {
  if (!validate()) {
    await nextTick();
    fields.find((field) => errors[field.key])?.input.value?.focus();
    return false;
  }
  try {
    await store.save({
      id: editingId.value,
      code: form.code.trim(),
      name: form.name.trim(),
      site: form.site.trim(),
      dailyCapacity: Number(form.dailyCapacity),
      active: form.active,
    });
    dialogOpen.value = false;
    feedback.success(editingId.value ? 'Item updated' : 'Item created', form.name.trim());
  } catch (caught) {
    feedback.error(caught, 'Could not save the item record');
    throw caught;
  }
}

async function remove(row) {
  const confirmed = await confirmDestructive({
    title: 'Delete this item?',
    text: `${row.name} (${row.code}) will be removed. Orders are not affected.`,
    confirmLabel: 'Delete',
  });
  if (!confirmed) return 'skip';
  try {
    await store.remove(row.id);
    feedback.success('Item deleted', row.name);
  } catch (caught) {
    feedback.error(caught, 'Could not delete the item record');
    throw caught;
  }
}
</script>

<template>
  <div class="page">
    <header class="page__header">
      <div class="page__intro">
        <h1>Item management</h1>
        <p class="muted prose">
          Production lines and sites, with the daily capacity the planner uses.
        </p>
      </div>
      <MorphButton v-if="auth.canWrite" label="New item" icon="plus" @click="openCreate" />
    </header>

    <div class="toolbar">
      <div class="search">
        <AppIcon name="search" class="search__icon" />
        <input
          v-model="query"
          class="search__input"
          type="search"
          aria-label="Search item by name or code"
          placeholder="Search by name or code…"
          autocomplete="off"
          spellcheck="false"
        />
      </div>
      <label class="visually-hidden" for="management-active">Filter by state</label>
      <select
        id="management-active"
        v-model="activeFilter"
        class="role-select"
        @change="store.fetchManagements({ active: activeFilter, page: 1 })"
      >
        <option value="">All states</option>
        <option value="true">Active</option>
        <option value="false">Inactive</option>
      </select>
    </div>

    <p v-if="store.error" class="form__error" role="alert">{{ store.error }}</p>

    <DataTable
      :columns="COLUMNS"
      :rows="store.rows"
      :loading="store.loading"
      :sort="tableSort"
      :view-key="`${store.filters.active}|${store.filters.q}|${store.meta.page}|${tableSort}`"
      caption="Item records"
      @sort="toggleSort"
    >
      <tr
        v-for="(row, index) in store.rows"
        :key="row.id"
        :style="stagger(index)"
      >
        <td class="cell-code" data-label="Code">{{ row.code }}</td>
        <td data-label="Name">
          <span class="clamp-2">{{ row.name }}</span>
        </td>
        <td data-label="Site">{{ row.site }}</td>
        <td class="cell-number" data-label="Daily capacity">
          {{ formatNumber(row.daily_capacity) }}
        </td>
        <td data-label="State">
          <span class="badge" :class="row.active ? 'badge--completed' : 'badge--pending'">
            {{ row.active ? 'Active' : 'Inactive' }}
          </span>
        </td>
        <td class="cell-actions" data-label="Actions">
          <div v-if="auth.canWrite" class="row-actions">
            <MorphButton
              variant="secondary"
              label="Edit"
              :aria-label="`Edit ${row.name}`"
              @click="openEdit(row, $event)"
            />
            <MorphButton
              variant="ghost"
              icon="trash"
              done-label="Item deleted"
              :aria-label="`Delete ${row.name}`"
              :run="() => remove(row)"
            />
          </div>
          <span v-else class="subtle">Read only</span>
        </td>
      </tr>

      <template #empty>
        <div class="empty">
          <p class="prose"><strong>No item records match this view.</strong></p>
          <p class="prose">
            Clear the search or state filter, or create a record if you are an Admin or Production
            Manager.
          </p>
        </div>
      </template>

      <template #footer>
        <div v-if="store.meta.total" class="pagination">
          <p class="muted">
            Showing {{ store.rows.length }} of
            <RollingNumber :value="store.meta.total" description="items in total" />
          </p>
          <div class="row">
            <button
              type="button"
              class="btn btn--secondary"
              aria-label="Previous page"
              :disabled="store.meta.page <= 1 || store.loading"
              @click="store.fetchManagements({ page: store.meta.page - 1 })"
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
              @click="store.fetchManagements({ page: store.meta.page + 1 })"
            >
              <AppIcon name="chevron-right" />
            </button>
          </div>
        </div>
      </template>
    </DataTable>

    <BaseDialog
      :open="dialogOpen"
      :trigger="dialogTrigger"
      :title="editingId ? 'Edit item' : 'New item'"
      @close="dialogOpen = false"
    >
      <form class="form" novalidate @submit.prevent="submitButton?.fire($event)">
        <div class="form__grid">
          <div class="field">
            <label class="field__label" for="management-code">Code</label>
            <input
              id="management-code"
              ref="codeInput"
              v-model="form.code"
              class="input"
              name="code"
              maxlength="20"
              autocomplete="off"
              data-autofocus
              :aria-invalid="Boolean(errors.code)"
              aria-describedby="management-code-hint management-code-error"
            />
            <p id="management-code-hint" class="field__hint">Short code, stored uppercase.</p>
            <p v-show="errors.code" id="management-code-error" class="field__error">
              {{ errors.code }}
            </p>
          </div>
          <div class="field">
            <label class="field__label" for="management-name">Name</label>
            <input
              id="management-name"
              ref="nameInput"
              v-model="form.name"
              class="input"
              name="name"
              maxlength="120"
              autocomplete="off"
              :aria-invalid="Boolean(errors.name)"
              aria-describedby="management-name-error"
            />
            <p v-show="errors.name" id="management-name-error" class="field__error">
              {{ errors.name }}
            </p>
          </div>
          <div class="field">
            <label class="field__label" for="management-site">Site</label>
            <input
              id="management-site"
              ref="siteInput"
              v-model="form.site"
              class="input"
              name="site"
              maxlength="120"
              autocomplete="off"
              :aria-invalid="Boolean(errors.site)"
              aria-describedby="management-site-error"
            />
            <p v-show="errors.site" id="management-site-error" class="field__error">
              {{ errors.site }}
            </p>
          </div>
          <div class="field">
            <label class="field__label" for="management-capacity">Daily capacity</label>
            <input
              id="management-capacity"
              ref="capacityInput"
              v-model="form.dailyCapacity"
              class="input tabular"
              name="dailyCapacity"
              type="number"
              min="1"
              step="1"
              inputmode="numeric"
              :aria-invalid="Boolean(errors.dailyCapacity)"
              aria-describedby="management-capacity-error"
            />
            <p v-show="errors.dailyCapacity" id="management-capacity-error" class="field__error">
              {{ errors.dailyCapacity }}
            </p>
          </div>
        </div>

        <div class="field">
          <label class="field__label" for="management-active-state">State</label>
          <select
            id="management-active-state"
            v-model="form.active"
            class="role-select"
            name="active"
          >
            <option :value="true">Active</option>
            <option :value="false">Inactive</option>
          </select>
        </div>

        <div class="form__actions">
          <MorphButton
            ref="submitButton"
            :label="editingId ? 'Save item' : 'Create item'"
            :done-label="editingId ? 'Saved' : 'Item created'"
            :run="submit"
          />
          <button type="button" class="btn btn--ghost" @click="dialogOpen = false">Cancel</button>
        </div>
      </form>
    </BaseDialog>
  </div>
</template>
