<script setup>
import { ref, useId, watch } from 'vue';
import AppIcon from './AppIcon.vue';
import { morphFrom, morphOut } from '../composables/useMorphModal.js';

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
  drawer: { type: Boolean, default: false },
  /** The element that opened this dialog. The panel grows out of it and focus returns to it. */
  trigger: { type: Object, default: null },
});
const emit = defineEmits(['close']);

const titleId = useId();
const dialogRef = ref(null);
let token = 0;
let exit = null;

defineExpose({ el: dialogRef });

// Native <dialog> gives the focus trap, Esc and the top layer for free.
watch(
  () => props.open,
  async (open) => {
    const dialog = dialogRef.value;
    if (!dialog) return;
    const current = ++token;

    if (open) {
      // The exit animation fills forwards, so a leftover one would reopen the dialog invisible.
      exit?.cancel();
      exit = null;
      if (dialog.open) return;
      dialog.showModal();
      morphFrom(props.trigger, dialog);
      // Land on the field the user came to fill, not the close button.
      dialog.querySelector('[data-autofocus]')?.focus();
      return;
    }

    if (!dialog.open) return;
    const animation = morphOut(dialog);
    exit = animation;
    await animation?.finished.catch(() => {});
    // A fast reopen mid-exit must not be closed by the animation that started before it.
    if (current !== token || props.open) return;
    dialog.close();
    animation?.cancel();
    exit = null;
    props.trigger?.focus?.();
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

function onBackdrop(event) {
  if (event.target === dialogRef.value) requestClose();
}
</script>

<template>
  <dialog
    ref="dialogRef"
    class="dialog"
    :class="{ 'dialog--drawer': drawer }"
    :aria-labelledby="titleId"
    @cancel="onCancel"
    @click="onBackdrop"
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
