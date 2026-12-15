<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import AppIcon from './AppIcon.vue';
import { recaptchaConfigured } from '../auth/providers.js';
import { useUiStore } from '../stores/ui.js';

// The gradient drifts only while the tab is visible, and stops entirely under reduced motion.
const ui = useUiStore();
const paused = ref(false);

function onVisibility() {
  paused.value = document.hidden;
}

onMounted(() => document.addEventListener('visibilitychange', onVisibility));
onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisibility));
</script>

<template>
  <div class="auth-shell" :class="{ 'auth-shell--paused': paused }">
    <a class="skip-link" href="#auth-main">Skip to the form</a>

    <header class="auth-bar">
      <span class="brand">
        <span class="brand__name">SuDu AI</span>
        <span class="brand__label">Production orders</span>
      </span>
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
    </header>

    <main id="auth-main" class="auth-main" tabindex="-1">
      <div class="auth-card">
        <slot />
      </div>
    </main>

    <footer v-if="recaptchaConfigured" class="auth-foot">
      <p>
        This site is protected by reCAPTCHA. Google's
        <a href="https://policies.google.com/privacy" rel="noreferrer noopener" target="_blank"
          >Privacy Policy</a
        >
        and
        <a href="https://policies.google.com/terms" rel="noreferrer noopener" target="_blank"
          >Terms of Service</a
        >
        apply.
      </p>
    </footer>
  </div>
</template>
