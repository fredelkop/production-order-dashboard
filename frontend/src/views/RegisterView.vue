<script setup>
import { nextTick, ref } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import AuthLayout from '../components/AuthLayout.vue';
import GoogleButton from '../components/GoogleButton.vue';
import MorphButton from '../components/MorphButton.vue';
import PasswordField from '../components/PasswordField.vue';
import PasswordMeter from '../components/PasswordMeter.vue';
import RoleChoice from '../components/RoleChoice.vue';
import { emailError, nameError, passwordError, passwordNotice } from '../auth/passwordRules.js';
import { googleConfigured, recaptchaToken } from '../auth/providers.js';
import { useAuthStore } from '../stores/auth.js';
import { useCountdown } from '../composables/useCountdown.js';
import { useFieldCheck } from '../composables/useFieldCheck.js';
import { useUiStore } from '../stores/ui.js';

const router = useRouter();
const auth = useAuthStore();
const ui = useUiStore();
const countdown = useCountdown();

const {
  value: nameValue,
  error: nameMessage,
  onBlur: onNameBlur,
  validate: validateName,
} = useFieldCheck((value) => ({ error: nameError(value), notice: '' }));

const {
  value: emailValue,
  error: emailMessage,
  onBlur: onEmailBlur,
  validate: validateEmail,
} = useFieldCheck((value) => ({ error: emailError(value), notice: '' }));

const {
  value: passwordValue,
  error: passwordMessage,
  notice: passwordMessageLive,
  onBlur: onPasswordBlur,
  validate: validatePassword,
} = useFieldCheck((value) => ({
  error: passwordError(value),
  notice: passwordNotice(value, emailValue.value),
}));

const role = ref('');
const roleError = ref('');
const website = ref('');
const formError = ref('');
const googleTicket = ref('');
const googleRole = ref('');
const googleError = ref('');
const submitButton = ref(null);

async function submit() {
  formError.value = '';
  roleError.value = role.value ? '' : 'Choose the role you are applying for.';
  const fields = [validateName(), validateEmail(), validatePassword()];
  if (fields.includes(false) || roleError.value) {
    await nextTick();
    (
      document.querySelector('[aria-invalid="true"]') ?? document.querySelector('.role-card input')
    )?.focus();
    return false;
  }

  const result = await auth.register({
    name: nameValue.value.trim(),
    email: emailValue.value.trim(),
    password: passwordValue.value,
    requestedRole: role.value,
    website: website.value,
    recaptchaToken: await recaptchaToken('register'),
  });

  if (result.ok) return router.push({ name: 'awaiting-confirmation' });
  formError.value = result.error?.message ?? 'Registration failed. Try again.';
  if (result.error?.status === 429) countdown.start(result.error.retryAfter || 60);
  return false;
}

async function onGoogle({ credential, nonce }) {
  googleError.value = '';
  const result = await auth.signInWithGoogle({
    credential,
    nonce,
    recaptchaToken: await recaptchaToken('register'),
  });
  if (result.ok) return router.replace('/');
  if (result.pending) return router.push({ name: 'awaiting-confirmation' });
  if (result.needsRole) {
    googleTicket.value = result.signupTicket;
    return;
  }
  googleError.value = result.error?.message ?? 'Google could not complete the sign-up.';
}

async function completeGoogle() {
  googleError.value = '';
  if (!googleRole.value) {
    googleError.value = 'Choose a role to continue.';
    return;
  }
  const result = await auth.completeGoogleSignup(googleTicket.value, googleRole.value);
  if (result.ok) return router.push({ name: 'awaiting-confirmation' });
  googleError.value = result.error?.message ?? 'That step expired. Try Google again.';
}
</script>

<template>
  <AuthLayout>
    <header class="auth-card__head">
      <h1>Create an account</h1>
      <p class="auth-card__intro">
        An administrator approves every new account. You can sign in as soon as yours is approved.
      </p>
    </header>

    <template v-if="!googleTicket">
      <GoogleButton :theme="ui.theme" @credential="onGoogle" />
      <p v-if="googleError" class="form__error" role="alert">{{ googleError }}</p>
      <p v-if="googleConfigured" class="auth-divider">or register with email</p>

      <form class="auth-card__form" novalidate @submit.prevent="submitButton?.fire($event)">
        <!-- Bots fill every field they find; people never see this one. -->
        <div class="hp-field" aria-hidden="true">
          <label for="register-website">Website</label>
          <input id="register-website" v-model="website" tabindex="-1" autocomplete="off" />
        </div>

        <div class="field">
          <label class="field__label" for="register-name">Full name</label>
          <input
            id="register-name"
            v-model="nameValue"
            class="input"
            type="text"
            autocomplete="name"
            :aria-invalid="Boolean(nameMessage)"
            :aria-describedby="nameMessage ? 'register-name-error' : undefined"
            @blur="onNameBlur"
          />
          <p v-if="nameMessage" id="register-name-error" class="field__error">{{ nameMessage }}</p>
        </div>

        <div class="field">
          <label class="field__label" for="register-email">Work email</label>
          <input
            id="register-email"
            v-model="emailValue"
            class="input"
            type="email"
            autocomplete="username"
            inputmode="email"
            autocapitalize="none"
            spellcheck="false"
            :aria-invalid="Boolean(emailMessage)"
            :aria-describedby="emailMessage ? 'register-email-error' : undefined"
            @blur="onEmailBlur"
          />
          <p v-if="emailMessage" id="register-email-error" class="field__error">
            {{ emailMessage }}
          </p>
        </div>

        <PasswordField
          id="register-password"
          v-model="passwordValue"
          label="Password"
          autocomplete="new-password"
          hint="At least 10 characters."
          :error="passwordMessage"
          :notice="passwordMessageLive"
          @blur="onPasswordBlur"
        />
        <PasswordMeter :password="passwordValue" :email="emailValue" />

        <RoleChoice v-model="role" />
        <p v-if="roleError" class="field__error">{{ roleError }}</p>

        <p v-if="formError" class="form__error" role="alert">{{ formError }}</p>
        <p
          v-if="countdown.active.value"
          class="auth-notice auth-notice--warning"
          aria-live="polite"
        >
          Too many attempts. Try again in {{ countdown.label.value }}.
        </p>

        <MorphButton
          ref="submitButton"
          class="auth-card__submit"
          label="Request an account"
          busy-label="Sending…"
          done-label="Request sent"
          :run="submit"
          :disabled="auth.busy || countdown.active.value"
        />
      </form>
    </template>

    <div v-else class="auth-card__form">
      <h2 class="auth-card__subtitle">Choose a role</h2>
      <RoleChoice v-model="googleRole" />
      <p v-if="googleError" class="form__error" role="alert">{{ googleError }}</p>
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

    <p class="auth-card__alt">Already approved? <RouterLink to="/login">Sign in</RouterLink></p>
  </AuthLayout>
</template>
