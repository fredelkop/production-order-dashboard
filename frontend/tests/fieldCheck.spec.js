import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useFieldCheck } from '../src/composables/useFieldCheck.js';

const check = (value) => ({
  error: value.length < 3 ? 'Too short.' : '',
  notice: value === 'password' ? 'Common password.' : '',
});

describe('useFieldCheck timing', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('stays quiet while the user is still typing', async () => {
    const field = useFieldCheck(check);
    field.value.value = 'ab';
    await nextTick();

    expect(field.error.value).toBe('');
  });

  it('shows the error on blur, not before', async () => {
    const field = useFieldCheck(check);
    field.value.value = 'ab';
    await nextTick();
    expect(field.error.value).toBe('');

    field.onBlur();

    expect(field.error.value).toBe('Too short.');
  });

  it('shows an immediate notice the moment the password is a known one', async () => {
    const field = useFieldCheck(check);
    field.value.value = 'password';
    await nextTick();

    expect(field.notice.value).toBe('Common password.');
  });

  it('clears the error as soon as the value becomes valid', async () => {
    const field = useFieldCheck(check);
    field.value.value = 'ab';
    field.onBlur();
    expect(field.error.value).toBe('Too short.');

    field.value.value = 'correct horse';
    await nextTick();

    expect(field.error.value).toBe('');
  });

  it('waits 800 ms before re-showing an error on a field the user has left once', async () => {
    const field = useFieldCheck(check);
    field.onBlur();
    field.value.value = 'abc';
    await nextTick();
    expect(field.error.value).toBe('');

    field.value.value = 'ab';
    await nextTick();
    expect(field.error.value).toBe('');

    vi.advanceTimersByTime(799);
    expect(field.error.value).toBe('');

    vi.advanceTimersByTime(1);
    expect(field.error.value).toBe('Too short.');
  });

  it('validates immediately on submit', () => {
    const field = useFieldCheck(check);

    expect(field.validate()).toBe(false);
    expect(field.error.value).toBe('Too short.');
  });
});
