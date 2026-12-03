import type { DayValues, WeightEntry } from './db';
import { DEFAULT_GOALS, type Goals } from './dayValues';
import { macroGoals } from './nutrition';
import { ageOn, type BodyGoal, type Profile } from './profile';
import { dayKey, weightSummary } from './weight';

/** Fester Aktivitätsfaktor ("moderat aktiv"). */
export const ACTIVITY_FACTOR = 1.55;

export const BURNED_DAYS = 14;
export const BURNED_MIN_DAYS = 7;

export type MissingField = 'weight' | 'goal' | 'gender' | 'height' | 'birthDate';
export type NutritionTargets = { kcal: number; proteinG: number; carbsG: number; fatG: number };
export type NutritionGoals = {
  goals: NutritionTargets | null;
  missing: MissingField[];
  source: 'burned' | 'profile' | null;
};

const MIFFLIN: Record<NonNullable<Profile['gender']>, number> = { male: 5, female: -161, diverse: -78 };
const KCAL_FACTOR: Record<BodyGoal, number> = { lose: 0.8, gain: 1.1, recomp: 1 };
const PROTEIN_PER_KG: Record<BodyGoal, number> = { lose: 2.2, gain: 2, recomp: 2.2 };
const MISSING_LABELS: [MissingField, string][] = [
  ['weight', 'Gewicht'], ['goal', 'Ziel'], ['gender', 'Geschlecht'], ['height', 'Größe'], ['birthDate', 'Geburtsdatum'],
];

const roundTo = (x: number, n: number) => Math.round(x / n) * n;

/** Grundumsatz: mit Körperfett Katch-McArdle, sonst Mifflin-St Jeor; null, wenn dafür Angaben fehlen. */
export function bmr(profile: Profile, kg: number, now: number): number | null {
  if (profile.bodyFat != null) return 370 + 21.6 * kg * (1 - profile.bodyFat / 100);
  if (!profile.gender || profile.heightCm == null || !profile.birthDate) return null;
  return 10 * kg + 6.25 * profile.heightCm - 5 * ageOn(profile.birthDate, now) + MIFFLIN[profile.gender];
}

/** Schnitt der verbrauchten kcal der 14 Tage vor heute (heute ist noch unvollständig); null bei weniger als 7 Tagen mit Wert. */
export function burnedAverage(days: DayValues[], now: number): number | null {
  const t = new Date(now);
  const keys = new Set(Array.from({ length: BURNED_DAYS }, (_, i) =>
    dayKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1 - i).getTime())));
  const vals = days.filter((d) => keys.has(d.date)).map((d) => d.burnedKcal).filter((v): v is number => v != null);
  return vals.length < BURNED_MIN_DAYS ? null : vals.reduce((a, b) => a + b, 0) / vals.length;
}

/** Ernährungsziele aus Profil, Gewicht (Ø 7 Einträge) und Ziel; ohne vollständige Angaben `goals: null` und die fehlenden Felder. */
export function nutritionGoals({ profile, weights, days, now }: {
  profile: Profile;
  weights: WeightEntry[];
  days: DayValues[];
  now: number;
}): NutritionGoals {
  const kg = weightSummary(weights)?.avg;
  const burned = burnedAverage(days, now);
  const missing: MissingField[] = [];
  if (kg == null) missing.push('weight');
  if (!profile.goal) missing.push('goal');
  if (burned == null && profile.bodyFat == null) {
    if (!profile.gender) missing.push('gender');
    if (profile.heightCm == null) missing.push('height');
    if (!profile.birthDate) missing.push('birthDate');
  }
  if (kg == null || !profile.goal || missing.length > 0) return { goals: null, missing, source: null };
  const tdee = burned ?? (bmr(profile, kg, now) as number) * ACTIVITY_FACTOR;
  const kcal = roundTo(tdee * KCAL_FACTOR[profile.goal], 10);
  const proteinG = roundTo(kg * PROTEIN_PER_KG[profile.goal], 5);
  const fatG = roundTo((kcal * 0.25) / 9, 5);
  const carbsG = roundTo(Math.max(0, (kcal - 4 * proteinG - 9 * fatG) / 4), 5);
  return { goals: { kcal, proteinG, carbsG, fatG }, missing, source: burned != null ? 'burned' : 'profile' };
}

/** z. B. "Gewicht, Größe", immer in derselben Reihenfolge. */
export function missingText(missing: MissingField[]): string {
  return MISSING_LABELS.filter(([k]) => missing.includes(k)).map(([, label]) => label).join(', ');
}

/** Geltende Ziele: Schritte aus meta `goals`, Ernährung berechnet, sonst der Standard. Gespeicherte Ernährungsziele zählen nicht. */
export function effectiveGoals(stored: Goals, computed: NutritionGoals): Goals {
  if (computed.goals) return { ...computed.goals, steps: stored.steps };
  const base: Goals = { kcal: DEFAULT_GOALS.kcal, proteinG: DEFAULT_GOALS.proteinG, steps: stored.steps };
  return { ...base, ...macroGoals(base) };
}
