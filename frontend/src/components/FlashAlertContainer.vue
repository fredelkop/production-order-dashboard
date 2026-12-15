<script setup>
import AppIcon from './AppIcon.vue';
import { useUiStore } from '../stores/ui.js';

const ui = useUiStore();
const ICONS = { success: 'check', error: 'alert', info: 'info' };
</script>

<template>
  <TransitionGroup tag="div" name="toast" class="toasts" aria-live="polite" aria-atomic="false">
    <div
      v-for="alert in ui.alerts"
      :key="alert.id"
      class="toast"
      :class="`toast--${alert.kind}`"
      data-testid="flash-alert"
    >
      <AppIcon :name="ICONS[alert.kind] ?? 'info'" />
      <div class="toast__body">
        <p class="toast__title">{{ alert.title }}</p>
        <p v-if="alert.message" class="toast__message">{{ alert.message }}</p>
      </div>
      <button
        v-if="alert.action"
        type="button"
        class="toast__action"
        @click="ui.runAlertAction(alert)"
      >
        {{ alert.action.label }}
      </button>
      <button
        type="button"
        class="toast__close"
        aria-label="Dismiss alert"
        @click="ui.dismissAlert(alert.id)"
      >
        <AppIcon name="close" :size="14" />
      </button>
    </div>
  </TransitionGroup>
</template>
