<script setup>
import { computed } from 'vue';
import RollingNumber from './RollingNumber.vue';
import SkeletonLoader from './SkeletonLoader.vue';

const props = defineProps({
  counts: { type: Object, required: true },
  loading: { type: Boolean, default: false },
});

const cards = computed(() => [
  { key: 'total', label: 'Total orders', value: props.counts.total },
  { key: 'pending', label: 'Pending', value: props.counts.pending },
  { key: 'inProgress', label: 'In progress', value: props.counts.inProgress },
  { key: 'critical', label: 'Critical priority', value: props.counts.critical },
]);
</script>

<template>
  <section class="kpi-grid" aria-labelledby="kpi-heading">
    <h2 id="kpi-heading" class="visually-hidden">Order summary</h2>
    <div
      v-for="(card, index) in cards"
      :key="card.key"
      class="kpi-card"
      :data-testid="`kpi-${card.key}`"
      :style="{ '--i': Math.min(index, 11) }"
    >
      <p class="kpi-card__label">{{ card.label }}</p>
      <div class="kpi-card__slot">
        <SkeletonLoader v-if="loading" height="1.75rem" width="3rem" />
        <p v-else class="kpi-card__value">
          <RollingNumber :value="card.value" :description="`${card.label}: ${card.value}`" />
        </p>
      </div>
    </div>
  </section>
</template>
