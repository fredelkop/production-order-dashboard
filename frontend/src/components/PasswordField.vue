<script setup>
import { computed, ref } from 'vue';
import AppIcon from './AppIcon.vue';

// The native input stays the source of truth: autofill, paste, IME and screen readers all use it.
// The cells are a decorative, aria-hidden layer drawn over its text so the dots can turn into
// letters in place, one cell at a time.
defineOptions({ inheritAttrs: false });

const props = defineProps({
  id: { type: String, required: true },
  label: { type: String, default: 'Password' },
  modelValue: { type: String, default: '' },
  autocomplete: { type: String, default: 'current-password' },
  hint: { type: String, default: '' },
  error: { type: String, default: '' },
  notice: { type: String, default: '' },
});
const emit = defineEmits(['update:modelValue', 'blur']);

const shown = ref(false);
const caps = ref(false);
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const characters = computed(() => [...props.modelValue]);

// A value longer than the field can hold scrolls, and the overlay cannot follow it. Shortcut:
// fall back to the plain input above 40 characters; upgrade to a scroll-offset mirror if that
// limit is ever hit in real use.
const overlay = computed(() => characters.value.length <= 40 && !reduceMotion?.matches);

const describedBy = computed(() =>
  [
    props.hint && `${props.id}-hint`,
    props.notice && `${props.id}-notice`,
    props.error && `${props.id}-error`,
  ]
    .filter(Boolean)
    .join(' '),
);

function onInput(event) {
  emit('update:modelValue', event.target.value);
}

function onKey(event) {
  const next = Boolean(event.getModifierState?.('CapsLock'));
  if (next !== caps.value) caps.value = next;
}
</script>

<template>
  <div class="field">
    <label class="field__label" :for="id">{{ label }}</label>

    <div class="pw-field" :class="{ 'pw-field--overlay': overlay }">
      <input
        :id="id"
        v-bind="$attrs"
        class="input"
        :type="shown ? 'text' : 'password'"
        :value="modelValue"
        :autocomplete="autocomplete"
        :aria-invalid="Boolean(error || notice)"
        :aria-describedby="describedBy || undefined"
        @input="onInput"
        @blur="emit('blur', $event)"
        @keydown="onKey"
        @keyup="onKey"
      />

      <span v-if="overlay" class="pw-cells" aria-hidden="true">
        <span
          v-for="(character, index) in characters"
          :key="index"
          class="pw-cell"
          :class="{ 'is-shown': shown }"
          :style="{ '--i': Math.min(index, 12) }"
        >
          <span class="pw-cell__dot">•</span>
          <span class="pw-cell__char">{{ character }}</span>
        </span>
      </span>

      <button
        type="button"
        class="icon-btn pw-toggle"
        :aria-label="shown ? 'Hide password' : 'Show password'"
        :aria-pressed="shown"
        @click="shown = !shown"
      >
        <AppIcon :name="shown ? 'eye-off' : 'eye'" />
      </button>
    </div>

    <p v-if="hint" :id="`${id}-hint`" class="field__hint">{{ hint }}</p>
    <p v-if="notice" :id="`${id}-notice`" class="field__notice">{{ notice }}</p>
    <p v-if="error" :id="`${id}-error`" class="field__error">{{ error }}</p>
    <p v-if="caps" class="field__hint" role="status">Caps Lock is on.</p>
  </div>
</template>
