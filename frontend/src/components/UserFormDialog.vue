<script setup>
import { nextTick, reactive, ref, watch } from 'vue';
import BaseDialog from './BaseDialog.vue';
import MorphButton from './MorphButton.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  user: { type: Object, default: null },
  trigger: { type: Object, default: null },
  /** Returns a promise; a rejection puts the button into its error state. */
  onSubmit: { type: Function, required: true },
});
const emit = defineEmits(['close']);

const ROLES = ['Admin', 'Production Manager', 'Shop Floor Operator'];
const STATUSES = [
  { value: 'approved', label: 'Approved' },
  { value: 'pending', label: 'Pending approval' },
  { value: 'suspended', label: 'Suspended' },
];

const form = reactive({
  name: '',
  email: '',
  role: 'Shop Floor Operator',
  status: 'approved',
  sendInvite: true,
});
const errors = reactive({ name: '', email: '' });
const nameInput = ref(null);
const submitButton = ref(null);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    Object.assign(form, {
      name: props.user?.name ?? '',
      email: props.user?.email ?? '',
      role: props.user?.role ?? 'Shop Floor Operator',
      status: props.user?.status ?? 'approved',
      sendInvite: true,
    });
    Object.assign(errors, { name: '', email: '' });
    nextTick(() => nameInput.value?.focus());
  },
);

function submit() {
  const name = form.name.trim();
  const email = form.email.trim().toLowerCase();
  errors.name = name.length >= 2 && name.length <= 120 ? '' : 'Use 2–120 characters.';
  errors.email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? '' : 'Enter a valid email address.';
  if (errors.name || errors.email) {
    nextTick(() => (errors.name ? nameInput.value : null)?.focus());
    return false;
  }
  return props.onSubmit({
    id: props.user?.id,
    version: props.user?.version,
    name,
    email,
    role: form.role,
    status: form.status,
    sendInvite: form.sendInvite,
  });
}
</script>

<template>
  <BaseDialog
    :open="open"
    :trigger="trigger"
    :title="user ? 'Edit user' : 'New user'"
    @close="emit('close')"
  >
    <form class="form" novalidate @submit.prevent="submitButton?.fire($event)">
      <div class="field">
        <label class="field__label" for="user-name">Full name</label>
        <input
          id="user-name"
          ref="nameInput"
          v-model="form.name"
          class="input"
          name="name"
          maxlength="120"
          autocomplete="off"
          :aria-invalid="Boolean(errors.name)"
          aria-describedby="user-name-error"
        />
        <p v-show="errors.name" id="user-name-error" class="field__error">{{ errors.name }}</p>
      </div>

      <div class="field">
        <label class="field__label" for="user-email">Email</label>
        <input
          id="user-email"
          v-model="form.email"
          class="input"
          name="email"
          type="email"
          maxlength="200"
          autocomplete="off"
          :readonly="Boolean(user)"
          :aria-invalid="Boolean(errors.email)"
          aria-describedby="user-email-hint user-email-error"
        />
        <p id="user-email-hint" class="field__hint">
          {{
            user
              ? 'The email is the account id and cannot be changed.'
              : 'The invite goes to this address.'
          }}
        </p>
        <p v-show="errors.email" id="user-email-error" class="field__error">{{ errors.email }}</p>
      </div>

      <div class="form__grid">
        <div class="field">
          <label class="field__label" for="user-role">Role</label>
          <select id="user-role" v-model="form.role" class="role-select" name="role">
            <option v-for="role in ROLES" :key="role" :value="role">{{ role }}</option>
          </select>
          <p class="field__hint">Only an administrator can grant the Admin role.</p>
        </div>

        <div class="field">
          <label class="field__label" for="user-status">Status</label>
          <select id="user-status" v-model="form.status" class="role-select" name="status">
            <option v-for="state in STATUSES" :key="state.value" :value="state.value">
              {{ state.label }}
            </option>
          </select>
        </div>
      </div>

      <label v-if="!user" class="checkline">
        <input v-model="form.sendInvite" type="checkbox" name="sendInvite" />
        <span>Email a password-setup link now</span>
      </label>

      <div class="form__actions">
        <MorphButton
          ref="submitButton"
          :label="user ? 'Save changes' : 'Create user'"
          :done-label="user ? 'Changes saved' : 'User created'"
          :run="submit"
        />
        <button type="button" class="btn btn--ghost" @click="emit('close')">Cancel</button>
      </div>
    </form>
  </BaseDialog>
</template>
