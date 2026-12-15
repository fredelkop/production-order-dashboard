<script setup>
import { onBeforeUnmount, ref } from 'vue';
import DataTable from './DataTable.vue';
import MorphButton from './MorphButton.vue';
import PriorityBadge from './PriorityBadge.vue';
import StatusBadge from './StatusBadge.vue';
import { serverNow } from '../api/client.js';
import { formatDate, formatNumber, todayInKL } from '../format.js';
import { useStagger } from '../composables/useStagger.js';

const props = defineProps({
  rows: { type: Array, required: true },
  loading: { type: Boolean, default: false },
  busyId: { type: [Number, String], default: null },
  canWrite: { type: Boolean, default: false },
  canDelete: { type: Boolean, default: false },
  isAdmin: { type: Boolean, default: false },
  sort: { type: String, default: '' },
  viewKey: { type: [String, Number], default: '' },
  emptyTitle: { type: String, default: 'No orders yet' },
  emptyMessage: { type: String, default: 'Create the first production order to start the queue.' },
});
const emit = defineEmits(['update-status', 'clone', 'delete', 'sort']);

const stagger = useStagger();

const COLUMNS = [
  { key: 'order_code', label: 'Order ID', field: 'order_code', class: 'cell-code' },
  { key: 'product_name', label: 'Product name', field: 'product_name' },
  { key: 'quantity', label: 'Quantity', field: 'quantity', class: 'cell-number' },
  { key: 'status', label: 'Status', field: 'status' },
  { key: 'priority_score', label: 'Priority', field: 'priority_score' },
  { key: 'due_date', label: 'Due date', field: 'due_date' },
  { key: 'actions', label: 'Actions', class: 'cell-actions' },
];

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
  <DataTable
    :columns="COLUMNS"
    :rows="rows"
    :loading="loading"
    :sort="sort"
    :view-key="viewKey"
    caption="Production orders, highest priority first"
    @sort="emit('sort', $event)"
  >
    <tr
      v-for="(order, index) in rows"
      :key="order.id"
      :data-order-code="order.order_code"
      :class="{ 'is-holding': holdingId === order.id }"
      :style="stagger(index)"
      @pointerdown="onRowPointerDown($event, order)"
      @pointermove="onRowPointerMove($event)"
      @pointerup="clearHold()"
      @pointercancel="clearHold()"
      @pointerleave="clearHold"
    >
      <td class="cell-code" data-label="Order ID">
        {{ order.order_code }}
      </td>
      <td class="table__product" data-label="Product">
        <span class="clamp-2">{{ order.product_name }}</span>
      </td>
      <td class="cell-number" data-label="Quantity">
        {{ formatNumber(order.quantity) }}
      </td>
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
          <MorphButton
            v-for="action in actionsFor(order)"
            :key="action.status"
            variant="secondary"
            :label="action.label"
            :aria-label="action.aria"
            :done-label="`Now ${action.status}`"
            :disabled="busyId === order.id"
            :run="() => emit('update-status', order, action.status)"
          />
          <MorphButton
            v-if="canWrite"
            variant="ghost"
            icon="copy"
            :aria-label="`Clone order ${order.order_code}`"
            :disabled="busyId === order.id"
            :run="(event) => emit('clone', order, event)"
          />
          <MorphButton
            v-if="canDelete"
            variant="ghost"
            icon="trash"
            :aria-label="`Delete order ${order.order_code}`"
            :done-label="`Deleted ${order.order_code}`"
            :disabled="busyId === order.id"
            :run="(event) => emit('delete', order, event)"
          />
        </div>
      </td>
    </tr>

    <template #empty>
      <div class="empty">
        <p class="prose">
          <strong>{{ emptyTitle }}</strong>
        </p>
        <p class="prose">{{ emptyMessage }}</p>
      </div>
    </template>
    <template #footer><slot name="footer" /></template>
  </DataTable>
</template>
