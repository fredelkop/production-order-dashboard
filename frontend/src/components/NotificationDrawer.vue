<script setup>
import { watch } from 'vue';
import BaseDialog from './BaseDialog.vue';
import { useUiStore } from '../stores/ui.js';
import { formatDateTime } from '../format.js';

const props = defineProps({
  open: { type: Boolean, default: false },
});
const emit = defineEmits(['close']);

const ui = useUiStore();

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
    <p v-if="!ui.notifications.length" class="muted prose">
      Nothing yet. Order changes from the live feed and your own actions land here.
    </p>
    <ul v-else class="notice-list">
      <li v-for="item in ui.notifications" :key="item.id" class="notice">
        <time class="notice__time" :datetime="item.at">{{ formatDateTime(item.at) }}</time>
        <span>{{ item.title }}</span>
        <span v-if="item.message" class="muted">{{ item.message }}</span>
      </li>
    </ul>
  </BaseDialog>
</template>
