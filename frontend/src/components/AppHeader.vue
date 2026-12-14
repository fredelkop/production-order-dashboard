<script setup>
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import AppIcon from './AppIcon.vue';
import { DEMO_ACCOUNTS, useAuthStore } from '../stores/auth.js';
import { useOrderStore } from '../stores/order.js';
import { useUiStore } from '../stores/ui.js';
import { useFeedback } from '../composables/useFeedback.js';

const emit = defineEmits(['open-notifications']);

const route = useRoute();
const auth = useAuthStore();
const orders = useOrderStore();
const ui = useUiStore();
const feedback = useFeedback();

const navItems = computed(() => [
  { to: '/', label: 'Orders' },
  { to: '/managements', label: 'Managements' },
  ...(auth.isAdmin ? [{ to: '/dlq', label: 'Dead letters' }] : []),
]);

const HEALTH = {
  ok: 'API healthy',
  degraded: 'API degraded',
  down: 'API offline',
  unknown: 'Checking API',
};
const DOT = {
  ok: 'status-chip__dot--ok',
  degraded: 'status-chip__dot--degraded',
  down: 'status-chip__dot--down',
};

const healthLabel = computed(() => HEALTH[ui.health.state] ?? HEALTH.unknown);
const healthDetail = computed(() => {
  const snapshot = ui.health.snapshot;
  if (!snapshot) return 'Waiting for the first health check.';
  return `Database ${snapshot.db.latencyMs} ms, WAL ${snapshot.db.wal ? 'on' : 'off'}, queue ${snapshot.queue.depth}, dead letters ${snapshot.dlq.pending}, heap ${snapshot.heap.usedMb} MB.`;
});

async function switchRole(event) {
  const user = await auth.signIn(event.target.value);
  if (!user) {
    feedback.error({ message: auth.error }, 'Could not switch demo role');
    return;
  }
  await Promise.all([orders.fetchOrders(), orders.loadCounts()]);
  feedback.success(`Signed in as ${user.role}`, user.email);
}
</script>

<template>
  <header class="app-header">
    <div class="app-header__inner">
      <RouterLink to="/" class="brand" aria-label="SuDu AI production orders, go to the dashboard">
        <span class="brand__name">SuDu AI</span>
        <span class="brand__label">Production orders</span>
      </RouterLink>

      <nav class="header__nav" aria-label="Main">
        <RouterLink
          v-for="item in navItems"
          :key="item.to"
          :to="item.to"
          class="nav-link"
          :aria-current="route.path === item.to ? 'page' : null"
        >
          {{ item.label }}
        </RouterLink>
      </nav>

      <div class="header__actions">
        <span
          class="status-chip"
          role="status"
          :aria-label="`${healthLabel}. ${healthDetail}`"
          :title="healthDetail"
        >
          <span class="status-chip__dot" :class="DOT[ui.health.state] ?? ''" aria-hidden="true" />
          <span class="status-chip__text">{{ healthLabel }}</span>
        </span>

        <label class="visually-hidden" for="demo-role">Demo role</label>
        <select
          id="demo-role"
          class="role-select"
          :value="auth.activeEmail"
          aria-label="Demo role"
          @change="switchRole"
        >
          <option v-for="account in DEMO_ACCOUNTS" :key="account.email" :value="account.email">
            {{ account.label }}
          </option>
        </select>

        <button
          type="button"
          class="icon-btn"
          :aria-label="ui.theme === 'dark' ? 'Dark theme' : 'Light theme'"
          :aria-pressed="ui.theme === 'dark'"
          @click="ui.toggleTheme()"
        >
          <Transition name="icon-swap" mode="out-in">
            <AppIcon :key="ui.theme" :name="ui.theme === 'dark' ? 'sun' : 'moon'" />
          </Transition>
        </button>

        <button
          type="button"
          class="icon-btn"
          :aria-label="`Notifications${ui.unreadCount ? `, ${ui.unreadCount} unread` : ''}`"
          @click="emit('open-notifications')"
        >
          <AppIcon name="bell" />
          <span v-if="ui.unreadCount" class="icon-btn__count" aria-hidden="true">{{
            ui.unreadCount
          }}</span>
        </button>
      </div>
    </div>
  </header>
</template>
