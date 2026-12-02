import { describe, expect, it } from 'vitest';
import type { DayValues } from './db';
import { macroSegments, stepsDays, stepsStats, stepsWeeks } from './steps';

const NOW = new Date(2026, 2, 11, 12).getTime(); // Mi 11.3.2026
const row = (date: string, v: Partial<DayValues> = {}): DayValues => ({ date, source: 'health', updatedAt: 1, ...v });

describe('stepsDays', () => {
  it('liefert 7 und 30 Tage, heute zuletzt, null ohne Wert', () => {
    const days = [row('2026-03-11', { steps: 6000 }), row('2026-03-09', { steps: 0 })];
    const w = stepsDays(days, 7, NOW);
    expect(w).toHaveLength(7);
    expect(w[6]).toEqual({ date: '2026-03-11', steps: 6000 });
    expect(w[5].steps).toBeNull();
    expect(w[4].steps).toBe(0);
    const m = stepsDays(days, 30, NOW);
    expect(m).toHaveLength(30);
    expect(m[29].date).toBe('2026-03-11');
    expect(m[0].steps).toBeNull();
  });
});

describe('stepsWeeks', () => {
  it('liefert 8 Wochen, laufende zuletzt, gerundeter Schnitt, null bei leeren Wochen', () => {
    const w = stepsWeeks([row('2026-03-09', { steps: 1000 }), row('2026-03-10', { steps: 2001 }), row('2026-03-11', { kcal: 5 })], NOW);
    expect(w).toHaveLength(8);
    expect(w[7].start).toBe('2026-03-09');
    expect(w[7].value).toBe(1501);
    expect(w[6].value).toBeNull();
    expect(w[0].start).toBe('2026-01-19');
  });
});

describe('stepsStats', () => {
  it('rechnet Schnitt, Tage über Ziel und gezählte Tage', () => {
    expect(stepsStats([0], 8000)).toEqual({ avg: 0, over: 0, counted: 1 });
    expect(stepsStats([45000, null], 8000)).toEqual({ avg: 45000, over: 1, counted: 1 });
    expect(stepsStats([null, null], 8000)).toEqual({ avg: null, over: 0, counted: 0 });
    expect(stepsStats([8000, 7999, null], 8000)).toEqual({ avg: 8000, over: 1, counted: 2 });
  });
});

describe('macroSegments', () => {
  it('ohne Makros ein kcal-Segment', () => {
    expect(macroSegments({ kcal: 1100 }, 2200)).toEqual([{ tone: 'kcal', start: 0, length: 0.5 }]);
  });
  it('nur Protein: ein Segment mit voller Füllung', () => {
    expect(macroSegments({ kcal: 1100, proteinG: 120 }, 2200)).toEqual([{ tone: 'protein', start: 0, length: 0.5 }]);
  });
  it('alle drei Makros anteilig, Summe = Füllung', () => {
    const s = macroSegments({ kcal: 1500, proteinG: 120, carbsG: 150, fatG: 50 }, 2200);
    expect(s.map((x) => x.tone)).toEqual(['protein', 'carbs', 'fat']);
    const sum = 480 + 600 + 450;
    const fill = 1500 / 2200;
    expect(s[0].length).toBeCloseTo(fill * 480 / sum);
    expect(s[1].length).toBeCloseTo(fill * 600 / sum);
    expect(s[2].length).toBeCloseTo(fill * 450 / sum);
    expect(s[1].start).toBeCloseTo(s[0].length);
    expect(s[2].start + s[2].length).toBeCloseTo(fill);
  });
  it('0 kcal: Füllung 0', () => {
    expect(macroSegments({ kcal: 0 }, 2200)).toEqual([{ tone: 'kcal', start: 0, length: 0 }]);
  });
  it('über dem Ziel ist der Ring voll', () => {
    const s = macroSegments({ kcal: 5000, proteinG: 100, carbsG: 100, fatG: 100 }, 2200);
    expect(s.reduce((a, x) => a + x.length, 0)).toBeCloseTo(1);
  });
});
