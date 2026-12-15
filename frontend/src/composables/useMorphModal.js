import { ref } from 'vue';

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  );
}

function centre(rect) {
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

/**
 * FLIP a panel out of the trigger it was opened from: the panel starts at the trigger's rect and
 * border radius, then travels and grows to its own. Content stays hidden until it lands.
 */
export function morphFrom(trigger, panel) {
  if (!trigger || !panel || prefersReducedMotion()) return null;
  const from = trigger.getBoundingClientRect();
  const to = panel.getBoundingClientRect();
  if (!from.width || !to.width) return null;

  const origin = centre(from);
  const target = centre(to);
  const scaleX = from.width / to.width;
  const scaleY = from.height / to.height;

  panel.dataset.morphing = 'true';
  const animation = panel.animate(
    [
      {
        transform: `translate(${origin.x - target.x}px, ${origin.y - target.y}px) scale(${scaleX}, ${scaleY})`,
        borderRadius: `${Math.min(from.height, from.width) / 2}px`,
        opacity: 0.4,
      },
      {
        transform: 'translate(0, 0) scale(1, 1)',
        borderRadius: getComputedStyle(panel).borderRadius,
        opacity: 1,
      },
    ],
    { duration: 260, easing: EASE },
  );
  animation.finished.then(() => delete panel.dataset.morphing).catch(() => {});
  return animation;
}

/**
 * The 150ms fade and scale the spec asks for on every way out. Returns the animation, not the
 * promise: its `fill: forwards` survives the close and would hide the next opening until the
 * caller cancels it.
 */
export function morphOut(panel) {
  if (!panel) return null;
  return panel.animate(
    [
      { opacity: 1, transform: 'scale(1)' },
      { opacity: 0, transform: 'scale(0.96)' },
    ],
    { duration: prefersReducedMotion() ? 1 : 150, easing: EASE, fill: 'forwards' },
  );
}

/** Holds the element that opened a dialog so it can morph out of it and take focus back. */
export function useMorphModal() {
  const trigger = ref(null);

  function openWith(event) {
    trigger.value = event?.currentTarget ?? event?.target ?? null;
  }

  return { trigger, openWith };
}
