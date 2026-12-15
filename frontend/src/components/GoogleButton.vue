<script setup>
import { onMounted, ref } from 'vue';
import { googleConfigured, renderGoogleButton } from '../auth/providers.js';

const props = defineProps({
  theme: { type: String, default: 'outline' },
});
const emit = defineEmits(['credential']);

const host = ref(null);
const failed = ref(false);

onMounted(async () => {
  if (!googleConfigured) return;
  try {
    await renderGoogleButton(
      host.value,
      (credential, nonce) => emit('credential', { credential, nonce }),
      props.theme,
    );
  } catch {
    failed.value = true;
  }
});
</script>

<template>
  <div v-if="googleConfigured" class="google-slot">
    <div ref="host" class="google-slot__host" />
    <p v-if="failed" class="field__hint">
      Google sign-in could not load. Use your email and password instead.
    </p>
  </div>
</template>
