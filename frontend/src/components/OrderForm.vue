<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue';
import AppIcon from './AppIcon.vue';
import MorphButton from './MorphButton.vue';

const props = defineProps({
  initial: { type: Object, default: null },
  /** Returns a promise; a rejection is what makes the button show its error state. */
  onSubmit: { type: Function, required: true },
  submitLabel: { type: String, default: 'Create order' },
});
const emit = defineEmits(['cancel']);

const form = reactive({ productName: '', quantity: '', dueDate: '' });
const errors = reactive({ productName: '', quantity: '', dueDate: '' });
const touched = reactive({ productName: false, quantity: false, dueDate: false });

const productInput = ref(null);
const quantityInput = ref(null);
const dueInput = ref(null);
const submitButton = ref(null);

const fields = [
  { key: 'productName', input: productInput },
  { key: 'quantity', input: quantityInput },
  { key: 'dueDate', input: dueInput },
];

watch(
  () => props.initial,
  (seed) => {
    form.productName = seed?.productName ?? '';
    form.quantity = seed?.quantity ?? '';
    form.dueDate = seed?.dueDate ?? '';
    clearErrors();
  },
  { immediate: true },
);

function clearErrors() {
  for (const key of Object.keys(errors)) {
    errors[key] = '';
    touched[key] = false;
  }
}

function describedBy(key) {
  const hint = `order-${key}-hint`;
  return errors[key] ? `${hint} order-${key}-error` : hint;
}

function fieldError(key) {
  if (key === 'productName') {
    const name = form.productName.trim();
    if (!name) return 'Enter the product name.';
    if (name.length > 120) return 'Keep the product name under 120 characters.';
    return '';
  }

  if (key === 'quantity') {
    const quantity = Number(form.quantity);
    if (!form.quantity) return 'Enter a quantity.';
    if (!Number.isInteger(quantity)) return 'Use a whole number, for example 250.';
    if (quantity < 1) return 'Quantity must be at least 1.';
    if (quantity > 1_000_000) return 'Quantity must be 1,000,000 or less.';
    return '';
  }

  if (!form.dueDate) return 'Choose a due date.';
  if (Number.isNaN(Date.parse(form.dueDate))) return 'Use the date picker.';
  return '';
}

function validate() {
  for (const key of Object.keys(errors)) errors[key] = fieldError(key);
  return !Object.values(errors).some(Boolean);
}

// Reward early, punish late: a field the user never filled waits for submit, but one they
// leave after typing is checked on blur.
function onBlur(key) {
  if (!touched[key] && !form[key]) return;
  touched[key] = true;
  errors[key] = fieldError(key);
}

const formValid = computed(() =>
  ['productName', 'quantity', 'dueDate'].every((key) => !fieldError(key)),
);

async function submit() {
  if (!validate()) {
    await nextTick();
    fields.find((field) => errors[field.key])?.input.value?.focus();
    throw new Error('Check the highlighted fields first.');
  }
  return props.onSubmit({
    productName: form.productName.trim(),
    quantity: Number(form.quantity),
    dueDate: form.dueDate,
  });
}
</script>

<template>
  <form class="form" novalidate @submit.prevent="submitButton?.fire($event)">
    <div class="form__grid">
      <div class="field">
        <label class="field__label" for="order-productName">Product name</label>
        <input
          id="order-productName"
          ref="productInput"
          v-model="form.productName"
          class="input"
          name="productName"
          type="text"
          maxlength="120"
          data-autofocus
          autocomplete="off"
          :aria-invalid="Boolean(errors.productName)"
          :aria-describedby="describedBy('productName')"
          @blur="onBlur('productName')"
        />
        <p id="order-productName-hint" class="field__hint">
          What the line should build. For example, “CNC Aerospace Aluminum Housing”.
        </p>
        <p v-if="errors.productName" id="order-productName-error" class="field__error">
          {{ errors.productName }}
        </p>
      </div>

      <div class="field">
        <label class="field__label" for="order-quantity">Quantity</label>
        <input
          id="order-quantity"
          ref="quantityInput"
          v-model="form.quantity"
          class="input tabular"
          name="quantity"
          type="number"
          min="1"
          step="1"
          inputmode="numeric"
          :aria-invalid="Boolean(errors.quantity)"
          :aria-describedby="describedBy('quantity')"
          @blur="onBlur('quantity')"
        />
        <p id="order-quantity-hint" class="field__hint">Whole units to build, from 1 upward.</p>
        <p v-if="errors.quantity" id="order-quantity-error" class="field__error">
          {{ errors.quantity }}
        </p>
      </div>

      <div class="field">
        <label class="field__label" for="order-dueDate">Due date</label>
        <input
          id="order-dueDate"
          ref="dueInput"
          v-model="form.dueDate"
          class="input tabular"
          name="dueDate"
          type="date"
          :aria-invalid="Boolean(errors.dueDate)"
          :aria-describedby="describedBy('dueDate')"
          @blur="onBlur('dueDate')"
        />
        <p id="order-dueDate-hint" class="field__hint">Kuala Lumpur business date.</p>
        <p v-if="errors.dueDate" id="order-dueDate-error" class="field__error">
          {{ errors.dueDate }}
        </p>
      </div>
    </div>

    <p v-if="formValid" class="form__ok">
      <AppIcon name="check" />
      Ready to create
    </p>

    <div class="form__actions">
      <MorphButton ref="submitButton" :label="submitLabel" :run="submit" />
      <button type="button" class="btn btn--ghost" @click="emit('cancel')">Cancel</button>
    </div>
  </form>
</template>
