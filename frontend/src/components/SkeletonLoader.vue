<script setup>
defineProps({
  height: { type: String, default: '1rem' },
  width: { type: String, default: '100%' },
  count: { type: Number, default: 1 },
  card: { type: Boolean, default: false },
});
</script>

<template>
  <div class="skeleton-stack" aria-hidden="true">
    <div
      v-for="index in count"
      :key="index"
      class="skeleton"
      :class="{ 'skeleton--card': card }"
      :style="card ? { width } : { width, height }"
    />
  </div>
</template>
