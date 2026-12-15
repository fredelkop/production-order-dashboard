<script setup>
import { RouterLink } from 'vue-router';
</script>

<template>
  <section class="page">
    <header class="page__header">
      <div class="page__intro">
        <p class="page__eyebrow">403</p>
        <h1>Not available to your role</h1>
        <p>
          This page belongs to administrators. Ask one of them if you need access, or head back to
          the orders queue.
        </p>
      </div>
    </header>
    <RouterLink class="btn btn--primary" to="/">Back to orders</RouterLink>
  </section>
</template>
