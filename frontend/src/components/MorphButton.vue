<script setup>
import { computed, ref } from 'vue';
import AppIcon from './AppIcon.vue';

const props = defineProps({
  label: { type: String, default: '' },
  /** Required when the button has no visible label. */
  ariaLabel: { type: String, default: '' },
  icon: { type: String, default: '' },
  /** Async action. Receives the click event; resolving to `false` means the action failed. */
  run: { type: Function, default: null },
  variant: { type: String, default: 'primary' },
  type: { type: String, default: 'button' },
  disabled: { type: Boolean, default: false },
  busyLabel: { type: String, default: 'Saving…' },
  doneLabel: { type: String, default: 'Saved' },
  errorLabel: { type: String, default: 'That did not work' },
});
const emit = defineEmits(['click', 'error']);

const state = ref('idle');
const live = computed(() => {
  if (state.value === 'pending') return props.busyLabel;
  if (state.value === 'success') return props.doneLabel;
  if (state.value === 'error') return props.errorLabel;
  return '';
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fire(event) {
  if (props.disabled || state.value !== 'idle') {
    event?.preventDefault?.();
    return;
  }
  if (!props.run) {
    emit('click', event);
    return;
  }
  // The button owns the action, so a click must not also submit the surrounding form.
  event?.preventDefault?.();
  state.value = 'pending';
  try {
    // Always hold the spinner for 300ms: a fast response should still read as work.
    const [outcome] = await Promise.all([props.run(event), wait(300)]);
    // A cancelled confirm is neither success nor failure: go straight back to the label.
    if (outcome === 'skip') return;
    if (outcome === false) throw new Error(props.errorLabel);
    state.value = 'success';
    await wait(740);
  } catch (caught) {
    state.value = 'error';
    emit('error', caught);
    await wait(900);
  } finally {
    state.value = 'idle';
  }
}

defineExpose({ fire });
</script>

<template>
  <button
    :type="type"
    class="btn morph-btn"
    :class="[`btn--${variant}`, `is-${state}`]"
    :disabled="disabled || state !== 'idle'"
    :aria-label="ariaLabel || undefined"
    :aria-busy="state === 'pending'"
    @click="fire"
  >
    <span class="morph-btn__label">
      <AppIcon v-if="icon" :name="icon" />
      {{ label }}
    </span>
    <span class="morph-btn__status" aria-hidden="true">
      <span class="morph-btn__spinner" />
      <svg class="morph-btn__mark morph-btn__mark--check" viewBox="0 0 24 24" fill="none">
        <path pathLength="1" d="M5 12.5l4.5 4.5L19 7" />
      </svg>
      <svg class="morph-btn__mark morph-btn__mark--cross" viewBox="0 0 24 24" fill="none">
        <path pathLength="1" d="M6 6l12 12M18 6L6 18" />
      </svg>
    </span>
    <span class="visually-hidden" aria-live="polite">{{ live }}</span>
  </button>
</template>
