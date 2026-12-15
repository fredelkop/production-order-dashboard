<script setup>
import RollingNumber from './RollingNumber.vue';

const VARIANTS = {
  Critical: 'badge--critical',
  High: 'badge--high',
  Normal: 'badge--normal',
};

defineProps({
  tier: { type: String, required: true },
  score: { type: Number, required: true },
});
</script>

<template>
  <span class="row" style="gap: var(--space-2); flex-wrap: nowrap">
    <span class="badge" :class="VARIANTS[tier] ?? 'badge--normal'">{{ tier }}</span>
    <span class="tabular subtle">
      <RollingNumber :value="score" :description="`Priority score ${score}`" />
    </span>
  </span>
</template>
