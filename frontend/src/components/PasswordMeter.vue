<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';
import { passwordChecklist, passwordStrength } from '../auth/passwordRules.js';

const props = defineProps({
  password: { type: String, default: '' },
  email: { type: String, default: '' },
});

const strength = computed(() => passwordStrength(props.password, props.email));
const rules = computed(() => passwordChecklist(props.password, props.email));

// The visible label changes on every keystroke; the screen-reader copy waits for 400 ms of quiet.
const announced = ref(strength.value.label);
let timer = null;

watch(strength, () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    announced.value = strength.value.label;
  }, 400);
});

onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <div class="pw-meter" :data-score="strength.score">
    <div class="pw-meter__top">
      <div class="pw-meter__bars" aria-hidden="true">
        <span v-for="step in 4" :key="step" :class="{ on: step <= strength.score }" />
      </div>
      <p class="pw-meter__label">
        <span aria-hidden="true">{{ strength.label }}</span>
        <span class="visually-hidden" aria-live="polite">{{ announced }}</span>
      </p>
    </div>
    <ul class="pw-rules">
      <li v-for="rule in rules" :key="rule.key" :class="{ ok: rule.ok }">
        <AppIcon :name="rule.ok ? 'check' : 'info'" :size="14" />
        {{ rule.label }}
      </li>
    </ul>
  </div>
</template>
