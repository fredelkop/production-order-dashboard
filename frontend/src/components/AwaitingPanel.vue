<script setup>
import { computed } from 'vue';
import AppIcon from './AppIcon.vue';
import { SUPPORT_EMAIL } from '../auth/providers.js';

const props = defineProps({
  email: { type: String, default: '' },
  role: { type: String, default: '' },
  status: { type: String, default: 'pending' },
  reason: { type: String, default: '' },
  canCheck: { type: Boolean, default: false },
  checking: { type: Boolean, default: false },
});
const emit = defineEmits(['check', 'signin']);

const approved = computed(() => props.status === 'approved');
const rejected = computed(() => props.status === 'rejected');

const copy = computed(() => {
  if (approved.value) {
    return {
      title: "You're approved",
      intro: 'Sign in to start working the queue.',
    };
  }
  if (rejected.value) {
    return {
      title: 'Registration not approved',
      intro: props.reason || 'An administrator did not approve this request.',
    };
  }
  if (props.status === 'expired') {
    return {
      title: 'Sign in again to check',
      intro: 'This status link has expired. Signing in again shows the current state of the account.',
    };
  }
  return {
    title: 'Waiting for approval',
    intro: props.role
      ? `${props.email || 'Your account'} is registered as ${props.role}. An administrator reviews new accounts by hand.`
      : 'Your registration is saved. An administrator reviews new accounts by hand.',
  };
});
</script>

<template>
  <div class="awaiting">
    <header class="auth-card__head">
      <h1>{{ copy.title }}</h1>
      <p class="auth-card__intro">{{ copy.intro }}</p>
    </header>

    <ol class="tracker">
      <li class="tracker__step is-done">
        <span class="tracker__mark"><AppIcon name="check" :size="14" /></span>
        <span>
          <span class="tracker__title">Registered</span>
          <span class="tracker__detail">{{ email || 'Your details are saved.' }}</span>
        </span>
      </li>
      <li
        class="tracker__step"
        :class="{ 'is-done': approved, 'is-stopped': rejected, 'is-current': status === 'pending' }"
      >
        <span class="tracker__mark">
          <AppIcon v-if="approved" name="check" :size="14" />
          <template v-else>2</template>
        </span>
        <span>
          <span class="tracker__title">Administrator review</span>
          <span class="tracker__detail">
            There is no fixed review time. You can sign in as soon as the account is approved.
          </span>
        </span>
      </li>
      <li class="tracker__step" :class="{ 'is-done': approved }">
        <span class="tracker__mark">
          <AppIcon v-if="approved" name="check" :size="14" />
          <template v-else>3</template>
        </span>
        <span>
          <span class="tracker__title">Approved</span>
          <span class="tracker__detail">The account can sign in and work the queue.</span>
        </span>
      </li>
    </ol>

    <div class="auth-card__row auth-card__row--end">
      <button
        v-if="approved"
        type="button"
        class="btn btn--primary"
        @click="emit('signin')"
      >
        Sign in
      </button>
      <button
        v-else-if="canCheck"
        type="button"
        class="btn btn--secondary"
        :disabled="checking"
        @click="emit('check')"
      >
        {{ checking ? 'Checking…' : 'Check now' }}
      </button>
      <button
        v-else
        type="button"
        class="btn btn--primary"
        @click="emit('signin')"
      >
        Back to sign in
      </button>
    </div>

    <p class="auth-card__aside">
      Your email cannot be changed on this page. If it is wrong, contact the administrator at
      <a :href="`mailto:${SUPPORT_EMAIL}`">{{ SUPPORT_EMAIL }}</a
      >.
    </p>
  </div>
</template>
