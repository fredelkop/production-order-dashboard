<script setup>
import { computed, ref, watch } from 'vue';
import BaseDialog from './BaseDialog.vue';
import { useUiStore } from '../stores/ui.js';
import { formatDateTime } from '../format.js';

const props = defineProps({
  open: { type: Boolean, default: false },
});
const emit = defineEmits(['close']);

const ui = useUiStore();
const order = ref('desc');
const items = computed(() =>
  [...ui.notifications].sort((a, b) =>
    order.value === 'desc' ? String(b.at).localeCompare(String(a.at)) : String(a.at).localeCompare(String(b.at)),
  ),
);

// Opening the drawer is the moment the user reads them.
watch(
  () => props.open,
  (open) => {
    if (open) ui.markAllRead();
  },
);
</script>

<template>
  <BaseDialog :open="open" title="Notifications" drawer @close="emit('close')">
    <div v-if="ui.notifications.length" class="notice-sort">
      <label class="visually-hidden" for="notice-order">Sort notifications</label>
      <select id="notice-order" v-model="order" class="role-select">
        <option value="desc">Newest first</option>
        <option value="asc">Oldest first</option>
      </select>
    </div>
    <p v-if="!ui.notifications.length" class="muted prose">
      Nothing yet. Order changes from the live feed and your own actions land here.
    </p>
    <ul v-else class="notice-list">
      <li v-for="item in items" :key="item.id" class="notice">
        <time class="notice__time" :datetime="item.at">{{ formatDateTime(item.at) }}</time>
        <span>{{ item.title }}</span>
        <span v-if="item.message" class="muted">{{ item.message }}</span>
      </li>
    </ul>
  </BaseDialog>
</template>
