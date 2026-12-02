import { describe, expect, it } from 'vitest';
import { MAX_DT_MS, PUSH_RADIUS, PUSH_STRENGTH, TAP_SLOP, isDrag, repel, springStep } from './orbTouch';

describe('isDrag', () => {
  it('is a tap without movement and up to exactly TAP_SLOP', () => {
    expect(isDrag(0, 0)).toBe(false);
    expect(isDrag(TAP_SLOP, 0)).toBe(false);
    expect(isDrag(0, -TAP_SLOP)).toBe(false);
    expect(isDrag(6, 8)).toBe(false);
  });

  it('is a drag just above TAP_SLOP, in any direction', () => {
    expect(isDrag(TAP_SLOP + 0.1, 0)).toBe(true);
    expect(isDrag(0, -(TAP_SLOP + 0.1))).toBe(true);
    expect(isDrag(-7.2, 7.2)).toBe(true);
    expect(isDrag(7, 7)).toBe(false);
  });
});

describe('repel', () => {
  const out = { x: 9, y: 9 };

  it('does not push at and beyond the radius', () => {
    expect(repel(150, 100, 100, 100, 50, 30, out)).toEqual({ x: 0, y: 0 });
    expect(repel(100, 300, 100, 100, 50, 30, out)).toEqual({ x: 0, y: 0 });
  });

  it('writes into out and returns it', () => {
    expect(repel(110, 100, 100, 100, 50, 30, out)).toBe(out);
  });

  it('points away from the finger', () => {
    repel(120, 100, 100, 100, 50, 30, out);
    expect(out.x).toBeGreaterThan(0);
    expect(out.y).toBeCloseTo(0);
    repel(100, 80, 100, 100, 50, 30, out);
    expect(out.x).toBeCloseTo(0);
    expect(out.y).toBeLessThan(0);
    repel(90, 110, 100, 100, 50, 30, out);
    expect(out.x).toBeLessThan(0);
    expect(out.y).toBeGreaterThan(0);
    expect(out.x).toBeCloseTo(-out.y);
  });

  it('has the magnitude strength * (1 - d / radius) ** 2', () => {
    repel(125, 100, 100, 100, 50, 30, out);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(7.5);
    repel(103, 104, 100, 100, 50, 30, out);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(30 * 0.9 ** 2);
  });

  it('pushes harder closer to the finger', () => {
    const near = Math.hypot(repel(105, 100, 100, 100, 50, 30, out).x, out.y);
    const mid = Math.hypot(repel(125, 100, 100, 100, 50, 30, out).x, out.y);
    const far = Math.hypot(repel(145, 100, 100, 100, 50, 30, out).x, out.y);
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
  });

  it('is finite with magnitude strength right under the finger', () => {
    repel(100, 100, 100, 100, 50, 30, out);
    expect(Number.isFinite(out.x)).toBe(true);
    expect(Number.isFinite(out.y)).toBe(true);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(30);
    repel(100.2, 99.9, 100, 100, 50, 30, out);
    expect(Math.hypot(out.x, out.y)).toBeCloseTo(30);
  });

  it('keeps the order of particles along a ray, so they do not pile up in a rim', () => {
    expect(PUSH_STRENGTH).toBeGreaterThan(0);
    expect(PUSH_STRENGTH).toBeLessThanOrEqual(PUSH_RADIUS / 2);
    const radius = 200 * PUSH_RADIUS;
    const strength = 200 * PUSH_STRENGTH;
    let last = -1;
    for (let d = 1; d <= radius + 5; d++) {
      const pushed = d + repel(100 + d, 100, 100, 100, radius, strength, out).x;
      expect(pushed).toBeGreaterThan(last);
      last = pushed;
    }
  });
});

describe('springStep', () => {
  /** Läuft ms lang in 16-ms-Schritten und merkt sich den tiefsten Stand. */
  const run = (pos: number, target: number, ms: number) => {
    const s = { pos, vel: 0 };
    let min = pos;
    for (let t = 0; t < ms; t += 16) {
      springStep(s.pos, s.vel, target, 16, s);
      min = Math.min(min, s.pos);
    }
    return { ...s, min };
  };

  it('writes into out and returns it', () => {
    const out = { pos: 0, vel: 0 };
    expect(springStep(30, 0, 0, 16, out)).toBe(out);
    expect(out.pos).toBeLessThan(30);
  });

  it('settles from 30 to 0 within one second', () => {
    const s = run(30, 0, 1000);
    expect(Math.abs(s.pos)).toBeLessThan(0.5);
    expect(Math.abs(s.vel)).toBeLessThan(0.01);
  });

  it('overshoots by at most 15 % of the start', () => {
    expect(run(30, 0, 1000).min).toBeGreaterThanOrEqual(-4.5);
  });

  it('follows a held target', () => {
    expect(Math.abs(run(0, 10, 1000).pos - 10)).toBeLessThan(0.5);
  });

  it('stays finite and no farther away after a long pause', () => {
    const out = { pos: 0, vel: 0 };
    springStep(30, 0, 0, 1000, out);
    expect(Number.isFinite(out.pos)).toBe(true);
    expect(Number.isFinite(out.vel)).toBe(true);
    expect(Math.abs(out.pos)).toBeLessThanOrEqual(30);
    const clamped = { pos: 0, vel: 0 };
    springStep(30, 0, 0, MAX_DT_MS, clamped);
    expect(out).toEqual(clamped);
  });

  it('does not move with a zero or negative time step', () => {
    const out = { pos: 0, vel: 0 };
    expect(springStep(30, 0.2, 0, 0, out)).toEqual({ pos: 30, vel: 0.2 });
    expect(springStep(30, 0.2, 0, -50, out)).toEqual({ pos: 30, vel: 0.2 });
  });

  it('stays stable at the longest step', () => {
    const s = { pos: 30, vel: 0 };
    for (let i = 0; i < 40; i++) springStep(s.pos, s.vel, 0, MAX_DT_MS, s);
    expect(Math.abs(s.pos)).toBeLessThan(0.5);
  });
});
