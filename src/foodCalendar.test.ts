import { describe, expect, it } from 'vitest';
import type { DayValues } from './db';
import { foodDayKeys } from './nutrition';

const row = (date: string, v: Partial<DayValues>): DayValues => ({ date, source: 'health', updatedAt: 0, ...v });

describe('foodDayKeys', () => {
  it('includes a day with only kcal', () => {
    expect(foodDayKeys([row('2026-12-01', { kcal: 1800 })])).toEqual(new Set(['2026-12-01']));
  });
  it('includes a day with only protein', () => {
    expect(foodDayKeys([row('2026-12-01', { proteinG: 120 })])).toEqual(new Set(['2026-12-01']));
  });
  it('includes a day with only carbs', () => {
    expect(foodDayKeys([row('2026-12-01', { carbsG: 200 })])).toEqual(new Set(['2026-12-01']));
  });
  it('includes a day with only fat', () => {
    expect(foodDayKeys([row('2026-12-01', { fatG: 50 })])).toEqual(new Set(['2026-12-01']));
  });
  it('leaves out a day with only steps', () => {
    expect(foodDayKeys([row('2026-12-01', { steps: 9000 })]).size).toBe(0);
  });
  it('leaves out a day with only burnedKcal', () => {
    expect(foodDayKeys([row('2026-12-01', { burnedKcal: 2500 })]).size).toBe(0);
  });
  it('counts a value of 0 as data', () => {
    expect(foodDayKeys([row('2026-12-01', { kcal: 0 })]).has('2026-12-01')).toBe(true);
    expect(foodDayKeys([row('2026-12-02', { fatG: 0 })]).has('2026-12-02')).toBe(true);
  });
  it('returns an empty set for an empty list', () => {
    expect(foodDayKeys([])).toEqual(new Set());
  });
  it('returns exactly the dates of the rows with nutrition data', () => {
    const days = [
      row('2026-12-01', { kcal: 1800, proteinG: 120 }),
      row('2026-12-02', { steps: 9000 }),
      row('2026-10-24', { carbsG: 10 }),
      row('2026-12-03', { burnedKcal: 2400, steps: 100 }),
      row('2026-12-04', { fatG: 50, steps: 4000 }),
    ];
    expect(foodDayKeys(days)).toEqual(new Set(['2026-12-01', '2026-10-24', '2026-12-04']));
  });
});
