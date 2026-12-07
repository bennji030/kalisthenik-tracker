import { describe, expect, it } from 'vitest';
import { COUNT_UP_MS, countUpProgress, countUpValue, easeOut } from './countUp';

describe('countUp', () => {
  it('starts at 0 and ends exactly on the target', () => {
    expect(countUpValue(1800, 0)).toBe(0);
    expect(countUpValue(1800, COUNT_UP_MS)).toBe(1800);
    expect(countUpValue(1800, COUNT_UP_MS * 5)).toBe(1800);
    expect(countUpValue(1801, COUNT_UP_MS)).toBe(1801);
  });

  it('never decreases over time', () => {
    let prev = -1;
    for (let t = 0; t <= COUNT_UP_MS + 100; t += 10) {
      const v = countUpValue(2345, t);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it('eases out: more than half at half time', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(countUpValue(1000, COUNT_UP_MS / 2)).toBeGreaterThan(500);
  });

  it('clamps odd input', () => {
    expect(countUpProgress(-50)).toBe(0);
    expect(countUpProgress(NaN)).toBe(0);
    expect(countUpProgress(100, 0)).toBe(1);
    expect(countUpProgress(0, -5)).toBe(1);
    expect(countUpValue(500, 10, 0)).toBe(500);
  });

  it('keeps target 0 at 0', () => {
    expect(countUpValue(0, 300)).toBe(0);
    expect(countUpValue(0, COUNT_UP_MS)).toBe(0);
  });
});
