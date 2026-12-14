<script setup>
import AppIcon from './AppIcon.vue';

const VARIANTS = {
  Pending: 'badge--pending',
  'In Progress': 'badge--progress',
  Completed: 'badge--completed',
};

defineProps({
  status: { type: String, required: true },
});
</script>

<template>
  <span class="badge" :class="VARIANTS[status] ?? 'badge--pending'">
    <!-- Keyed by status so a change re-mounts the label and plays the arc. -->
    <span :key="status" class="badge__label">
      <AppIcon v-if="status === 'Completed'" name="check" :size="13" class="badge__check" />
      {{ status }}
    </span>
  </span>
</template>
