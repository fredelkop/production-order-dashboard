import { getCurrentInstance, onBeforeUnmount } from 'vue';

const ENABLED = typeof requestAnimationFrame === 'function';

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

/**
 * Stiffness 400, damping 28, mass 1: settles in about 350ms, carries release velocity and can be
 * retargeted mid-flight. Writes plain numbers; the caller applies them to `transform`.
 */
export function useSpring({ stiffness = 400, damping = 28, mass = 1, onUpdate } = {}) {
  let position = 0;
  let target = 0;
  let velocity = 0;
  let frame = 0;
  let last = 0;

  function emit() {
    onUpdate?.(position);
  }

  function tick(now) {
    const dt = Math.min((now - (last || now)) / 1000, 1 / 30);
    last = now;
    velocity += ((-stiffness * (position - target) - damping * velocity) / mass) * dt;
    position += velocity * dt;

    const settled = Math.abs(position - target) < 0.25 && Math.abs(velocity) < 4;
    if (settled) {
      position = target;
      velocity = 0;
      frame = 0;
      last = 0;
      emit();
      return;
    }
    emit();
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }

  /** Jump without animating (initial paint, reduced motion). */
  function set(value) {
    stop();
    position = value;
    target = value;
    velocity = 0;
    emit();
  }

  function to(value, seedVelocity = 0) {
    target = value;
    if (prefersReducedMotion() || !ENABLED) {
      set(value);
      return;
    }
    velocity = seedVelocity;
    if (!frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    }
  }

  if (getCurrentInstance()) onBeforeUnmount(stop);

  return {
    to,
    set,
    stop,
    get value() {
      return position;
    },
    get velocity() {
      return velocity;
    },
  };
}
