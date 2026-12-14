<script setup>
import { nextTick, reactive, ref, watch } from 'vue';
import AppIcon from '../components/AppIcon.vue';
import BaseDialog from '../components/BaseDialog.vue';
import { useAuthStore } from '../stores/auth.js';
import { useManagementStore } from '../stores/management.js';
import { useDebounce } from '../composables/useDebounce.js';
import { useFeedback } from '../composables/useFeedback.js';
import { confirmDestructive } from '../composables/useConfirm.js';
import { formatNumber } from '../format.js';

const auth = useAuthStore();
const store = useManagementStore();
const feedback = useFeedback();
const debounce = useDebounce(250);

const query = ref('');
const activeFilter = ref('');
const dialogOpen = ref(false);
const editingId = ref(null);
const form = reactive({ code: '', name: '', site: '', dailyCapacity: '', active: true });
const errors = reactive({ code: '', name: '', site: '', dailyCapacity: '' });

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
    if (user) store.fetchManagements();
  },
  { immediate: true },
);

function clearErrors() {
  Object.keys(errors).forEach((key) => {
    errors[key] = '';
  });
}

function openCreate() {
  clearErrors();
  editingId.value = null;
  Object.assign(form, { code: '', name: '', site: '', dailyCapacity: '', active: true });
  dialogOpen.value = true;
  nextTick(() => codeInput.value?.focus());
}

function openEdit(row) {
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
    return;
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
    feedback.success(
      editingId.value ? 'Management updated' : 'Management created',
      form.name.trim(),
    );
  } catch (caught) {
    feedback.error(caught, 'Could not save the management record');
  }
}

async function remove(row) {
  const confirmed = await confirmDestructive({
    title: 'Delete this management?',
    text: `${row.name} (${row.code}) will be removed. Orders are not affected.`,
    confirmLabel: 'Delete',
  });
  if (!confirmed) return;
  try {
    await store.remove(row.id);
    feedback.success('Management deleted', row.name);
  } catch (caught) {
    feedback.error(caught, 'Could not delete the management record');
  }
}
</script>

<template>
  <div class="page">
    <header class="page__header">
      <div class="page__intro">
        <h1>Managements</h1>
        <p class="muted prose">
          Production lines and sites, with the daily capacity the planner uses.
        </p>
      </div>
      <button v-if="auth.canWrite" type="button" class="btn btn--primary" @click="openCreate">
        <AppIcon name="plus" />
        New management
      </button>
    </header>

    <div class="toolbar">
      <div class="search">
        <AppIcon name="search" class="search__icon" />
        <input
          v-model="query"
          class="search__input"
          type="search"
          aria-label="Search managements by name or code"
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

    <div class="table-card">
      <div v-if="store.loading || store.rows.length" class="table-scroll">
        <table class="table" :aria-busy="store.loading">
          <caption class="visually-hidden">
            Management records
          </caption>
          <thead>
            <tr>
              <th scope="col">Code</th>
              <th scope="col">Name</th>
              <th scope="col">Site</th>
              <th scope="col" class="cell-number">Daily capacity</th>
              <th scope="col">State</th>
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
              v-for="(row, index) in store.rows"
              :key="row.id"
              :style="{ '--i': Math.min(index, 6) }"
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
                  <button
                    type="button"
                    class="btn btn--secondary"
                    :aria-label="`Edit ${row.name}`"
                    @click="openEdit(row)"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    class="btn btn--ghost"
                    :aria-label="`Delete ${row.name}`"
                    @click="remove(row)"
                  >
                    <AppIcon name="trash" />
                  </button>
                </div>
                <span v-else class="subtle">Read only</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="!store.loading && store.rows.length === 0" class="empty">
        <p class="prose"><strong>No management records match this view.</strong></p>
        <p class="prose">
          Clear the search or state filter, or create a record if you are an Admin or Production
          Manager.
        </p>
      </div>

      <div v-if="store.meta.total" class="pagination">
        <p class="muted">Showing {{ store.rows.length }} of {{ formatNumber(store.meta.total) }}</p>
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
    </div>

    <BaseDialog
      :open="dialogOpen"
      :title="editingId ? 'Edit management' : 'New management'"
      @close="dialogOpen = false"
    >
      <form class="form" novalidate @submit.prevent="submit">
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
          <button type="submit" class="btn btn--primary" :disabled="store.saving">
            {{ store.saving ? 'Saving…' : 'Save management' }}
          </button>
          <button type="button" class="btn btn--ghost" @click="dialogOpen = false">Cancel</button>
        </div>
      </form>
    </BaseDialog>
  </div>
</template>
