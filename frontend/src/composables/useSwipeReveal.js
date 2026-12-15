import { useSpring } from './useSpring.js';

const OPEN_AT = 0.4; // share of the action width that counts as a reveal
const FLING = 500; // px/s

/**
 * Swipe a row to reveal its actions. The pointer owns the motion while it is down (1:1, with
 * rubber-banding past both ends); the spring finishes it on release. A fling never fires the
 * action itself: it only decides which snap point the row lands on.
 */
export function useSwipeReveal({ width = 96 } = {}) {
  let body = [];
  let tracking = false;
  let horizontal = null;
  let startX = 0;
  let startY = 0;
  let startedAt = 0;
  let lastX = 0;
  let current = 0;

  const spring = useSpring({
    onUpdate: (x) => {
      current = x;
      for (const element of body) element.style.transform = `translateX(${x}px)`;
    },
  });

  function rubber(x) {
    const past = -x - width;
    return past > 0 ? -width - past * 0.25 : x;
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' || event.button > 0) return;
    if (event.target.closest('button, a, input, select, textarea')) return;
    body = [...event.currentTarget.querySelectorAll('[data-swipe-body]')];
    if (!body.length) return;
    tracking = true;
    horizontal = null;
    startX = lastX = event.clientX;
    startY = event.clientY;
    startedAt = performance.now();
    spring.stop();
  }

  function onPointerMove(event) {
    if (!tracking) return;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (horizontal === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      horizontal = Math.abs(dx) > Math.abs(dy);
    }
    if (!horizontal) return;
    const x = dx > 0 ? dx * 0.2 : rubber(dx);
    current = x;
    lastX = event.clientX;
    for (const element of body) element.style.transform = `translateX(${x}px)`;
  }

  function onPointerUp(event) {
    if (!tracking) return;
    tracking = false;
    const elapsed = Math.max(1, performance.now() - startedAt);
    // A synthetic or extremely fast flick can imply thousands of px/s; cap it so the spring
    // cannot shoot past both snap points.
    const velocity = Math.max(-2000, Math.min(2000, ((event.clientX - lastX) / elapsed) * 1000));
    const reveal = current < -width * OPEN_AT || velocity < -FLING;
    spring.to(reveal ? -width : 0, velocity);
  }

  function reset() {
    tracking = false;
    spring.to(0);
  }

  return { onPointerDown, onPointerMove, onPointerUp, reset };
}
