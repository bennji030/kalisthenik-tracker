import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => [] as { activity: string; start: number; end: number; kcal: number }[]);

vi.mock('./db', () => ({
  db: {
    transaction: (_mode: string, _table: unknown, fn: () => Promise<void>) => fn(),
    meta: {},
    weights: { toArray: async () => [{ date: '2026-12-01', kg: 80 }] },
  },
  getMeta: async () => ({ url: '', token: '', shortcut: 'Health', healthKit: true }),
  setMeta: async () => undefined,
}));

vi.mock('./native', () => ({
  native: {
    fitnessAvailable: () => true,
    finishWorkout: async (w: { activity: string; start: number; end: number; kcal: number }) => {
      calls.push(w);
    },
  },
}));

import { MAX_CARDIO_MIN, cardioWorkoutMinutes } from './fitness';
import { cardioFitness } from './fitnessWorkout';

const NOW = Date.UTC(2026, 11, 3, 18, 0);
const MIN = 60_000;

describe('cardioWorkoutMinutes', () => {
  it('keeps normal durations as whole minutes', () => {
    expect(cardioWorkoutMinutes(20)).toBe(20);
    expect(cardioWorkoutMinutes(29.6)).toBe(30);
    expect(cardioWorkoutMinutes(300)).toBe(300);
  });
  it('caps at 300 minutes', () => {
    expect(MAX_CARDIO_MIN).toBe(300);
    expect(cardioWorkoutMinutes(301)).toBe(300);
    expect(cardioWorkoutMinutes(6000)).toBe(300);
    expect(cardioWorkoutMinutes(300.4)).toBe(300);
  });
  it('gives 0 for nothing, negative or invalid input', () => {
    expect(cardioWorkoutMinutes(0)).toBe(0);
    expect(cardioWorkoutMinutes(0.4)).toBe(0);
    expect(cardioWorkoutMinutes(-20)).toBe(0);
    expect(cardioWorkoutMinutes(NaN)).toBe(0);
    expect(cardioWorkoutMinutes(Infinity)).toBe(0);
  });
});

describe('cardioFitness', () => {
  beforeEach(() => {
    calls.length = 0;
  });
  it('writes the entered minutes when they are within the cap', async () => {
    await cardioFitness(20, NOW);
    expect(calls).toEqual([
      { activity: 'highIntensityIntervalTraining', start: NOW - 20 * MIN, end: NOW, kcal: 187 }, // 7 × 80 × 1/3
    ]);
  });
  it('clamps a typo like 6000 minutes to 300 before writing', async () => {
    await cardioFitness(6000, NOW);
    expect(calls).toEqual([
      { activity: 'highIntensityIntervalTraining', start: NOW - 300 * MIN, end: NOW, kcal: 2800 }, // 7 × 80 × 5
    ]);
  });
  it('writes nothing without a duration', async () => {
    await cardioFitness(0, NOW);
    await cardioFitness(NaN, NOW);
    expect(calls).toEqual([]);
  });
});
