import { describe, expect, it } from 'vitest';
import { PUSH_RADIUS, PUSH_STRENGTH, repel } from './orbTouch';
import { fitWord, truncateText } from './particleOrb';

/** Orb width on a 390 px phone: 40 % of the page width minus 2 × 16 px padding. */
const SIZE = 0.4 * (390 - 32);

describe('finger scatter on a 390 px phone', () => {
  const radius = SIZE * PUSH_RADIUS;
  const strength = SIZE * PUSH_STRENGTH;
  const out = { x: 0, y: 0 };
  const pushAt = (d: number) => {
    repel(100 + d, 100, 100, 100, radius, strength, out);
    return Math.hypot(out.x, out.y);
  };

  it('reaches at least 80 px', () => {
    expect(radius).toBeGreaterThanOrEqual(80);
    expect(PUSH_RADIUS).toBeGreaterThanOrEqual(0.56);
  });

  it('stays local to the finger', () => {
    expect(PUSH_RADIUS).toBeLessThanOrEqual(0.8);
  });

  it('pushes up to at least 40 px', () => {
    expect(strength).toBeGreaterThanOrEqual(40);
    expect(PUSH_STRENGTH).toBeGreaterThanOrEqual(0.28);
  });

  it('keeps the push at half the reach or less', () => {
    expect(PUSH_STRENGTH).toBeLessThanOrEqual(PUSH_RADIUS / 2);
  });

  it('moves a particle 20 px from the finger by at least 20 px', () => {
    expect(pushAt(20)).toBeGreaterThanOrEqual(20);
  });

  it('moves a particle 30 px from the finger by at least 15 px', () => {
    expect(pushAt(30)).toBeGreaterThanOrEqual(15);
  });

  it('still fades to nothing at the reach', () => {
    expect(pushAt(radius)).toBe(0);
  });
});

describe('fitWord', () => {
  /** 10 px per character. */
  const measure = (s: string) => Array.from(s).length * 10;

  it('keeps the whole word when it fits', () => {
    expect(fitWord('Erledigt ✓', measure, 100)).toBe('Erledigt ✓');
    expect(fitWord('Pull A', measure, 60)).toBe('Pull A');
  });

  it('drops the check mark when only the word fits', () => {
    expect(fitWord('Erledigt ✓', measure, 80)).toBe('Erledigt');
    expect(fitWord('Erledigt ✓', measure, 99)).toBe('Erledigt');
  });

  it('truncates without the check mark when the word does not fit either', () => {
    const cut = fitWord('Erledigt ✓', measure, 50);
    expect(cut).toBe('Erle…');
    expect(cut.endsWith('…')).toBe(true);
    expect(cut).not.toContain('✓');
    expect(measure(cut)).toBeLessThanOrEqual(50);
  });

  it('truncates a word without a check mark like truncateText', () => {
    expect(fitWord('Kalibrierung', measure, 70)).toBe(truncateText('Kalibrierung', measure, 70));
    expect(fitWord('Kalibrierung', measure, 70)).toBe('Kalibr…');
  });

  it('only strips a trailing check mark', () => {
    expect(fitWord('✓ Erledigt heute', measure, 60)).toBe(truncateText('✓ Erledigt heute', measure, 60));
  });
});
