<script setup>
import { onMounted, ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';
import BaseDialog from './BaseDialog.vue';
import RollingNumber from './RollingNumber.vue';
import { useNotificationStore } from '../stores/notifications.js';
import { useSwipeReveal } from '../composables/useSwipeReveal.js';
import { useStagger } from '../composables/useStagger.js';
import { useFeedback } from '../composables/useFeedback.js';
import { formatDateTime } from '../format.js';

const props = defineProps({
  open: { type: Boolean, default: false },
});
const emit = defineEmits(['close']);

const store = useNotificationStore();
const feedback = useFeedback();
const stagger = useStagger();
const swipe = useSwipeReveal({ width: 96 });
const opening = ref(0);

onMounted(() => store.loadUnreadCount());

// Each opening replays the entrance stagger, as the spec asks for the notification list.
watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    opening.value += 1;
    store.fetchNotifications({ page: 1 });
  },
);

function read(item) {
  if (item.read_at) return;
  store.markRead(item).catch((caught) => feedback.error(caught, 'Could not mark it as read'));
}

function remove(item) {
  store
    .remove(item)
    .then((snapshot) => {
      feedback.undo('Notification deleted', item.title, () =>
        store.restore(snapshot).catch((caught) => feedback.error(caught, 'Could not restore it')),
      );
    })
    .catch((caught) => feedback.error(caught, 'Could not delete the notification'));
}

function readAll() {
  store
    .markAllRead()
    .then(() => feedback.success('All caught up'))
    .catch((caught) => feedback.error(caught, 'Could not mark them as read'));
}
</script>

<template>
  <BaseDialog :open="open" title="Notifications" drawer @close="emit('close')">
    <div class="notice-toolbar">
      <label class="visually-hidden" for="notice-order">Sort notifications</label>
      <select
        id="notice-order"
        class="role-select"
        :value="store.sortDescending ? 'desc' : 'asc'"
        @change="store.setSort($event.target.value)"
      >
        <option value="desc">Newest first</option>
        <option value="asc">Oldest first</option>
      </select>
      <button
        v-if="store.unreadCount"
        type="button"
        class="btn btn--secondary"
        @click="readAll"
      >
        Mark all read
      </button>
    </div>

    <p v-if="store.error" class="form__error" role="alert">{{ store.error }}</p>
    <p v-if="store.empty" class="muted prose">
      Nothing yet. Order changes from the live feed and your own actions land here.
    </p>

    <ul v-else :key="opening" class="notice-list">
      <li
        v-for="(item, index) in store.rows"
        :key="item.id"
        class="notice"
        :class="{ 'notice--unread': !item.read_at }"
        :style="stagger(index)"
        @pointerdown="swipe.onPointerDown"
        @pointermove="swipe.onPointerMove"
        @pointerup="swipe.onPointerUp"
        @pointercancel="swipe.reset"
      >
        <div class="swipe-panel" aria-hidden="true">
          <button
            v-if="!item.read_at"
            type="button"
            class="swipe-panel__action"
            tabindex="-1"
            @click="read(item)"
          >
            Mark read
          </button>
          <button type="button" class="swipe-panel__action" tabindex="-1" @click="remove(item)">
            Delete
          </button>
        </div>

        <div class="notice__body" data-swipe-body>
          <div class="notice__meta">
            <span v-if="!item.read_at" class="notice__dot" aria-hidden="true" />
            <time class="notice__time" :datetime="item.created_at">
              {{ formatDateTime(item.created_at) }}
            </time>
          </div>
          <p class="notice__title">{{ item.title }}</p>
          <p v-if="item.body" class="muted prose">{{ item.body }}</p>
          <div class="notice__actions">
            <button
              v-if="!item.read_at"
              type="button"
              class="link-btn"
              :aria-label="`Mark ${item.title} as read`"
              @click="read(item)"
            >
              Mark read
            </button>
            <span v-else class="subtle">Read</span>
            <button
              type="button"
              class="icon-btn icon-btn--small"
              :aria-label="`Delete notification ${item.title}`"
              @click="remove(item)"
            >
              <AppIcon name="trash" :size="14" />
            </button>
          </div>
        </div>
      </li>
    </ul>

    <template #footer>
      <span class="muted">
        <RollingNumber :value="store.unreadCount" description="unread notifications" /> unread
      </span>
      <button type="button" class="btn btn--ghost" @click="emit('close')">Close</button>
    </template>
  </BaseDialog>
</template>
