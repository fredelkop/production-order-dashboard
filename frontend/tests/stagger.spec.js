import { describe, expect, it } from 'vitest';
import { useStagger } from '../src/composables/useStagger.js';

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
