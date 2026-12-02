import { describe, expect, it } from 'vitest';
import type { DayValues } from './db';
import { burnedWeek, stepsWeekChange } from './statsCharts';

const NOW = new Date(2026, 2, 4, 12, 0).getTime(); // Mi 4. März 2026
const row = (date: string, v: Partial<DayValues> = {}): DayValues => ({ date, source: 'health', updatedAt: 1, ...v });

describe('burnedWeek', () => {
  it('is null without burned values', () => {
    expect(burnedWeek([], NOW)).toBeNull();
    expect(burnedWeek([row('2026-03-04', { steps: 9000, kcal: 2100 })], NOW)).toBeNull();
  });
  it('is null when the only burned value is older than 7 days', () => {
    expect(burnedWeek([row('2026-02-25', { burnedKcal: 2500 })], NOW)).toBeNull();
  });
  it('sums only the last 7 days, today included', () => {
    const days = [
      row('2026-02-25', { burnedKcal: 9999 }), // 8. Tag zurück
      row('2026-02-26', { burnedKcal: 2400 }),
      row('2026-03-01', { burnedKcal: 2300 }),
      row('2026-03-02', { steps: 5000 }),
      row('2026-03-04', { burnedKcal: 2500 }),
      row('2026-03-05', { burnedKcal: 7777 }), // morgen
    ];
    expect(burnedWeek(days, NOW)).toBe(7200);
  });
  it('keeps a real 0', () => {
    expect(burnedWeek([row('2026-03-04', { burnedKcal: 0 })], NOW)).toBe(0);
  });
});

describe('stepsWeekChange', () => {
  it('is null when the previous week has no steps', () => {
    expect(stepsWeekChange([], NOW)).toBeNull();
    expect(stepsWeekChange([row('2026-03-04', { steps: 8000 })], NOW)).toBeNull();
    expect(stepsWeekChange([row('2026-02-25', { steps: 0 }), row('2026-03-04', { steps: 8000 })], NOW)).toBeNull();
  });
  it('is 0 for equal sums', () => {
    const r = stepsWeekChange([row('2026-02-25', { steps: 6000 }), row('2026-03-04', { steps: 6000 })], NOW);
    expect(r).toEqual({ current: 6000, previous: 6000, pct: 0 });
  });
  it('is positive for more steps', () => {
    const r = stepsWeekChange([row('2026-02-20', { steps: 10000 }), row('2026-03-01', { steps: 5000 }), row('2026-03-04', { steps: 6200 })], NOW);
    expect(r).toEqual({ current: 11200, previous: 10000, pct: 12 });
  });
  it('is negative for fewer steps, e.g. 7000 vs 10000', () => {
    expect(stepsWeekChange([row('2026-02-25', { steps: 10000 }), row('2026-02-26', { steps: 7000 })], NOW)?.pct).toBe(-30);
  });
  it('splits the windows at 7 and 14 days and ignores older days', () => {
    const days = [
      row('2026-02-18', { steps: 50000 }), // 15. Tag zurück
      row('2026-02-19', { steps: 4000 }), // ältester Tag der Vorwoche
      row('2026-02-25', { steps: 4000 }), // jüngster Tag der Vorwoche
      row('2026-02-26', { steps: 3000 }), // ältester Tag der letzten 7
      row('2026-03-04', { steps: 3000 }),
    ];
    expect(stepsWeekChange(days, NOW)).toEqual({ current: 6000, previous: 8000, pct: -25 });
  });
  it('is -100 when the last 7 days have no steps', () => {
    expect(stepsWeekChange([row('2026-02-25', { steps: 8000 })], NOW)?.pct).toBe(-100);
  });
});
