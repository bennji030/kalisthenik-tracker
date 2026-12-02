import { describe, expect, it } from 'vitest';
import type { DayValues } from './db';
import { isDayValuesList, isValidCarbs, isValidFat, manualFields, mergeDay, nextManual } from './dayValues';
import { mergeHealth, parseDaysResponse, type RemoteDay } from './health';
import { parseNativeDays, runNativeHealthSync } from './healthKit';

const NOW = new Date(2026, 2, 3, 15, 0).getTime(); // Di 3. März 2026
const T = 99;

const row = (date: string, v: Partial<DayValues> = {}): DayValues => ({ date, source: 'manual', updatedAt: 1, ...v });
const body = (days: unknown[]) => JSON.stringify({ days });

describe('isValidCarbs / isValidFat', () => {
  it('accept integers from 0 to 1000', () => {
    for (const ok of [isValidCarbs, isValidFat]) {
      expect(ok(0)).toBe(true);
      expect(ok(1000)).toBe(true);
    }
  });
  it('reject everything else', () => {
    for (const ok of [isValidCarbs, isValidFat]) {
      expect(ok(-1)).toBe(false);
      expect(ok(1001)).toBe(false);
      expect(ok(1.5)).toBe(false);
      expect(ok(NaN)).toBe(false);
      expect(ok('250')).toBe(false);
    }
  });
});

describe('isDayValuesList with carbs and fat', () => {
  it('accepts rows with and without the fields', () => {
    expect(isDayValuesList([row('2026-03-03', { kcal: 2000, carbsG: 250, fatG: 70 })])).toBe(true);
    expect(isDayValuesList([row('2026-03-03', { kcal: 2000 })])).toBe(true);
    expect(isDayValuesList([row('2026-03-03', { carbsG: 0, fatG: 0, source: 'health' })])).toBe(true);
  });
  it('rejects values that are not a finite number ≥ 0', () => {
    expect(isDayValuesList([row('2026-03-03', { carbsG: -1 })])).toBe(false);
    expect(isDayValuesList([{ ...row('2026-03-03'), fatG: 'x' }])).toBe(false);
    expect(isDayValuesList([row('2026-03-03', { fatG: Infinity })])).toBe(false);
    expect(isDayValuesList([{ ...row('2026-03-03'), carbsG: null }])).toBe(false);
  });
  it('accepts the fields in a manual list', () => {
    expect(isDayValuesList([row('2026-03-03', { carbsG: 250, manual: ['carbsG'] })])).toBe(true);
    expect(isDayValuesList([row('2026-03-03', { carbsG: 250, fatG: 70, manual: ['carbsG', 'fatG'] })])).toBe(true);
    expect(isDayValuesList([{ ...row('2026-03-03'), manual: ['sugarG'] }])).toBe(false);
  });
});

describe('parseDaysResponse with carbs and fat', () => {
  it('accepts and rounds them', () => {
    expect(parseDaysResponse(200, body([{ date: '2026-03-02', kcal: 2010.5, carbsG: 250.4, fatG: 70.6 }]), NOW))
      .toEqual([{ date: '2026-03-02', kcal: 2011, carbsG: 250, fatG: 71 }]);
  });
  it('leaves an answer without them as before', () => {
    const days = parseDaysResponse(200, body([{ date: '2026-03-02', steps: 8123, kcal: 2010.5, proteinG: 149.5 }]), NOW);
    expect(days).toEqual([{ date: '2026-03-02', steps: 8123, kcal: 2011, proteinG: 150 }]);
    expect(Object.keys(days![0])).toEqual(['date', 'steps', 'kcal', 'proteinG']);
  });
  it('rejects the whole answer on a value outside the server range', () => {
    expect(parseDaysResponse(200, body([{ date: '2026-03-02', steps: 100, carbsG: 5000 }]), NOW)).toBeNull();
    expect(parseDaysResponse(200, body([{ date: '2026-03-02', fatG: -1 }]), NOW)).toBeNull();
    expect(parseDaysResponse(200, body([{ date: '2026-03-02', fatG: '70' }]), NOW)).toBeNull();
  });
  it('keeps a day that only has fat or only carbs', () => {
    expect(parseDaysResponse(200, body([{ date: '2026-03-02', fatG: 70 }, { date: '2026-03-03', carbsG: 0 }]), NOW))
      .toEqual([{ date: '2026-03-02', fatG: 70 }, { date: '2026-03-03', carbsG: 0 }]);
  });
  it('still rejects unknown keys', () => {
    expect(parseDaysResponse(200, body([{ date: '2026-03-02', sugarG: 30 }]), NOW)).toBeNull();
  });
});

describe('parseNativeDays with carbs and fat', () => {
  it('accepts and rounds them', () => {
    const days = [{ date: '2026-03-02', steps: 8000, carbsG: 250.4, fatG: 70.6, activeKcal: 500, basalKcal: 1800 }];
    expect(parseNativeDays({ days }, NOW)).toEqual([{ date: '2026-03-02', steps: 8000, carbsG: 250, fatG: 71, burnedKcal: 2300 }]);
  });
  it('keeps a day that only has carbs', () => {
    expect(parseNativeDays({ days: [{ date: '2026-03-02', carbsG: 120 }] }, NOW)).toEqual([{ date: '2026-03-02', carbsG: 120 }]);
  });
  it('drops a value outside the app range', () => {
    expect(parseNativeDays({ days: [{ date: '2026-03-02', steps: 10, fatG: 1001 }] }, NOW)).toEqual([{ date: '2026-03-02', steps: 10 }]);
  });
  it('still rejects an unknown key', () => {
    expect(parseNativeDays({ days: [{ date: '2026-03-02', carbsG: 250, sugarG: 30 }] }, NOW)).toBeNull();
  });
});

describe('mergeHealth with carbs and fat', () => {
  it('writes them on a new health row', () => {
    expect(mergeHealth(undefined, { date: '2026-03-03', kcal: 2000, carbsG: 250, fatG: 70 }, T))
      .toEqual({ date: '2026-03-03', kcal: 2000, carbsG: 250, fatG: 70, source: 'health', updatedAt: T });
  });
  it('replaces them on a health row', () => {
    const old = row('2026-03-03', { carbsG: 100, fatG: 30, source: 'health' });
    expect(mergeHealth(old, { date: '2026-03-03', carbsG: 250, fatG: 70 }, T))
      .toEqual({ date: '2026-03-03', carbsG: 250, fatG: 70, source: 'health', updatedAt: T });
  });
  it('keeps a manual carbs value and its place in the list', () => {
    const old = row('2026-03-03', { carbsG: 180, fatG: 30, manual: ['carbsG'] });
    expect(mergeHealth(old, { date: '2026-03-03', carbsG: 250, fatG: 70 }, T))
      .toEqual({ date: '2026-03-03', carbsG: 180, fatG: 70, manual: ['carbsG'], source: 'manual', updatedAt: T });
  });
  it('leaves burnedKcal as it was: kept without, replaced with a new value', () => {
    const old = row('2026-03-03', { carbsG: 100, burnedKcal: 2300, source: 'health' });
    expect(mergeHealth(old, { date: '2026-03-03', carbsG: 250 }, T))
      .toEqual({ date: '2026-03-03', carbsG: 250, burnedKcal: 2300, source: 'health', updatedAt: T });
    expect(mergeHealth(old, { date: '2026-03-03', carbsG: 250, burnedKcal: 2500 }, T).burnedKcal).toBe(2500);
  });
});

describe('manual edit next to Health carbs and fat', () => {
  // wie saveDay(): mergeDay, dann nextManual auf die neue Zeile
  const save = (existing: DayValues, patch: Parameters<typeof mergeDay>[2]): DayValues => {
    const next = mergeDay(existing, existing.date, patch, T);
    return { ...next, manual: nextManual(existing, next) };
  };

  it('keeps them without marking them manual', () => {
    const old = row('2026-03-03', { kcal: 2000, carbsG: 250, fatG: 70, source: 'health' });
    const next = save(old, { kcal: 1800 });
    expect(next).toEqual({ date: '2026-03-03', kcal: 1800, carbsG: 250, fatG: 70, manual: ['kcal'], source: 'manual', updatedAt: T });
    expect(next.manual).not.toContain('carbsG');
  });
  it('lets Health update them afterwards', () => {
    const next = save(row('2026-03-03', { kcal: 2000, carbsG: 250, source: 'health' }), { kcal: 1800 });
    expect(mergeHealth(next, { date: '2026-03-03', kcal: 2100, carbsG: 300 }, T))
      .toEqual({ date: '2026-03-03', kcal: 1800, carbsG: 300, manual: ['kcal'], source: 'manual', updatedAt: T });
  });
  it('keeps carbs manual when they already were', () => {
    const old = row('2026-03-03', { kcal: 2000, carbsG: 180, manual: ['carbsG'] });
    expect(save(old, { kcal: 1800 }).manual).toEqual(['kcal', 'carbsG']);
  });
  it('counts them on a legacy manual row without a list', () => {
    expect(manualFields(row('2026-03-03', { kcal: 2000, carbsG: 250, fatG: 70 }))).toEqual(['kcal', 'carbsG', 'fatG']);
  });
});

describe('runNativeHealthSync with carbs and fat', () => {
  it('passes them to save', async () => {
    const saved: RemoteDay[][] = [];
    const result = await runNativeHealthSync(
      async () => ({ days: [{ date: '2026-03-03', kcal: 2000, proteinG: 150, carbsG: 250.2, fatG: 69.5 }] }),
      NOW,
      async (days) => { saved.push(days); },
    );
    expect(result).toEqual({ kind: 'synced', error: null });
    expect(saved).toEqual([[{ date: '2026-03-03', kcal: 2000, proteinG: 150, carbsG: 250, fatG: 70 }]]);
  });
});
