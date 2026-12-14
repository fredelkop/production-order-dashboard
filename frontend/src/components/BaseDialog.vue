<script setup>
import { ref, useId, watch } from 'vue';
import AppIcon from './AppIcon.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
  drawer: { type: Boolean, default: false },
});
const emit = defineEmits(['close']);

const titleId = useId();
const dialogRef = ref(null);

// Native <dialog> gives the focus trap, Esc and the top layer for free.
watch(
  () => props.open,
  (open) => {
    const dialog = dialogRef.value;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Land on the field the user came to fill, not the close button.
      dialog.querySelector('[data-autofocus]')?.focus();
    }
    if (!open && dialog.open) dialog.close();
  },
  { flush: 'post' },
);

function requestClose() {
  emit('close');
}

function onCancel(event) {
  event.preventDefault();
  requestClose();
}
</script>

<template>
  <dialog
    ref="dialogRef"
    class="dialog"
    :class="{ 'dialog--drawer': drawer }"
    :aria-labelledby="titleId"
    @cancel="onCancel"
    @close="requestClose"
  >
    <header class="dialog__header">
      <h2 :id="titleId">{{ title }}</h2>
      <button type="button" class="icon-btn" aria-label="Close" @click="requestClose">
        <AppIcon name="close" />
      </button>
    </header>
    <div class="dialog__body">
      <slot />
    </div>
    <footer v-if="$slots.footer" class="dialog__footer">
      <slot name="footer" />
    </footer>
  </dialog>
</template>
