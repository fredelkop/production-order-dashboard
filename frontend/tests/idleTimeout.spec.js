import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useIdleTimeout } from '../src/composables/useIdleTimeout.js';

const MINUTE = 60_000;

describe('useIdleTimeout', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('warns at 29 minutes and signs out at 30', () => {
    const onTimeout = vi.fn();
    const idle = useIdleTimeout({ enabled: true, onTimeout });

    vi.advanceTimersByTime(29 * MINUTE - 2_000);
    expect(idle.warning.value).toBe(false);

    vi.advanceTimersByTime(2_000);
    expect(idle.warning.value).toBe(true);
    expect(idle.remaining.value).toBeGreaterThan(0);
    expect(idle.remaining.value).toBeLessThanOrEqual(60);

    vi.advanceTimersByTime(61_000);
    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(idle.warning.value).toBe(false);
    idle.stop();
  });

  it('restarts the clock when the user comes back', () => {
    const onTimeout = vi.fn();
    const idle = useIdleTimeout({ enabled: true, onTimeout });

    vi.advanceTimersByTime(29 * MINUTE);
    expect(idle.warning.value).toBe(true);

    window.dispatchEvent(new Event('pointerdown'));
    expect(idle.warning.value).toBe(false);

    vi.advanceTimersByTime(29 * MINUTE);
    expect(onTimeout).not.toHaveBeenCalled();
    expect(idle.warning.value).toBe(true);

    window.dispatchEvent(new Event('keydown'));
    vi.advanceTimersByTime(10 * MINUTE);
    expect(onTimeout).not.toHaveBeenCalled();
    idle.stop();
  });

  it('does nothing while disabled', () => {
    const onTimeout = vi.fn();
    const idle = useIdleTimeout({ enabled: false, onTimeout });

    vi.advanceTimersByTime(40 * MINUTE);

    expect(idle.warning.value).toBe(false);
    expect(onTimeout).not.toHaveBeenCalled();
    idle.stop();
  });

  it('takes activity from another tab through the storage fallback', () => {
    const onTimeout = vi.fn();
    const idle = useIdleTimeout({ enabled: true, onTimeout });

    vi.advanceTimersByTime(29 * MINUTE);
    expect(idle.warning.value).toBe(true);

    window.dispatchEvent(
      new StorageEvent('storage', { key: 'sudo.auth.activity', newValue: String(Date.now()) }),
    );
    expect(idle.warning.value).toBe(false);

    vi.advanceTimersByTime(20 * MINUTE);
    expect(onTimeout).not.toHaveBeenCalled();
    idle.stop();
  });
});
