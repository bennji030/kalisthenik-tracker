import { cleanDistance } from './cardio';
import { dayKey } from './weight';

export type WorkoutActivity = 'running' | 'walking' | 'cycling' | 'other';
export type NativeWorkout = { activity: WorkoutActivity; meters?: number; own: boolean };

const ACTIVITIES: string[] = ['running', 'walking', 'cycling', 'other'];
const COUNTED: string[] = ['running', 'walking', 'cycling'];

/** Antwort des Plugins HealthDays.readWorkouts prüfen; jede Abweichung = null. */
export function parseWorkouts(value: unknown): NativeWorkout[] | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== 'workouts') return null;
  const list = (value as { workouts: unknown }).workouts;
  if (!Array.isArray(list)) return null;
  const out: NativeWorkout[] = [];
  for (const item of list) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return null;
    if (Object.keys(item).some((k) => k !== 'activity' && k !== 'meters' && k !== 'own')) return null;
    const { activity, meters, own } = item as Record<string, unknown>;
    if (typeof activity !== 'string' || !ACTIVITIES.includes(activity)) return null;
    if (typeof own !== 'boolean') return null;
    if (meters !== undefined && !(typeof meters === 'number' && Number.isFinite(meters) && meters >= 0)) return null;
    out.push(meters === undefined ? { activity: activity as WorkoutActivity, own } : { activity: activity as WorkoutActivity, meters, own });
  }
  return out;
}

/** Summe der Laufen/Gehen/Radfahren-Strecken fremder Workouts in km; null, wenn nichts zählt oder außerhalb 0,1–200 km. */
export function workoutDistanceKm(workouts: NativeWorkout[]): number | null {
  let meters = 0;
  let any = false;
  for (const w of workouts) {
    if (!COUNTED.includes(w.activity) || w.own || w.meters === undefined) continue;
    meters += w.meters;
    any = true;
  }
  if (!any) return null;
  return cleanDistance(meters / 1000) ?? null;
}

/** Strecke von heute aus Apple Fitness; wirft nie. */
export async function readTodayDistance(read: (date: string) => Promise<unknown>, now: number): Promise<number | null> {
  try {
    const workouts = parseWorkouts(await read(dayKey(now)));
    return workouts ? workoutDistanceKm(workouts) : null;
  } catch {
    return null;
  }
}

/** Ergebnis nur eintragen, wenn das Feld leer und unberührt ist. */
export function prefillDistance(current: number | null, touched: boolean, km: number | null): number | null {
  return current === null && !touched && km !== null ? km : current;
}
