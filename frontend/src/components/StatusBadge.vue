<script setup>
import { ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';

const VARIANTS = {
  Pending: 'badge--pending',
  'In Progress': 'badge--progress',
  Completed: 'badge--completed',
};

const props = defineProps({
  status: { type: String, required: true },
});

// The arc marks a status change. On first paint the row already fades in, so a badge
// sweeping with it is noise; only a real change gets the flourish.
const changed = ref(false);
watch(
  () => props.status,
  () => {
    changed.value = true;
  },
);
</script>

<template>
  <span class="badge" :class="VARIANTS[status] ?? 'badge--pending'">
    <!-- Keyed by status so a change re-mounts the label and plays the arc. -->
    <span :key="status" class="badge__label" :class="{ 'badge__label--changed': changed }">
      <AppIcon
        v-if="status === 'Completed'"
        name="check"
        :size="13"
        class="badge__check"
        :class="{ 'badge__check--changed': changed }"
      />
      {{ status }}
    </span>
  </span>
</template>
