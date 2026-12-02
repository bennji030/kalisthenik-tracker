import type { DayValues } from './db';
import type { Goals } from './dayValues';
import { weekKeys } from './calendar';
import { weekStart } from './streak';
import { dayKey } from './weight';

export const NUTRITION_WEEKS = 8;

/** Makroziele in g: gespeichertes Ziel, sonst Fett = 25 % der kcal, Kohlenhydrate = Rest. */
export function macroGoals(goals: Goals): { proteinG: number; carbsG: number; fatG: number } {
  const fatG = goals.fatG ?? Math.round((goals.kcal * 0.25) / 9);
  const carbsG = goals.carbsG ?? Math.max(0, Math.round((goals.kcal - 4 * goals.proteinG - 9 * fatG) / 4));
  return { proteinG: goals.proteinG, carbsG, fatG };
}

/** Rest bis zum Ziel; `over` wenn mehr gegessen als das Ziel. */
export function remaining(eaten: number | null | undefined, goal: number): { value: number; over: boolean } {
  const e = eaten ?? 0;
  return { value: Math.abs(goal - e), over: e > goal };
}

type Field = 'kcal' | 'proteinG' | 'carbsG' | 'fatG';

function mean(rows: DayValues[], field: Field): number | null {
  const vals = rows.map((d) => d[field]).filter((v): v is number => v != null);
  return vals.length === 0 ? null : Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

/** Genau 8 Wochen (Mo–So, laufende zuletzt): gerundeter Mittelwert der Tage mit Wert, sonst null. */
export function weekAverages(days: DayValues[], field: 'kcal' | 'proteinG', now: number): { start: string; value: number | null }[] {
  const first = weekStart(now);
  const starts = Array.from({ length: NUTRITION_WEEKS }, (_, i) =>
    dayKey(new Date(first.getFullYear(), first.getMonth(), first.getDate() - 7 * (NUTRITION_WEEKS - 1 - i)).getTime()));
  return starts.map((start) => {
    const keys = new Set(weekKeys(start));
    return { start, value: mean(days.filter((d) => keys.has(d.date)), field) };
  });
}

/** Durchschnitt der Mo–So-Woche, die den Tag enthält. */
export function weekAverage(days: DayValues[], anyDayKey: string): Record<Field, number | null> {
  const keys = new Set(weekKeys(anyDayKey));
  const rows = days.filter((d) => keys.has(d.date));
  return { kcal: mean(rows, 'kcal'), proteinG: mean(rows, 'proteinG'), carbsG: mean(rows, 'carbsG'), fatG: mean(rows, 'fatG') };
}

export const hasNutritionData = (days: DayValues[]): boolean =>
  days.some((d) => d.kcal != null || d.proteinG != null || d.carbsG != null || d.fatG != null);

/** Tage mit Essen: kcal, Protein, Kohlenhydrate oder Fett eingetragen (0 zählt). */
export function foodDayKeys(days: DayValues[]): Set<string> {
  return new Set(days.filter((d) => d.kcal != null || d.proteinG != null || d.carbsG != null || d.fatG != null).map((d) => d.date));
}
