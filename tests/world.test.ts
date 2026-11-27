import { describe, expect, it } from 'vitest';
import { monumentSlotX, W } from '../src/world';

describe('monumentSlotX', () => {
  it('gives six distinct slots that stay off the nest mound in the middle', () => {
    const xs = [0, 1, 2, 3, 4, 5].map(monumentSlotX);
    expect(new Set(xs).size).toBe(6);
    for (const x of xs) {
      expect(Math.abs(x - W / 2)).toBeGreaterThan(100);
      expect(x).toBeGreaterThan(60);
      expect(x).toBeLessThan(W - 60);
    }
  });
  it('offsets repeats so a seventh monument does not overlap the first', () => {
    expect(Math.abs(monumentSlotX(6) - monumentSlotX(0))).toBeGreaterThanOrEqual(40);
  });
});
