import type { WeightEntry } from './db';
import type { HealthConfig } from './health';
import type { FitnessActivity } from './native';

/** Trainings als Workout in Apple Fitness (nur native App), reine Logik. */
export const DEFAULT_WORKOUT_KG = 75;

/** MET-Werte aus dem Compendium of Physical Activities. */
const MET: Record<FitnessActivity, number> = {
  traditionalStrengthTraining: 3.5,
  highIntensityIntervalTraining: 8,
};

export const FITNESS_ERRORS = {
  save: 'Training konnte nicht in Apple Fitness gespeichert werden',
  permission: 'Kein Zugriff zum Speichern in Apple Fitness',
  request: 'Zugriff auf Apple Fitness nicht möglich',
};

/** Geschätzte Aktivenergie in kcal: (MET − 1) × kg × Stunden, weil Apples Aktivenergie den Grundumsatz nicht enthält. */
export function workoutKcal(activity: FitnessActivity, durationMs: number, weightKg: number): number {
  const met = MET[activity];
  if (!met || !Number.isFinite(durationMs) || !Number.isFinite(weightKg) || durationMs <= 0 || weightKg <= 0) return 0;
  return Math.round((met - 1) * weightKg * (durationMs / 3600000));
}

/** Gewicht des neuesten Eintrags, ohne Eintrag DEFAULT_WORKOUT_KG. */
export function workoutWeight(weights: WeightEntry[]): number {
  let last: WeightEntry | null = null;
  for (const w of weights) if (!last || w.date > last.date) last = w;
  return last ? last.kg : DEFAULT_WORKOUT_KG;
}

/** An, sobald der Health-Zugriff erlaubt und das Plugin eingebaut ist; aus nur über den Schalter. */
export function fitnessOn(config: HealthConfig, available: boolean): boolean {
  return available && config.healthKit === true && config.fitness !== false;
}

/** Das Plugin lehnt bei fehlender Freigabe mit genau dem Text FITNESS_ERRORS.permission ab; alles andere ist ein Speicherfehler. */
export function fitnessErrorText(e: unknown): string {
  const message = e && typeof e === 'object' ? (e as { message?: unknown }).message : e;
  return typeof message === 'string' && message.includes(FITNESS_ERRORS.permission) ? FITNESS_ERRORS.permission : FITNESS_ERRORS.save;
}
