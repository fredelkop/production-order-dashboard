import { computed, getCurrentInstance, onBeforeUnmount, ref, watch } from 'vue';

/**
 * Reward early, punish late.
 * - A notice (common password, email inside the password) is shown the moment it is true.
 * - An error waits for blur, submit, or 800 ms of quiet after the field has been left once.
 * - It clears the instant the value becomes valid, so red never appears mid-word.
 *
 * `check(value)` returns `{ error, notice }`; both are plain strings.
 */
export function useFieldCheck(check, { debounceMs = 800 } = {}) {
  const value = ref('');
  const error = ref('');
  const notice = ref('');
  const left = ref(false);
  const submitted = ref(false);
  let timer = null;

  const result = computed(() => check(value.value));
  const valid = computed(() => !result.value.error && !result.value.notice);

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  watch(value, () => {
    notice.value = result.value.notice;
    const next = result.value.error;
    if (!next) {
      error.value = '';
      clearTimer();
      return;
    }
    if (!left.value && !submitted.value) return;
    clearTimer();
    timer = setTimeout(() => {
      error.value = next;
    }, debounceMs);
  });

  function onBlur() {
    left.value = true;
    clearTimer();
    error.value = result.value.error;
    notice.value = result.value.notice;
  }

  function validate() {
    submitted.value = true;
    clearTimer();
    error.value = result.value.error;
    notice.value = result.value.notice;
    return valid.value;
  }

  function reset() {
    value.value = '';
    error.value = '';
    notice.value = '';
    left.value = false;
    submitted.value = false;
    clearTimer();
  }

  if (getCurrentInstance()) onBeforeUnmount(clearTimer);

  return { value, error, notice, valid, onBlur, validate, reset };
}
