import { describe, expect, it } from 'vitest';
import {
  EDGE_PAD, JITTER_ANGLE, JITTER_MAX, JITTER_MIN, PUSH_RADIUS, PUSH_STRENGTH, edgeFade, jitter, jitterAngle, jitterFactor, repel,
} from './orbTouch';
import { MAX_PARTICLES, fitWord, truncateText } from './particleOrb';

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

describe('jitterAngle and jitterFactor', () => {
  const ids = Array.from({ length: MAX_PARTICLES }, (_, i) => i);

  it('stay inside their bounds for every particle', () => {
    for (const i of ids) {
      expect(Math.abs(jitterAngle(i))).toBeLessThanOrEqual(JITTER_ANGLE);
      expect(jitterFactor(i)).toBeGreaterThanOrEqual(JITTER_MIN);
      expect(jitterFactor(i)).toBeLessThanOrEqual(JITTER_MAX);
    }
  });

  it('are the same on every call', () => {
    expect(jitterAngle(17)).toBe(jitterAngle(17));
    expect(jitterFactor(17)).toBe(jitterFactor(17));
  });

  it('differ from particle to particle and use most of their range', () => {
    const angles = ids.map(jitterAngle);
    const factors = ids.map(jitterFactor);
    expect(new Set(angles).size).toBeGreaterThan(MAX_PARTICLES * 0.9);
    expect(Math.min(...angles)).toBeLessThan(-0.8 * JITTER_ANGLE);
    expect(Math.max(...angles)).toBeGreaterThan(0.8 * JITTER_ANGLE);
    expect(Math.min(...factors)).toBeLessThan(JITTER_MIN + 0.1 * (JITTER_MAX - JITTER_MIN));
    expect(Math.max(...factors)).toBeGreaterThan(JITTER_MAX - 0.1 * (JITTER_MAX - JITTER_MIN));
  });

  it('turn both ways and keep the average push', () => {
    const angles = ids.map(jitterAngle);
    const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
    expect(Math.abs(mean(angles))).toBeLessThan(0.1 * JITTER_ANGLE);
    expect(mean(ids.map(jitterFactor))).toBeCloseTo((JITTER_MIN + JITTER_MAX) / 2, 1);
    expect((JITTER_MIN + JITTER_MAX) / 2).toBeCloseTo(1);
  });

  it('neighbours in one group do not move together', () => {
    // Text particles are numbered row by row: neighbours must not share one direction.
    let same = 0;
    for (let i = 380; i < 480; i++) if (Math.sign(jitterAngle(i)) === Math.sign(jitterAngle(i + 1))) same++;
    expect(same).toBeGreaterThan(25);
    expect(same).toBeLessThan(75);
  });
});

describe('jitter', () => {
  it('changes push in place and returns it', () => {
    const push = { x: 10, y: 0 };
    expect(jitter(push, 1, 0, 1)).toBe(push);
    expect(push).toEqual({ x: 10, y: 0 });
  });

  it('scales the push by the factor', () => {
    const push = jitter({ x: 3, y: -4 }, 1, 0, 1.4);
    expect(push.x).toBeCloseTo(4.2);
    expect(push.y).toBeCloseTo(-5.6);
  });

  it('turns the push by the angle and keeps its length', () => {
    const a = 0.6;
    const push = jitter({ x: 10, y: 0 }, Math.cos(a), Math.sin(a), 1);
    expect(Math.hypot(push.x, push.y)).toBeCloseTo(10);
    expect(Math.atan2(push.y, push.x)).toBeCloseTo(a);
    jitter(push, Math.cos(-a), Math.sin(-a), 1);
    expect(push.x).toBeCloseTo(10);
    expect(push.y).toBeCloseTo(0);
  });

  it('leaves no push as no push', () => {
    const push = jitter({ x: 0, y: 0 }, Math.cos(0.5), Math.sin(0.5), 1.4);
    expect(Math.hypot(push.x, push.y)).toBe(0);
  });

  it('still pushes away from the finger for every particle', () => {
    const push = { x: 0, y: 0 };
    for (let i = 0; i < MAX_PARTICLES; i++) {
      repel(120, 100, 100, 100, SIZE * PUSH_RADIUS, SIZE * PUSH_STRENGTH, push);
      const plain = push.x;
      jitter(push, Math.cos(jitterAngle(i)), Math.sin(jitterAngle(i)), jitterFactor(i));
      expect(push.x).toBeGreaterThan(0);
      expect(Math.hypot(push.x, push.y)).toBeGreaterThanOrEqual(plain * JITTER_MIN - 1e-9);
      expect(Math.hypot(push.x, push.y)).toBeLessThanOrEqual(plain * JITTER_MAX + 1e-9);
    }
  });

  it('spreads particles from one spot over a band instead of one rim', () => {
    const push = { x: 0, y: 0 };
    const landed: number[] = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      repel(110, 100, 100, 100, SIZE * PUSH_RADIUS, SIZE * PUSH_STRENGTH, push);
      jitter(push, Math.cos(jitterAngle(i)), Math.sin(jitterAngle(i)), jitterFactor(i));
      landed.push(Math.hypot(10 + push.x, push.y));
    }
    expect(Math.max(...landed) - Math.min(...landed)).toBeGreaterThanOrEqual(20);
  });
});

describe('edgeFade', () => {
  const pad = SIZE * EDGE_PAD;

  it('is 1 everywhere on the orb, also on its edge', () => {
    expect(edgeFade(SIZE / 2, SIZE / 2, SIZE, pad)).toBe(1);
    expect(edgeFade(0, 0, SIZE, pad)).toBe(1);
    expect(edgeFade(SIZE, SIZE, SIZE, pad)).toBe(1);
    expect(edgeFade(2, SIZE / 2, SIZE, pad)).toBe(1);
  });

  it('fades evenly outside the orb, on every side', () => {
    expect(edgeFade(-pad / 2, 50, SIZE, pad)).toBeCloseTo(0.5);
    expect(edgeFade(SIZE + pad / 2, 50, SIZE, pad)).toBeCloseTo(0.5);
    expect(edgeFade(50, -pad / 4, SIZE, pad)).toBeCloseTo(0.75);
    expect(edgeFade(50, SIZE + pad / 4, SIZE, pad)).toBeCloseTo(0.75);
  });

  it('takes the side that is further out in a corner', () => {
    expect(edgeFade(-pad / 4, -pad / 2, SIZE, pad)).toBeCloseTo(0.5);
  });

  it('is 0 at the canvas edge and beyond, so nothing is cut off', () => {
    expect(edgeFade(-pad, 50, SIZE, pad)).toBe(0);
    expect(edgeFade(SIZE + pad + 30, 50, SIZE, pad)).toBe(0);
    expect(edgeFade(50, -500, SIZE, pad)).toBe(0);
  });

  it('hides everything outside when there is no pad', () => {
    expect(edgeFade(-1, 50, SIZE, 0)).toBe(0);
    expect(edgeFade(50, 50, SIZE, 0)).toBe(1);
  });
});
