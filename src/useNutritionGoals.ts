import { useLiveQuery } from 'dexie-react-hooks';
import { db, getMeta } from './db';
import { parseGoals, type Goals } from './dayValues';
import { effectiveGoals, nutritionGoals, type NutritionGoals } from './nutritionGoals';
import { parseProfile } from './profile';

/** Geltende Ziele (Schritte gespeichert, Ernährung berechnet) plus das Rechenergebnis für die Einstellungen. */
export function useNutritionGoals(): { goals: Goals; computed: NutritionGoals } | undefined {
  return useLiveQuery(async () => {
    const now = Date.now();
    const computed = nutritionGoals({
      profile: parseProfile(await getMeta<unknown>('profile', undefined), now),
      weights: await db.weights.toArray(),
      days: await db.days.toArray(),
      now,
    });
    return { goals: effectiveGoals(parseGoals(await getMeta<unknown>('goals', undefined)), computed), computed };
  }, []);
}
