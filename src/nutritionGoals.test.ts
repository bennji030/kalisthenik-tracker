import { describe, expect, it } from 'vitest';
import type { DayValues, WeightEntry } from './db';
import { parseGoals } from './dayValues';
import { ACTIVITY_FACTOR, bmr, burnedAverage, effectiveGoals, missingText, nutritionGoals } from './nutritionGoals';
import { parseProfile, type Profile } from './profile';
import { dayKey } from './weight';

const NOW = new Date(2026, 5, 15, 10, 0).getTime();
const BIRTH = '1996-01-01'; // 30 Jahre
const MALE: Profile = { gender: 'male', heightCm: 180, birthDate: BIRTH };

const ago = (n: number) => dayKey(new Date(2026, 5, 15 - n).getTime());
const weights = (...kgs: number[]): WeightEntry[] => kgs.map((kg, i) => ({ date: ago(kgs.length - i), kg }));
const burned = (n: number, kcal: number, first = 1): DayValues[] =>
  Array.from({ length: n }, (_, i) => ({ date: ago(first + i), burnedKcal: kcal, source: 'health' as const, updatedAt: 0 }));
const today = (kcal: number): DayValues => ({ date: ago(0), burnedKcal: kcal, source: 'health', updatedAt: 0 });

describe('bmr', () => {
  it('Mifflin-St Jeor je Geschlecht', () => {
    expect(bmr(MALE, 80, NOW)).toBe(1780);
    expect(bmr({ ...MALE, gender: 'female' }, 80, NOW)).toBe(1614);
    expect(bmr({ ...MALE, gender: 'diverse' }, 80, NOW)).toBe(1697);
  });

  it('Katch-McArdle mit Körperfett, ohne weitere Angaben', () => {
    expect(bmr({ bodyFat: 20 }, 80, NOW)).toBeCloseTo(1752.4, 5);
    expect(bmr({ ...MALE, bodyFat: 20 }, 80, NOW)).toBeCloseTo(1752.4, 5);
  });

  it('null, wenn Geschlecht, Größe oder Geburtsdatum fehlt', () => {
    expect(bmr({ heightCm: 180, birthDate: BIRTH }, 80, NOW)).toBeNull();
    expect(bmr({ gender: 'male', birthDate: BIRTH }, 80, NOW)).toBeNull();
    expect(bmr({ gender: 'male', heightCm: 180 }, 80, NOW)).toBeNull();
  });
});

describe('burnedAverage', () => {
  it('Schnitt der Tage mit Wert, heute zählt nicht', () => {
    expect(burnedAverage([...burned(10, 2500), today(900)], NOW)).toBe(2500);
    expect(burnedAverage([...burned(4, 2000), ...burned(4, 3000, 5)], NOW)).toBe(2500);
  });

  it('null bei weniger als 7 Tagen mit Wert', () => {
    expect(burnedAverage(burned(6, 2500), NOW)).toBeNull();
    expect(burnedAverage([...burned(6, 2500), today(900)], NOW)).toBeNull();
    expect(burnedAverage([], NOW)).toBeNull();
  });

  it('nur die 14 Tage vor heute', () => {
    expect(burnedAverage(burned(7, 2500, 14), NOW)).toBeNull(); // nur Tag 14 liegt im Fenster
    expect(burnedAverage(burned(14, 2500, 8), NOW)).toBe(2500); // Tage 8–14 zählen
    expect(burnedAverage([...burned(7, 2500), ...burned(5, 9000, 15)], NOW)).toBe(2500);
  });

  it('Tage ohne burnedKcal zählen nicht mit', () => {
    const plain: DayValues[] = Array.from({ length: 7 }, (_, i) => ({ date: ago(8 + i), kcal: 2000, source: 'health' as const, updatedAt: 0 }));
    expect(burnedAverage([...burned(7, 2400), ...plain], NOW)).toBe(2400);
  });
});

describe('nutritionGoals', () => {
  it('Abnehmen über den Grundumsatz', () => {
    expect(ACTIVITY_FACTOR).toBe(1.55);
    expect(nutritionGoals({ profile: { ...MALE, goal: 'lose' }, weights: weights(79, 81), days: [], now: NOW })).toEqual({
      goals: { kcal: 2210, proteinG: 175, fatG: 60, carbsG: 245 },
      missing: [],
      source: 'profile',
    });
  });

  it('mit Körperfett reichen Gewicht und Ziel', () => {
    const r = nutritionGoals({ profile: { bodyFat: 20, goal: 'lose' }, weights: weights(80), days: [], now: NOW });
    expect(r.goals?.kcal).toBe(2170);
    expect(r.missing).toEqual([]);
    expect(r.source).toBe('profile');
  });

  it('Verbrauch aus Apple Health geht vor, auch ohne Größe, Geschlecht und Geburtsdatum', () => {
    const days = [...burned(10, 2500), today(900)];
    for (const profile of [{ ...MALE, goal: 'gain' as const }, { goal: 'gain' as const }]) {
      const r = nutritionGoals({ profile, weights: weights(80), days, now: NOW });
      expect(r.goals?.kcal).toBe(2750);
      expect(r.goals?.proteinG).toBe(160);
      expect(r.source).toBe('burned');
      expect(r.missing).toEqual([]);
    }
  });

  it('nur 6 Tage Verbrauch: zurück zum Grundumsatz', () => {
    const r = nutritionGoals({ profile: { ...MALE, goal: 'lose' }, weights: weights(80), days: burned(6, 2500), now: NOW });
    expect(r.goals?.kcal).toBe(2210);
    expect(r.source).toBe('profile');
    expect(nutritionGoals({ profile: { goal: 'lose' }, weights: weights(80), days: burned(6, 2500), now: NOW }).missing)
      .toEqual(['gender', 'height', 'birthDate']);
  });

  it('Faktoren je Ziel', () => {
    const run = (goal: Profile['goal']) => nutritionGoals({ profile: { ...MALE, goal }, weights: weights(80), days: [], now: NOW }).goals;
    expect(run('recomp')).toEqual({ kcal: 2760, proteinG: 175, fatG: 75, carbsG: 345 }); // 1780 × 1,55 × 1,0; 2,2 g/kg
    expect(run('gain')).toMatchObject({ kcal: 3030, proteinG: 160 }); // × 1,1; 2,0 g/kg
    expect(run('lose')).toMatchObject({ kcal: 2210, proteinG: 175 }); // × 0,8; 2,2 g/kg
  });

  it('rundet kcal auf 10 und Gramm auf 5', () => {
    const g = nutritionGoals({ profile: { ...MALE, goal: 'recomp' }, weights: weights(83.3), days: [], now: NOW }).goals!;
    expect(g.kcal % 10).toBe(0);
    expect(g.proteinG).toBe(185); // 183,26
    expect(g.fatG % 5).toBe(0);
    expect(g.carbsG % 5).toBe(0);
  });

  it('Kohlenhydrate nie negativ', () => {
    const extreme = nutritionGoals({
      profile: { gender: 'female', heightCm: 150, birthDate: '1946-01-01', goal: 'lose' }, weights: weights(200), days: [], now: NOW,
    });
    expect(extreme.goals!.carbsG).toBeGreaterThanOrEqual(0);
    const low = nutritionGoals({ profile: { goal: 'lose' }, weights: weights(200), days: burned(14, 1000), now: NOW });
    expect(low.goals).toEqual({ kcal: 800, proteinG: 440, fatG: 20, carbsG: 0 });
  });

  it('fehlende Angaben', () => {
    const none = nutritionGoals({ profile: { ...MALE, goal: 'lose' }, weights: [], days: [], now: NOW });
    expect(none).toEqual({ goals: null, missing: ['weight'], source: null });
    const noGoal = nutritionGoals({ profile: MALE, weights: weights(80), days: [], now: NOW });
    expect(noGoal.goals).toBeNull();
    expect(noGoal.missing).toEqual(['goal']);
    const noHeight = nutritionGoals({ profile: { gender: 'male', birthDate: BIRTH, goal: 'lose' }, weights: weights(80), days: [], now: NOW });
    expect(noHeight.goals).toBeNull();
    expect(noHeight.missing).toEqual(['height']);
    expect(nutritionGoals({ profile: {}, weights: [], days: [], now: NOW }).missing)
      .toEqual(['weight', 'goal', 'gender', 'height', 'birthDate']);
    // Kein Gewicht, aber Verbrauch vorhanden: Profilangaben werden nicht verlangt.
    expect(nutritionGoals({ profile: {}, weights: [], days: burned(10, 2500), now: NOW }).missing).toEqual(['weight', 'goal']);
  });
});

describe('missingText', () => {
  it('deutsche Namen in fester Reihenfolge', () => {
    expect(missingText(['weight', 'height'])).toBe('Gewicht, Größe');
    expect(missingText(['birthDate', 'goal', 'gender', 'weight', 'height'])).toBe('Gewicht, Ziel, Geschlecht, Größe, Geburtsdatum');
    expect(missingText([])).toBe('');
  });
});

describe('effectiveGoals', () => {
  const stored = parseGoals({ kcal: 3000, proteinG: 50, carbsG: 400, fatG: 100, steps: 12000 });

  it('ohne berechnetes Ziel der Standard, gespeicherte Ernährungsziele zählen nicht', () => {
    expect(effectiveGoals(parseGoals({ kcal: 3000, proteinG: 50, steps: 12000 }), { goals: null, missing: ['weight'], source: null }))
      .toEqual({ kcal: 2200, proteinG: 160, carbsG: 253, fatG: 61, steps: 12000 });
    expect(effectiveGoals(stored, { goals: null, missing: ['goal'], source: null }))
      .toEqual({ kcal: 2200, proteinG: 160, carbsG: 253, fatG: 61, steps: 12000 });
  });

  it('berechnete Ziele gewinnen, Schritte bleiben', () => {
    const computed = { goals: { kcal: 2210, proteinG: 175, carbsG: 245, fatG: 60 }, missing: [], source: 'profile' as const };
    expect(effectiveGoals(stored, computed)).toEqual({ kcal: 2210, proteinG: 175, carbsG: 245, fatG: 60, steps: 12000 });
    expect(effectiveGoals(parseGoals(undefined), computed).steps).toBe(8000);
  });
});

describe('parseProfile goal', () => {
  it('behält nur die drei Ziele', () => {
    expect(parseProfile({ goal: 'lose' }, NOW).goal).toBe('lose');
    expect(parseProfile({ goal: 'gain' }, NOW).goal).toBe('gain');
    expect(parseProfile({ goal: 'recomp' }, NOW).goal).toBe('recomp');
    expect(parseProfile({ goal: 'bulk' }, NOW)).toEqual({});
    expect('goal' in parseProfile({ goal: 1 }, NOW)).toBe(false);
    expect(parseProfile({ name: 'A', gender: 'male', goal: 'lose' }, NOW)).toEqual({ name: 'A', gender: 'male', goal: 'lose' });
  });
});
