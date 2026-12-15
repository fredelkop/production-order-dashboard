<script setup>
// Two real radios rendered as cards. Admin is never offered: only an administrator can grant it.
defineProps({
  modelValue: { type: String, default: '' },
});
const emit = defineEmits(['update:modelValue']);

const ROLES = [
  {
    value: 'Production Manager',
    title: 'Production Manager',
    detail: 'Plan orders, manage items and approve the work of the line.',
  },
  {
    value: 'Shop Floor Operator',
    title: 'Shop Floor Operator',
    detail: 'Work the queue and move each order along the line.',
  },
];
</script>

<template>
  <fieldset class="role-choice">
    <legend class="field__label">Your role</legend>
    <div class="role-grid">
      <label
        v-for="role in ROLES"
        :key="role.value"
        class="role-card"
        :class="{ 'is-active': modelValue === role.value }"
      >
        <input
          type="radio"
          name="requestedRole"
          :value="role.value"
          :checked="modelValue === role.value"
          @change="emit('update:modelValue', role.value)"
        />
        <span class="role-card__title">{{ role.title }}</span>
        <span class="role-card__detail">{{ role.detail }}</span>
      </label>
    </div>
    <p class="field__hint">An administrator confirms the role when the account is approved.</p>
  </fieldset>
</template>
