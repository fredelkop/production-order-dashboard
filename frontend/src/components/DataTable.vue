<script setup>
import { computed, useId } from 'vue';
import AppIcon from './AppIcon.vue';

const props = defineProps({
  /** { key, label, field?, sortable?, numeric?, class? } */
  columns: { type: Array, required: true },
  rows: { type: Array, required: true },
  loading: { type: Boolean, default: false },
  sort: { type: String, default: '' },
  caption: { type: String, required: true },
  skeletonRows: { type: Number, default: 5 },
  /** Changes when the filter, page or sort changes, so the entrance stagger replays. */
  viewKey: { type: [String, Number], default: '' },
});
const emit = defineEmits(['sort']);

const selectId = useId();
const sortableColumns = computed(() => props.columns.filter((column) => column.field));
const active = computed(() => props.sort.split(':')[0]);
const direction = computed(() => props.sort.split(':')[1] ?? '');

function ariaSort(column) {
  if (!column.field) return undefined;
  if (active.value !== column.field) return 'none';
  return direction.value === 'desc' ? 'descending' : 'ascending';
}

function arrowClass(column) {
  return {
    'is-active': active.value === column.field,
    'is-desc': active.value === column.field && direction.value === 'desc',
  };
}

// Phones hide the header row, so the same order is reachable through a labelled control.
function onSelect(event) {
  const field = event.target.value;
  if (!field) return emit('sort', '');
  emit('sort', `${field}:${direction.value === 'desc' ? 'desc' : 'asc'}`);
}
</script>

<template>
  <div class="table-card">
    <p class="visually-hidden" aria-live="polite">{{ loading ? 'Loading…' : '' }}</p>

    <div v-if="sortableColumns.length" class="table-sort-mobile">
      <label :for="selectId" class="table-sort-mobile__label">Sort by</label>
      <select :id="selectId" class="role-select" :value="active" @change="onSelect">
        <option value="">Default order</option>
        <option v-for="column in sortableColumns" :key="column.field" :value="column.field">
          {{ column.label }}
        </option>
      </select>
      <button
        type="button"
        class="icon-btn"
        :aria-label="direction === 'desc' ? 'Sort descending' : 'Sort ascending'"
        :disabled="!active"
        @click="active && emit('sort', `${active}:${direction === 'desc' ? 'asc' : 'desc'}`)"
      >
        <AppIcon name="sort" />
      </button>
    </div>

    <div v-if="loading || rows.length" class="table-scroll">
      <table class="table" :aria-busy="loading">
        <caption class="visually-hidden">
          {{
            caption
          }}
        </caption>
        <thead>
          <tr>
            <th
              v-for="column in columns"
              :key="column.key"
              scope="col"
              :class="[column.class, column.field ? 'th--sortable' : '']"
              :aria-sort="ariaSort(column)"
            >
              <button
                v-if="column.field"
                type="button"
                class="th-sort"
                @click="emit('sort', column.field)"
              >
                {{ column.label }}
                <span class="sort-arrow" :class="arrowClass(column)" aria-hidden="true" />
              </button>
              <template v-else>{{ column.label }}</template>
            </th>
          </tr>
        </thead>
        <tbody v-if="loading">
          <tr v-for="index in skeletonRows" :key="`skeleton-${index}`" aria-hidden="true">
            <td v-for="column in columns" :key="column.key">
              <div class="skeleton skeleton--row" />
            </td>
          </tr>
        </tbody>
        <tbody v-else>
          <TransitionGroup :key="viewKey" name="row">
            <slot />
          </TransitionGroup>
        </tbody>
      </table>
    </div>

    <slot v-else name="empty" />
    <slot name="footer" />
  </div>
</template>
