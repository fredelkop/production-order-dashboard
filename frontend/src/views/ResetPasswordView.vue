<script setup>
import { computed, nextTick, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import AuthLayout from '../components/AuthLayout.vue';
import MorphButton from '../components/MorphButton.vue';
import PasswordField from '../components/PasswordField.vue';
import PasswordMeter from '../components/PasswordMeter.vue';
import { api } from '../api/client.js';
import { passwordError, passwordNotice } from '../auth/passwordRules.js';
import { useFieldCheck } from '../composables/useFieldCheck.js';

const route = useRoute();
const router = useRouter();
const token = computed(() => String(route.query.token ?? ''));

const {
  value: passwordValue,
  error: passwordMessage,
  notice: passwordMessageLive,
  onBlur: onPasswordBlur,
  validate: validatePassword,
} = useFieldCheck((value) => ({ error: passwordError(value), notice: passwordNotice(value) }));

const {
  value: confirmValue,
  error: confirmMessage,
  onBlur: onConfirmBlur,
  validate: validateConfirm,
} = useFieldCheck((value) => ({
  error: !value || value === passwordValue.value ? '' : 'The two passwords do not match.',
  notice: '',
}));

const busy = ref(false);
const formError = ref('');
const done = ref(false);
const submitButton = ref(null);

async function submit() {
  formError.value = '';
  if ([validatePassword(), validateConfirm()].includes(false)) {
    await nextTick();
    document.querySelector('[aria-invalid="true"]')?.focus();
    return false;
  }

  busy.value = true;
  try {
    await api.auth.reset({ token: token.value, password: passwordValue.value });
    done.value = true;
  } catch (caught) {
    formError.value =
      caught.code === 'RESET_INVALID'
        ? 'This reset link is invalid or has expired. Request a new one.'
        : caught.message;
    return false;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthLayout>
    <header class="auth-card__head">
      <h1>Choose a new password</h1>
      <p class="auth-card__intro">Every other signed-in session ends when you save this one.</p>
    </header>

    <div v-if="done" class="auth-done">
      <p><strong>Password saved.</strong></p>
      <p class="auth-card__intro">You can sign in with the new password now.</p>
      <button type="button" class="btn btn--primary" @click="router.push('/login')">Sign in</button>
    </div>

    <div v-else-if="!token" class="auth-done">
      <p role="alert"><strong>This link is incomplete.</strong></p>
      <p class="auth-card__intro">Open the link from your email again, or request a new one.</p>
      <RouterLink class="btn btn--secondary" to="/forgot-password">Request a new link</RouterLink>
    </div>

    <form v-else class="auth-card__form" novalidate @submit.prevent="submitButton?.fire($event)">
      <PasswordField
        id="reset-password"
        v-model="passwordValue"
        label="New password"
        autocomplete="new-password"
        :error="passwordMessage"
        :notice="passwordMessageLive"
        @blur="onPasswordBlur"
      />
      <PasswordMeter :password="passwordValue" />

      <PasswordField
        id="reset-confirm"
        v-model="confirmValue"
        label="Confirm the new password"
        autocomplete="new-password"
        :error="confirmMessage"
        @blur="onConfirmBlur"
      />

      <p v-if="formError" class="form__error" role="alert">{{ formError }}</p>

      <MorphButton
        ref="submitButton"
        class="auth-card__submit"
        label="Save the new password"
        busy-label="Saving…"
        done-label="Password saved"
        :run="submit"
        :disabled="busy"
      />
    </form>
  </AuthLayout>
</template>
