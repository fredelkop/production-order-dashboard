import { afterEach, describe, expect, it } from 'vitest';
import { useSpring, prefersReducedMotion } from '../src/composables/useSpring.js';
import { useStagger } from '../src/composables/useStagger.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

afterEach(() => {
  delete window.matchMedia;
});

describe('useSpring', () => {
  it('settles on the target within about 350ms', async () => {
    const spring = useSpring();
    spring.to(100);
    await wait(500);
    expect(spring.value).toBeCloseTo(100, 0);
    expect(spring.velocity).toBe(0);
  });

  it('can be retargeted mid-flight', async () => {
    const spring = useSpring();
    spring.to(100);
    await wait(100);
    spring.to(0);
    await wait(500);
    expect(spring.value).toBeCloseTo(0, 0);
  });

  it('carries release velocity into the spring', async () => {
    const spring = useSpring();
    spring.to(-96, -1200);
    await wait(60);
    expect(spring.value).toBeLessThan(-20);
    await wait(500);
    expect(spring.value).toBeCloseTo(-96, 0);
  });

  it('snaps instead of animating under reduced motion', () => {
    window.matchMedia = () => ({ matches: true });
    expect(prefersReducedMotion()).toBe(true);
    const spring = useSpring();
    spring.to(42);
    expect(spring.value).toBe(42);
  });
});

describe('useStagger', () => {
  it('steps 40ms and caps the index at 12 items', () => {
    const stagger = useStagger();
    expect(stagger(0)['--i']).toBe(0);
    expect(stagger(5)['--i']).toBe(5);
    expect(stagger(11)['--i']).toBe(11);
    expect(stagger(12)['--i']).toBe(11);
    expect(stagger(400)['--i']).toBe(11);
  });
});
