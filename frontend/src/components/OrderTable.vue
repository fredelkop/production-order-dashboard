<script setup>
import { onBeforeUnmount, ref } from 'vue';
import AppIcon from './AppIcon.vue';
import PriorityBadge from './PriorityBadge.vue';
import StatusBadge from './StatusBadge.vue';
import { serverNow } from '../api/client.js';
import { formatDate, formatNumber, todayInKL } from '../format.js';

const props = defineProps({
  rows: { type: Array, required: true },
  loading: { type: Boolean, default: false },
  busyId: { type: [Number, String], default: null },
  canWrite: { type: Boolean, default: false },
  isAdmin: { type: Boolean, default: false },
  emptyTitle: { type: String, default: 'No orders yet' },
  emptyMessage: { type: String, default: 'Create the first production order to start the queue.' },
});
const emit = defineEmits(['update-status', 'clone']);

const today = todayInKL(serverNow());

// Touch affordance: hold a card for 550ms to move the order along. The buttons stay the
// primary control; this only adds the gesture the spec asks for on phones.
const LONG_PRESS_MS = 550;
const holdingId = ref(null);
let holdTimer = null;
let holdOrigin = null;

function clearHold() {
  clearTimeout(holdTimer);
  holdTimer = null;
  holdOrigin = null;
  holdingId.value = null;
}

function onRowPointerDown(event, order) {
  if (event.pointerType === 'mouse' || event.target.closest('button')) return;
  if (props.busyId === order.id || !actionsFor(order).length) return;
  holdOrigin = { x: event.clientX, y: event.clientY };
  holdingId.value = order.id;
  holdTimer = setTimeout(() => {
    const action = actionsFor(order)[0];
    clearHold();
    if (!action) return;
    emit('update-status', order, action.status);
  }, LONG_PRESS_MS);
}

function onRowPointerMove(event) {
  if (!holdOrigin) return;
  const moved = Math.hypot(event.clientX - holdOrigin.x, event.clientY - holdOrigin.y);
  if (moved > 8) clearHold();
}

onBeforeUnmount(clearHold);

function actionsFor(order) {
  if (order.status === 'Pending') {
    return [{ label: 'Start', status: 'In Progress', aria: `Start order ${order.order_code}` }];
  }
  if (order.status === 'In Progress') {
    return [
      { label: 'Complete', status: 'Completed', aria: `Complete order ${order.order_code}` },
      { label: 'Pause', status: 'Pending', aria: `Pause order ${order.order_code}` },
    ];
  }
  if (props.isAdmin) {
    return [{ label: 'Reopen', status: 'Pending', aria: `Reopen order ${order.order_code}` }];
  }
  return [];
}

function overdue(order) {
  return order.due_date < today;
}
</script>

<template>
  <div class="table-card">
    <p class="visually-hidden" aria-live="polite">{{ loading ? 'Loading orders…' : '' }}</p>
    <div v-if="loading || rows.length" class="table-scroll">
      <table class="table" :aria-busy="loading">
        <caption class="visually-hidden">
          Production orders, highest priority first
        </caption>
        <thead>
          <tr>
            <th scope="col">Order ID</th>
            <th scope="col">Product name</th>
            <th scope="col" class="cell-number">Quantity</th>
            <th scope="col">Status</th>
            <th scope="col">Priority</th>
            <th scope="col">Due date</th>
            <th scope="col" class="cell-actions"><span class="visually-hidden">Actions</span></th>
          </tr>
        </thead>
        <tbody v-if="loading">
          <tr v-for="index in 6" :key="`skeleton-${index}`" aria-hidden="true">
            <td v-for="column in 7" :key="column"><div class="skeleton skeleton--row" /></td>
          </tr>
        </tbody>
        <tbody v-else>
          <tr
            v-for="(order, index) in rows"
            :key="order.id"
            :data-order-code="order.order_code"
            :class="{ 'is-holding': holdingId === order.id }"
            :style="{ '--i': Math.min(index, 6) }"
            @pointerdown="onRowPointerDown($event, order)"
            @pointermove="onRowPointerMove"
            @pointerup="clearHold"
            @pointercancel="clearHold"
            @pointerleave="clearHold"
          >
            <td class="cell-code" data-label="Order ID">{{ order.order_code }}</td>
            <td class="table__product" data-label="Product">
              <span class="clamp-2">{{ order.product_name }}</span>
            </td>
            <td class="cell-number" data-label="Quantity">{{ formatNumber(order.quantity) }}</td>
            <td data-label="Status"><StatusBadge :status="order.status" /></td>
            <td data-label="Priority">
              <PriorityBadge :tier="order.priority_tier" :score="order.priority_score" />
            </td>
            <td class="cell-date" data-label="Due date">
              <time :datetime="order.due_date">{{ formatDate(order.due_date) }}</time>
              <span v-if="overdue(order)" class="badge badge--critical">Overdue</span>
            </td>
            <td class="cell-actions" data-label="Actions">
              <div class="row-actions">
                <button
                  v-for="action in actionsFor(order)"
                  :key="action.status"
                  type="button"
                  class="btn btn--secondary"
                  :disabled="busyId === order.id"
                  :aria-label="action.aria"
                  @click="emit('update-status', order, action.status)"
                >
                  {{ action.label }}
                </button>
                <button
                  v-if="canWrite"
                  type="button"
                  class="btn btn--ghost"
                  :disabled="busyId === order.id"
                  :aria-label="`Clone order ${order.order_code}`"
                  @click="emit('clone', order)"
                >
                  <AppIcon name="copy" />
                </button>
                <span
                  v-if="!canWrite && actionsFor(order).length === 0"
                  class="subtle"
                  aria-hidden="true"
                  >—</span
                >
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty">
      <p class="prose"><strong>{{ emptyTitle }}</strong></p>
      <p class="prose">{{ emptyMessage }}</p>
    </div>
    <slot name="footer" />
  </div>
</template>
