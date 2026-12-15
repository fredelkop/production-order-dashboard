<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import AppHeader from './components/AppHeader.vue';
import BaseDialog from './components/BaseDialog.vue';
import FlashAlertContainer from './components/FlashAlertContainer.vue';
import MorphButton from './components/MorphButton.vue';
import NotificationDrawer from './components/NotificationDrawer.vue';
import { api } from './api/client.js';
import { useAuthStore } from './stores/auth.js';
import { useNotificationStore } from './stores/notifications.js';
import { useOrderStore } from './stores/order.js';
import { useUiStore } from './stores/ui.js';
import { useUserStore } from './stores/users.js';
import { useFeedback } from './composables/useFeedback.js';
import { useIdleTimeout } from './composables/useIdleTimeout.js';
import { useRealtimeSync } from './composables/useRealtimeSync.js';

const auth = useAuthStore();
const notifications = useNotificationStore();
const orders = useOrderStore();
const ui = useUiStore();
const users = useUserStore();
const feedback = useFeedback();
const route = useRoute();
const router = useRouter();
const drawerOpen = ref(false);
const leaveReason = ref('expired');

const authRoute = computed(() => Boolean(route.meta.public));

function handleEvent(event) {
  orders.syncEvent(event);
  if (event.type.startsWith('notification.')) notifications.refreshSoon();
  if (event.type === 'order.created') {
    feedback.info('New order', `${event.data.order_code}: ${event.data.product_name}`);
  } else if (event.type === 'order.updated') {
    feedback.success('Order updated', `${event.data.order_code} is now ${event.data.status}`);
  } else if (event.type === 'job.failed') {
    feedback.error({ message: `${event.data.jobType} moved to dead letters` }, 'Job failed');
  } else if (event.type === 'user.registered' && auth.isAdmin) {
    users.loadPendingCount();
  }
}

const realtime = useRealtimeSync({
  enabled: computed(() => Boolean(auth.user)),
  onEvent: handleEvent,
  onResync: () => orders.fetchOrders(),
});

async function signOutNow(why) {
  leaveReason.value = why;
  await auth.signOut();
  notifications.reset();
}

const {
  warning: idleWarning,
  remaining: idleRemaining,
  activity: markActivity,
} = useIdleTimeout({
  enabled: computed(() => Boolean(auth.user)),
  onTimeout: () => signOutNow('timeout'),
});

// Navigation is activity too, otherwise a user reading a long page would be signed out.
watch(
  () => route.fullPath,
  () => markActivity(),
);

// One place handles every way a session can end: sign-out, idle timeout, or the server revoking it.
watch(
  () => auth.user,
  (user) => {
    if (user || authRoute.value) return;
    notifications.reset();
    const redirect = route.fullPath;
    router.replace({
      name: 'login',
      query: {
        reason: leaveReason.value,
        ...(redirect && redirect !== '/' ? { redirect } : {}),
      },
    });
    leaveReason.value = 'expired';
  },
);

let healthTimer = null;

async function checkHealth() {
  try {
    const { data } = await api.health();
    ui.setHealth(data.degraded ? 'degraded' : 'ok', data);
  } catch {
    ui.setHealth('down', null);
  }
}

watch(
  () => auth.user?.id,
  (id) => {
    if (!id) return;
    Promise.all([orders.fetchOrders(), orders.loadCounts()]).catch(() => {
      // The table shows its own error state; a failed first load must not block the shell.
    });
    if (auth.isAdmin) users.loadPendingCount();
    else users.pendingCount = 0;
  },
  { immediate: true },
);

onMounted(async () => {
  await checkHealth();
  healthTimer = setInterval(checkHealth, 30_000);
});

onBeforeUnmount(() => {
  clearInterval(healthTimer);
  realtime.stop();
});
</script>

<template>
  <div v-if="!authRoute" class="app-shell">
    <a class="skip-link" href="#main">Skip to main content</a>
    <AppHeader @open-notifications="drawerOpen = true" @sign-out="signOutNow('signed-out')" />
    <main id="main" class="app-main" tabindex="-1">
      <RouterView />
    </main>
    <NotificationDrawer :open="drawerOpen" @close="drawerOpen = false" />
  </div>
  <RouterView v-else />

  <FlashAlertContainer />

  <BaseDialog :open="idleWarning" title="You'll be signed out soon" @close="markActivity()">
    <p>
      There has been no activity for a while. You'll be signed out in
      <strong class="tabular" aria-hidden="true">{{ idleRemaining }}</strong>
      <span class="visually-hidden">{{ idleRemaining }} seconds</span>
      unless you stay.
    </p>
    <template #footer>
      <MorphButton label="Stay signed in" done-label="Still here" :run="() => markActivity()" />
      <button type="button" class="btn btn--ghost" @click="signOutNow('timeout')">Sign out</button>
    </template>
  </BaseDialog>
</template>
