<script setup>
import { computed, nextTick, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import AuthLayout from '../components/AuthLayout.vue';
import GoogleButton from '../components/GoogleButton.vue';
import MorphButton from '../components/MorphButton.vue';
import PasswordField from '../components/PasswordField.vue';
import RoleChoice from '../components/RoleChoice.vue';
import { useAuthStore } from '../stores/auth.js';
import { useCountdown } from '../composables/useCountdown.js';
import { useFieldCheck } from '../composables/useFieldCheck.js';
import { useUiStore } from '../stores/ui.js';
import { emailError } from '../auth/passwordRules.js';
import { googleConfigured, recaptchaToken } from '../auth/providers.js';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const ui = useUiStore();
const countdown = useCountdown();

// Login never tells the user which part was wrong, so the only local rule is "required".
const {
  value: email,
  error: emailMessage,
  onBlur: onEmailBlur,
  validate: validateEmail,
} = useFieldCheck((value) => ({ error: emailError(value), notice: '' }));

const {
  value: password,
  error: passwordMessage,
  onBlur: onPasswordBlur,
  validate: validatePassword,
} = useFieldCheck((value) => ({
  error: value ? '' : 'Enter your password.',
  notice: '',
}));

const phase = ref('idle');
const formError = ref('');
const googleTicket = ref('');
const googleRole = ref('');
const submitButton = ref(null);

const reason = computed(() => String(route.query.reason ?? ''));
const redirectTarget = computed(() => {
  const raw = String(route.query.redirect ?? '');
  const safe = raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/login');
  return safe ? raw : '/';
});

async function onSubmit() {
  formError.value = '';
  const okEmail = validateEmail();
  const okPassword = validatePassword();
  if (!okEmail || !okPassword) {
    await nextTick();
    document.querySelector('[aria-invalid="true"]')?.focus();
    return false;
  }

  phase.value = 'leaving';
  const result = await auth.signIn({
    email: email.value.trim(),
    password: password.value,
    recaptchaToken: await recaptchaToken('login'),
  });

  if (result.ok) return router.replace(redirectTarget.value);
  phase.value = 'idle';

  if (result.pending) return router.replace({ name: 'awaiting-confirmation' });
  formError.value = result.error?.message ?? 'Sign-in failed. Try again.';
  if (result.error?.status === 429) countdown.start(result.error.retryAfter || 60);
  return false;
}

async function onGoogle({ credential, nonce }) {
  formError.value = '';
  const result = await auth.signInWithGoogle({
    credential,
    nonce,
    recaptchaToken: await recaptchaToken('google'),
  });

  if (result.ok) return router.replace(redirectTarget.value);
  if (result.needsRole) {
    googleTicket.value = result.signupTicket;
    return;
  }
  if (result.pending) return router.replace({ name: 'awaiting-confirmation' });
  formError.value = result.error?.message ?? 'Google sign-in failed. Try again.';
}

async function completeGoogle() {
  formError.value = '';
  if (!googleRole.value) {
    formError.value = 'Choose a role to continue.';
    return;
  }
  const result = await auth.completeGoogleSignup(googleTicket.value, googleRole.value);
  if (result.ok) return router.replace({ name: 'awaiting-confirmation' });
  formError.value = result.error?.message ?? 'That step expired. Try Google sign-in again.';
}
</script>

<template>
  <AuthLayout>
    <header class="auth-card__head">
      <h1>Sign in</h1>
      <p class="auth-card__intro">Use the account your administrator approved.</p>
    </header>

    <p v-if="reason === 'timeout'" class="auth-notice">
      You were signed out after 30 minutes of inactivity. Sign in to pick up where you left off.
    </p>
    <p v-else-if="reason === 'expired'" class="auth-notice">
      Your session has ended. Sign in again to continue.
    </p>

    <form
      v-if="!googleTicket"
      class="auth-card__form"
      :class="{ 'auth-leaving': phase === 'leaving' }"
      novalidate
      @submit.prevent="submitButton?.fire($event)"
    >
      <div class="field">
        <label class="field__label" for="login-email">Email</label>
        <input
          id="login-email"
          v-model="email"
          class="input"
          type="email"
          autocomplete="username"
          inputmode="email"
          autocapitalize="none"
          spellcheck="false"
          data-autofocus
          :aria-invalid="Boolean(emailMessage)"
          :aria-describedby="emailMessage ? 'login-email-error' : undefined"
          @blur="onEmailBlur"
        />
        <p v-if="emailMessage" id="login-email-error" class="field__error">{{ emailMessage }}</p>
      </div>

      <PasswordField
        id="login-password"
        v-model="password"
        label="Password"
        autocomplete="current-password"
        :error="passwordMessage"
        @blur="onPasswordBlur"
      />

      <div class="auth-card__row">
        <RouterLink to="/forgot-password">Forgot password?</RouterLink>
      </div>

      <p v-if="formError" class="form__error" role="alert">{{ formError }}</p>
      <p v-if="countdown.active.value" class="auth-notice auth-notice--warning" aria-live="polite">
        Too many attempts. Try again in {{ countdown.label.value }}.
      </p>

      <MorphButton
        ref="submitButton"
        class="auth-card__submit"
        label="Sign in"
        busy-label="Signing in…"
        done-label="Signed in"
        :run="onSubmit"
        :disabled="auth.busy || countdown.active.value"
      />
    </form>

    <template v-if="!googleTicket">
      <p v-if="googleConfigured" class="auth-divider">or</p>
      <GoogleButton :theme="ui.theme" @credential="onGoogle" />
    </template>

    <div v-else class="auth-card__form">
      <h2 class="auth-card__subtitle">Choose a role</h2>
      <RoleChoice v-model="googleRole" />
      <p v-if="formError" class="form__error" role="alert">{{ formError }}</p>
      <div class="auth-card__row auth-card__row--end">
        <button
          type="button"
          class="btn btn--primary"
          :disabled="auth.busy"
          @click="completeGoogle"
        >
          Continue
        </button>
        <button type="button" class="btn btn--ghost" @click="googleTicket = ''">Cancel</button>
      </div>
    </div>

    <p class="auth-card__alt">
      New here? <RouterLink to="/register">Create an account</RouterLink>
    </p>
  </AuthLayout>
</template>
