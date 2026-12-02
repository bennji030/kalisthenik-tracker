import { describe, expect, it } from 'vitest';
import type { DayValues } from './db';
import { parseGoals } from './dayValues';
import { hasNutritionData, macroGoals, remaining, weekAverage, weekAverages } from './nutrition';
import { dayKey } from './weight';

const row = (date: string, v: Partial<DayValues>): DayValues => ({ date, source: 'health', updatedAt: 0, ...v });
const NOW = new Date(2026, 4, 13, 12).getTime(); // Mittwoch 13.5.2026

describe('macroGoals', () => {
  it('computes defaults', () => {
    expect(macroGoals(parseGoals(undefined))).toEqual({ proteinG: 160, carbsG: 253, fatG: 61 });
  });
  it('uses stored overrides', () => {
    expect(macroGoals(parseGoals({ carbsG: 300, fatG: 70 }))).toEqual({ proteinG: 160, carbsG: 300, fatG: 70 });
  });
  it('derives carbs from a stored fat goal', () => {
    expect(macroGoals(parseGoals({ fatG: 80 })).carbsG).toBe(Math.round((2200 - 640 - 720) / 4));
  });
});

describe('parseGoals macros', () => {
  it('keeps valid carbs and fat', () => {
    expect(parseGoals({ carbsG: 300, fatG: 70 })).toEqual({ kcal: 2200, proteinG: 160, steps: 8000, carbsG: 300, fatG: 70 });
  });
  it('drops invalid values', () => {
    expect('carbsG' in parseGoals({ carbsG: 5 })).toBe(false);
    expect('fatG' in parseGoals({ fatG: 401 })).toBe(false);
  });
  it('keeps the old shape without them', () => {
    expect(parseGoals({ steps: 10000 })).toEqual({ kcal: 2200, proteinG: 160, steps: 10000 });
  });
});

describe('remaining', () => {
  it('under, exactly at and over the goal', () => {
    expect(remaining(1500, 2200)).toEqual({ value: 700, over: false });
    expect(remaining(2200, 2200)).toEqual({ value: 0, over: false });
    expect(remaining(2500, 2200)).toEqual({ value: 300, over: true });
  });
  it('counts missing as 0', () => {
    expect(remaining(null, 2200)).toEqual({ value: 2200, over: false });
    expect(remaining(undefined, 2200)).toEqual({ value: 2200, over: false });
  });
});

describe('weekAverages', () => {
  it('has 8 weeks, current last, empty weeks null', () => {
    const r = weekAverages([], 'kcal', NOW);
    expect(r).toHaveLength(8);
    expect(r[7].start).toBe('2026-05-11');
    expect(r[0].start).toBe('2026-03-23');
    expect(r.every((w) => w.value === null)).toBe(true);
  });
  it('averages only days with a value and ignores days outside', () => {
    const days = [
      row('2026-05-11', { kcal: 2000 }),
      row('2026-05-12', { kcal: 2101 }),
      row('2026-05-13', { proteinG: 100 }),
      row('2026-03-22', { kcal: 9999 }),
    ];
    const r = weekAverages(days, 'kcal', NOW);
    expect(r[7].value).toBe(2051);
    expect(r.slice(0, 7).every((w) => w.value === null)).toBe(true);
    expect(weekAverages(days, 'proteinG', NOW)[7].value).toBe(100);
  });
});

describe('weekAverage', () => {
  it('averages the Mo–So week of the day', () => {
    const days = [row('2026-05-11', { kcal: 1500, proteinG: 120, carbsG: 150, fatG: 50 }), row('2026-05-17', { kcal: 2500 }), row('2026-05-18', { kcal: 1 })];
    expect(weekAverage(days, dayKey(NOW))).toEqual({ kcal: 2000, proteinG: 120, carbsG: 150, fatG: 50 });
    expect(weekAverage(days, '2026-05-04')).toEqual({ kcal: null, proteinG: null, carbsG: null, fatG: null });
  });
});

describe('hasNutritionData', () => {
  it('is true with any nutrition field', () => {
    expect(hasNutritionData([])).toBe(false);
    expect(hasNutritionData([row('2026-05-11', { steps: 5000, burnedKcal: 2000 })])).toBe(false);
    expect(hasNutritionData([row('2026-05-11', { fatG: 0 })])).toBe(true);
  });
});
