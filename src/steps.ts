import type { DayValues } from './db';
import { goalProgress } from './dayValues';
import { weekKeys } from './calendar';
import { lastDayKeys } from './habits';
import { NUTRITION_WEEKS } from './nutrition';
import { weekStart } from './streak';
import { dayKey } from './weight';

const avgOf = (values: number[]): number | null =>
  values.length === 0 ? null : Math.round(values.reduce((a, b) => a + b, 0) / values.length);

/** Die letzten n (7 oder 30) lokalen Tage, ältester zuerst, heute zuletzt; null ohne Schritte. */
export function stepsDays(days: DayValues[], n: number, now: number): { date: string; steps: number | null }[] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  return lastDayKeys(now).slice(-n).map((date) => ({ date, steps: byDate.get(date)?.steps ?? null }));
}

/** Genau 8 Wochen (Mo–So, laufende zuletzt): gerundeter Mittelwert der Tage mit Schritten, sonst null. */
export function stepsWeeks(days: DayValues[], now: number): { start: string; value: number | null }[] {
  const first = weekStart(now);
  return Array.from({ length: NUTRITION_WEEKS }, (_, i) => {
    const start = dayKey(new Date(first.getFullYear(), first.getMonth(), first.getDate() - 7 * (NUTRITION_WEEKS - 1 - i)).getTime());
    const keys = new Set(weekKeys(start));
    const vals = days.filter((d) => keys.has(d.date) && d.steps != null).map((d) => d.steps!);
    return { start, value: avgOf(vals) };
  });
}

/** Schnitt, Tage mit Schritten ≥ Ziel und Anzahl der Tage mit Wert. */
export function stepsStats(values: (number | null)[], goal: number): { avg: number | null; over: number; counted: number } {
  const vals = values.filter((v): v is number => v != null);
  return { avg: avgOf(vals), over: vals.filter((v) => v >= goal).length, counted: vals.length };
}

export type MacroTone = 'protein' | 'carbs' | 'fat';
export interface RingSegment { tone: MacroTone | 'kcal'; start: number; length: number }

/** Segmente des Kalorienrings (Anteile von 0…1 des Kreises): Gesamtfüllung eaten/Ziel, aufgeteilt nach Makro-kcal. */
export function macroSegments(day: Pick<DayValues, 'kcal' | 'proteinG' | 'carbsG' | 'fatG'> | undefined, goalKcal: number): RingSegment[] {
  const fill = goalProgress(day?.kcal, goalKcal);
  const macros: { tone: MacroTone; kcal: number }[] = [
    { tone: 'protein', kcal: (day?.proteinG ?? 0) * 4 },
    { tone: 'carbs', kcal: (day?.carbsG ?? 0) * 4 },
    { tone: 'fat', kcal: (day?.fatG ?? 0) * 9 },
  ];
  const sum = macros.reduce((a, m) => a + m.kcal, 0);
  if (sum <= 0) return [{ tone: 'kcal', start: 0, length: fill }];
  let start = 0;
  return macros.filter((m) => m.kcal > 0).map((m) => {
    const length = fill * (m.kcal / sum);
    const seg = { tone: m.tone, start, length };
    start += length;
    return seg;
  });
}
