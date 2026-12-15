<script setup>
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import AppIcon from './AppIcon.vue';
import BaseDialog from './BaseDialog.vue';
import RollingNumber from './RollingNumber.vue';
import { useAuthStore } from '../stores/auth.js';
import { useNotificationStore } from '../stores/notifications.js';
import { useUiStore } from '../stores/ui.js';
import { useUserStore } from '../stores/users.js';

const emit = defineEmits(['open-notifications', 'sign-out']);

const route = useRoute();
const auth = useAuthStore();
const notifications = useNotificationStore();
const ui = useUiStore();
const users = useUserStore();
const menuOpen = ref(false);

const navItems = computed(() => [
  { to: '/', label: 'Dashboard' },
  { to: '/managements', label: 'Managements' },
  ...(auth.isAdmin
    ? [
        { to: '/admin/users', label: 'Users', count: users.pendingCount },
        { to: '/dlq', label: 'Failed jobs' },
      ]
    : []),
]);

// A navigation ends the mobile menu's job.
watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
  },
);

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
</script>

<template>
  <header class="app-header">
    <div class="app-header__inner">
      <RouterLink to="/" class="brand">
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
          <span v-if="item.count" class="nav-link__count" aria-hidden="true">
            <RollingNumber :value="item.count" />
          </span>
          <span v-if="item.count" class="visually-hidden">, {{ item.count }} pending</span>
        </RouterLink>
      </nav>

      <div class="header__actions">
        <span class="status-chip" role="status" :aria-label="healthLabel" :title="healthDetail">
          <span class="status-chip__dot" :class="DOT[ui.health.state] ?? ''" aria-hidden="true" />
          <span class="status-chip__text">{{ healthLabel }}</span>
        </span>

        <div class="user-chip">
          <span class="user-chip__name">{{ auth.user?.name }}</span>
          <span class="badge badge--role">{{ auth.user?.role }}</span>
          <button type="button" class="icon-btn" aria-label="Sign out" @click="emit('sign-out')">
            <AppIcon name="logout" />
          </button>
        </div>

        <button
          type="button"
          class="icon-btn"
          aria-label="Dark theme"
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
          :aria-label="`Notifications${notifications.unreadCount ? `, ${notifications.unreadCount} unread` : ''}`"
          @click="emit('open-notifications')"
        >
          <AppIcon name="bell" />
          <span v-if="notifications.unreadCount" class="icon-btn__count" aria-hidden="true">
            <RollingNumber :value="notifications.unreadCount" />
          </span>
        </button>

        <button
          type="button"
          class="icon-btn header__menu"
          aria-label="Open menu"
          :aria-expanded="menuOpen"
          @click="menuOpen = true"
        >
          <AppIcon name="menu" />
        </button>
      </div>
    </div>
  </header>

  <BaseDialog :open="menuOpen" title="Menu" drawer @close="menuOpen = false">
    <nav class="menu-drawer" aria-label="Main">
      <RouterLink
        v-for="item in navItems"
        :key="item.to"
        :to="item.to"
        class="menu-drawer__link"
        :aria-current="route.path === item.to ? 'page' : null"
      >
        <span>{{ item.label }}</span>
        <span v-if="item.count" class="nav-link__count" aria-hidden="true">
          <RollingNumber :value="item.count" />
        </span>
      </RouterLink>
    </nav>
    <div class="menu-drawer__account">
      <p class="menu-drawer__name">{{ auth.user?.name }}</p>
      <span class="badge badge--role">{{ auth.user?.role }}</span>
      <button
        type="button"
        class="btn btn--secondary"
        @click="
          menuOpen = false;
          emit('sign-out');
        "
      >
        <AppIcon name="logout" />
        Sign out
      </button>
    </div>
  </BaseDialog>
</template>
