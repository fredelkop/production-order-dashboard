<script setup>
import { nextTick, ref } from 'vue';
import { RouterLink } from 'vue-router';
import AuthLayout from '../components/AuthLayout.vue';
import MorphButton from '../components/MorphButton.vue';
import { api } from '../api/client.js';
import { emailError } from '../auth/passwordRules.js';
import { recaptchaToken } from '../auth/providers.js';
import { useCountdown } from '../composables/useCountdown.js';
import { useFieldCheck } from '../composables/useFieldCheck.js';

const field = useFieldCheck((value) => ({ error: emailError(value), notice: '' }));
const sent = ref(false);
const busy = ref(false);
const formError = ref('');
const countdown = useCountdown();
const submitButton = ref(null);

async function submit() {
  formError.value = '';
  if (!field.validate()) {
    await nextTick();
    document.querySelector('[aria-invalid="true"]')?.focus();
    return false;
  }

  busy.value = true;
  try {
    await api.auth.forgot({
      email: field.value.value.trim(),
      recaptchaToken: await recaptchaToken('forgot_password'),
    });
    sent.value = true;
  } catch (caught) {
    formError.value = caught.message;
    if (caught.status === 429) countdown.start(caught.retryAfter || 60);
    return false;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthLayout>
    <header class="auth-card__head">
      <h1>Reset your password</h1>
      <p class="auth-card__intro">
        Enter the email address on the account and we'll send a link that lets you choose a new
        password.
      </p>
    </header>

    <div v-if="sent" class="auth-done">
      <p><strong>Check your inbox.</strong></p>
      <p class="auth-card__intro">
        If that address has an account, the link is on its way. It is valid for a short time and can
        be used once.
      </p>
      <RouterLink class="btn btn--secondary" to="/login">Back to sign in</RouterLink>
    </div>

    <form v-else class="auth-card__form" novalidate @submit.prevent="submitButton?.fire($event)">
      <div class="field">
        <label class="field__label" for="forgot-email">Email</label>
        <input
          id="forgot-email"
          v-model="field.value.value"
          class="input"
          type="email"
          autocomplete="username"
          inputmode="email"
          autocapitalize="none"
          spellcheck="false"
          data-autofocus
          :aria-invalid="Boolean(field.error.value)"
          :aria-describedby="field.error.value ? 'forgot-email-error' : undefined"
          @blur="field.onBlur"
        />
        <p v-if="field.error.value" id="forgot-email-error" class="field__error">
          {{ field.error.value }}
        </p>
      </div>

      <p v-if="formError" class="form__error" role="alert">{{ formError }}</p>
      <p v-if="countdown.active.value" class="auth-notice auth-notice--warning" aria-live="polite">
        Too many attempts. Try again in {{ countdown.label.value }}.
      </p>

      <MorphButton
        ref="submitButton"
        class="auth-card__submit"
        label="Send the link"
        busy-label="Sending…"
        done-label="Link sent"
        :run="submit"
        :disabled="busy || countdown.active.value"
      />
    </form>

    <p class="auth-card__alt">
      Remembered it? <RouterLink to="/login">Sign in</RouterLink>
    </p>
  </AuthLayout>
</template>
