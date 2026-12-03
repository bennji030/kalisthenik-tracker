import { describe, expect, it } from 'vitest';
import { sphereAlpha } from './particleOrb';

describe('sphereAlpha', () => {
  it('matches the old formula with floor 0.2', () => {
    for (const d of [0, 0.5, 1]) expect(sphereAlpha(d, 0.2)).toBeCloseTo(0.2 + 0.7 * d, 10);
  });
  it('rises with depth', () => {
    expect(sphereAlpha(0.2, 0.5)).toBeLessThan(sphereAlpha(0.8, 0.5));
  });
  it('is the floor at the back and 0.9 at the front', () => {
    for (const f of [0.2, 0.45, 0.6]) {
      expect(sphereAlpha(0, f)).toBe(f);
      expect(sphereAlpha(1, f)).toBeCloseTo(0.9, 10);
    }
  });
});
