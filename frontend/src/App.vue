<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterView } from 'vue-router';
import AppHeader from './components/AppHeader.vue';
import FlashAlertContainer from './components/FlashAlertContainer.vue';
import NotificationDrawer from './components/NotificationDrawer.vue';
import { api } from './api/client.js';
import { useAuthStore } from './stores/auth.js';
import { useOrderStore } from './stores/order.js';
import { useUiStore } from './stores/ui.js';
import { useFeedback } from './composables/useFeedback.js';
import { useRealtimeSync } from './composables/useRealtimeSync.js';

const auth = useAuthStore();
const orders = useOrderStore();
const ui = useUiStore();
const feedback = useFeedback();
const drawerOpen = ref(false);

function handleEvent(event) {
  orders.syncEvent(event);
  if (event.type === 'order.created') {
    ui.notify('New order', `${event.data.order_code}: ${event.data.product_name}`, 'info');
  } else if (event.type === 'order.updated') {
    ui.notify('Order updated', `${event.data.order_code} is now ${event.data.status}`, 'success');
  } else if (event.type === 'job.failed') {
    ui.notify('Job failed', `${event.data.jobType} moved to dead letters`, 'error');
  }
}

const realtime = useRealtimeSync({
  enabled: computed(() => Boolean(auth.user)),
  onEvent: handleEvent,
  onResync: () => orders.fetchOrders(),
});

let healthTimer = null;

async function checkHealth() {
  try {
    const { data } = await api.health();
    ui.setHealth(data.degraded ? 'degraded' : 'ok', data);
  } catch {
    ui.setHealth('down', null);
  }
}

onMounted(async () => {
  // Demo boot: sign in as Admin, then load the queue and the health snapshot together.
  await auth.signIn();
  if (!auth.user) {
    feedback.error({ message: auth.error }, 'Demo sign-in failed');
  }
  await Promise.all([orders.fetchOrders(), orders.loadCounts()]);
  await checkHealth();
  healthTimer = setInterval(checkHealth, 30_000);
});

onBeforeUnmount(() => {
  clearInterval(healthTimer);
  realtime.stop();
});
</script>

<template>
  <div class="app-shell">
    <a class="skip-link" href="#main">Skip to main content</a>
    <AppHeader @open-notifications="drawerOpen = true" />
    <main id="main" class="app-main" tabindex="-1">
      <RouterView />
    </main>
    <FlashAlertContainer />
    <NotificationDrawer :open="drawerOpen" @close="drawerOpen = false" />
  </div>
</template>
