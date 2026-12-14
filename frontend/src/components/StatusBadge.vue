<script setup>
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
  <span class="badge" :class="VARIANTS[status] ?? 'badge--pending'">{{ status }}</span>
</template>
