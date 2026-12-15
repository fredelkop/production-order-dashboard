<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AppIcon from '../components/AppIcon.vue';
import KpiSummaryBar from '../components/KpiSummaryBar.vue';
import BaseDialog from '../components/BaseDialog.vue';
import OrderForm from '../components/OrderForm.vue';
import OrderTable from '../components/OrderTable.vue';
import RollingNumber from '../components/RollingNumber.vue';
import { useAuthStore } from '../stores/auth.js';
import { useOrderStore } from '../stores/order.js';
import { useDebounce } from '../composables/useDebounce.js';
import { useFeedback } from '../composables/useFeedback.js';
import { useMorphModal } from '../composables/useMorphModal.js';
import { useTableSort } from '../composables/useTableSort.js';
import { confirmDestructive } from '../composables/useConfirm.js';

const auth = useAuthStore();
const orders = useOrderStore();
const feedback = useFeedback();
const debounce = useDebounce(250);
const { trigger: formTrigger, openWith } = useMorphModal();

const { sort: tableSort, toggle: toggleSort } = useTableSort({
  fields: ['order_code', 'product_name', 'quantity', 'status', 'priority_score', 'due_date'],
  onChange: (value) => orders.fetchOrders({ sort: value, page: 1 }),
});

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'Pending', label: 'Pending' },
  { value: 'In Progress', label: 'In progress' },
  { value: 'Completed', label: 'Completed' },
];

const query = ref(orders.filters.q);
const formOpen = ref(false);
const formSeed = ref(null);
const searchInput = ref(null);
const suggestionsOpen = ref(false);
const activeOption = ref(-1);

const suggestions = computed(() => {
  if (!query.value.trim()) return [];
  return orders.rows.slice(0, 5);
});

const pageLabel = computed(() => {
  const { page, limit } = orders.meta;
  const from = (page - 1) * limit + 1;
  return `Showing ${from}–${Math.min(orders.meta.total, page * limit)} of`;
});

// Rows remount when the view changes, so the 40ms stagger plays again after a sort or filter.
const viewKey = computed(
  () => `${orders.filters.status}|${orders.filters.q}|${orders.meta.page}|${tableSort.value}`,
);

watch(query, (value) => {
  activeOption.value = -1;
  suggestionsOpen.value = Boolean(value.trim());
  debounce(() => orders.setFilter({ q: value.trim() }));
});

function choose(option) {
  query.value = option.order_code;
  suggestionsOpen.value = false;
  orders.setFilter({ q: option.order_code });
  searchInput.value?.focus();
}

function onSearchKeydown(event) {
  if (event.key === 'ArrowDown' && suggestions.value.length) {
    event.preventDefault();
    suggestionsOpen.value = true;
    activeOption.value = (activeOption.value + 1) % suggestions.value.length;
    return;
  }
  if (event.key === 'ArrowUp' && suggestions.value.length) {
    event.preventDefault();
    activeOption.value =
      (activeOption.value - 1 + suggestions.value.length) % suggestions.value.length;
    return;
  }
  if (event.key === 'Enter' && suggestionsOpen.value && activeOption.value >= 0) {
    event.preventDefault();
    choose(suggestions.value[activeOption.value]);
    return;
  }
  if (event.key === 'Escape') suggestionsOpen.value = false;
}

function refresh() {
  orders.fetchOrders();
  orders.loadCounts();
}

function isTyping(target) {
  return (
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName) || target?.isContentEditable === true
  );
}

function onKeydown(event) {
  if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return;
  if (event.key === '/') {
    event.preventDefault();
    searchInput.value?.focus();
    searchInput.value?.select();
    return;
  }
  if (event.key === 'n' && auth.canWrite) {
    event.preventDefault();
    openCreate();
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown);
  // A shared `?sort=` link must reach the first request, not just the header arrow.
  if (tableSort.value) orders.fetchOrders({ sort: tableSort.value, page: 1 });
});
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));

function openCreate(event) {
  openWith(event);
  formSeed.value = null;
  formOpen.value = true;
}

function openClone(order, event) {
  openWith(event);
  formSeed.value = {
    productName: order.product_name,
    quantity: String(order.quantity),
    dueDate: order.due_date,
  };
  formOpen.value = true;
}

function closeForm() {
  if (orders.saving) return;
  formOpen.value = false;
  formSeed.value = null;
}

async function submitForm(payload) {
  try {
    const created = await orders.createOrder(payload);
    formOpen.value = false;
    formSeed.value = null;
    feedback.success(
      `Order ${created.order_code} created`,
      `${created.product_name}. Priority ${created.priority_tier}.`,
    );
  } catch (caught) {
    feedback.error(caught, 'Could not create the order');
    throw caught;
  }
}

async function deleteOrder(order, event) {
  const confirmed = await confirmDestructive({
    title: `Delete ${order.order_code}?`,
    text: `${order.product_name} leaves the queue. The row can be restored from the Undo toast.`,
    confirmLabel: 'Delete order',
    trigger: event?.currentTarget ?? null,
  });
  if (!confirmed) return 'skip';
  try {
    const snapshot = await orders.removeOrder(order);
    feedback.undo(`Order ${order.order_code} deleted`, order.product_name, () =>
      orders
        .restoreOrder(snapshot)
        .then(() => feedback.success(`Order ${order.order_code} restored`))
        .catch((caught) => feedback.error(caught, 'Could not restore the order')),
    );
  } catch (caught) {
    feedback.error(caught, `Could not delete ${order.order_code}`);
    throw caught;
  }
}

async function changeStatus(order, status) {
  try {
    const updated = await orders.updateStatus(order, status);
    feedback.success(`${updated.order_code} is now ${updated.status}`);
  } catch (caught) {
    if (caught.status === 409) {
      feedback.error(caught, 'Someone else changed this order. The latest version is shown.');
    } else {
      feedback.error(caught, `Could not update ${order.order_code}`);
    }
    throw caught;
  }
}

function goToPage(page) {
  orders.fetchOrders({ page });
}
</script>

<template>
  <div class="page">
    <header class="page__header">
      <div class="page__intro">
        <h1>Production orders</h1>
        <p class="muted prose">
          Highest priority first. Move an order along when the line is ready for it.
        </p>
      </div>
      <div class="row">
        <button
          type="button"
          class="btn btn--secondary"
          :disabled="orders.loading"
          @click="refresh"
        >
          <AppIcon name="refresh" />
          Refresh
        </button>
        <button v-if="auth.canWrite" type="button" class="btn btn--primary" @click="openCreate">
          <AppIcon name="plus" />
          New order
        </button>
      </div>
    </header>

    <KpiSummaryBar :counts="orders.counts" :loading="orders.countsLoading" />

    <div class="stack">
      <div class="toolbar">
        <div class="tabs" role="group" aria-label="Filter by status">
          <button
            v-for="tab in STATUS_TABS"
            :key="tab.value"
            type="button"
            class="tab"
            :data-text="tab.label"
            :aria-pressed="orders.filters.status === tab.value"
            @click="orders.setFilter({ status: tab.value })"
          >
            <span>{{ tab.label }}</span>
          </button>
        </div>

        <div class="search">
          <AppIcon name="search" class="search__icon" />
          <input
            ref="searchInput"
            v-model="query"
            class="search__input"
            type="search"
            role="combobox"
            aria-autocomplete="list"
            aria-controls="order-search-list"
            aria-label="Search orders by product or order ID. Press slash to focus."
            :aria-expanded="suggestionsOpen && suggestions.length > 0"
            :aria-activedescendant="activeOption >= 0 ? `order-option-${activeOption}` : undefined"
            placeholder="Search orders…"
            autocomplete="off"
            spellcheck="false"
            @focus="suggestionsOpen = true"
            @blur="suggestionsOpen = false"
            @keydown="onSearchKeydown"
          />
          <ul
            v-if="suggestionsOpen && suggestions.length"
            id="order-search-list"
            class="search__list"
            role="listbox"
            aria-label="Matching orders"
          >
            <li
              v-for="(option, index) in suggestions"
              :id="`order-option-${index}`"
              :key="option.id"
              class="search__option"
              role="option"
              :aria-selected="index === activeOption"
              @mousedown.prevent="choose(option)"
            >
              <span class="search__option-name">{{ option.product_name }}</span>
              <span class="mono subtle">{{ option.order_code }}</span>
            </li>
          </ul>
        </div>
      </div>

      <p v-if="orders.error" class="form__error" role="alert">{{ orders.error }}</p>

      <OrderTable
        :rows="orders.rows"
        :loading="orders.loading"
        :busy-id="orders.busyId"
        :can-write="auth.canWrite"
        :can-delete="auth.canWrite"
        :is-admin="auth.isAdmin"
        :view-key="viewKey"
        :empty-title="orders.hasFilters ? 'No orders match this view' : 'No orders yet'"
        :empty-message="
          orders.hasFilters
            ? 'Clear the search or the status filter to see the full queue.'
            : auth.canWrite
              ? 'Create the first production order to start the queue.'
              : 'Ask a production manager to create the first order.'
        "
        :sort="tableSort"
        @update-status="changeStatus"
        @clone="openClone"
        @delete="deleteOrder"
        @sort="toggleSort"
      >
        <template #footer>
          <div v-if="orders.rows.length" class="pagination">
            <p class="muted">
              {{ pageLabel }}
              <RollingNumber :value="orders.meta.total" description="orders in total" />
            </p>
            <div class="row">
              <button
                type="button"
                class="btn btn--secondary"
                aria-label="Previous page"
                :disabled="orders.meta.page <= 1 || orders.loading"
                @click="goToPage(orders.meta.page - 1)"
              >
                <AppIcon name="chevron-left" />
              </button>
              <span class="muted"
                >Page {{ orders.meta.page }} of {{ Math.max(1, orders.meta.totalPages) }}</span
              >
              <button
                type="button"
                class="btn btn--secondary"
                aria-label="Next page"
                :disabled="orders.meta.page >= orders.meta.totalPages || orders.loading"
                @click="goToPage(orders.meta.page + 1)"
              >
                <AppIcon name="chevron-right" />
              </button>
            </div>
          </div>
        </template>
      </OrderTable>
    </div>

    <BaseDialog
      :open="formOpen"
      :trigger="formTrigger"
      :title="formSeed ? 'Clone order' : 'New production order'"
      @close="closeForm"
    >
      <OrderForm
        :initial="formSeed"
        :on-submit="submitForm"
        :submit-label="formSeed ? 'Create copy' : 'Create order'"
        @cancel="closeForm"
      />
    </BaseDialog>
  </div>
</template>
