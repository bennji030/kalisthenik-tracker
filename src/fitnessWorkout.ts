import { db, getMeta, setMeta } from './db';
import { cardioWorkoutMinutes, fitnessErrorText, fitnessOn, workoutKcal, workoutWeight } from './fitness';
import { parseHealthConfig } from './health';
import { native, type FitnessActivity } from './native';

// Trainings als Workout in Apple Fitness (nur native App). Nichts hier wirft: ein Fehler landet nur in
// meta `health.fitnessError` und steht unter Einstellungen → Apple Health, das Training läuft immer weiter.

/** Setzt (Text) oder löscht (null) den letzten Fitness-Fehler; liest `health` frisch wie HealthSection.save. */
export async function setFitnessError(error: string | null): Promise<void> {
  try {
    await db.transaction('rw', db.meta, async () => {
      const { fitnessError: old, ...config } = parseHealthConfig(await getMeta<unknown>('health', undefined));
      if ((old ?? null) === error) return;
      await setMeta('health', error ? { ...config, fitnessError: error } : config);
    });
  } catch {
    // Der Fehlertext ist nur ein Hinweis.
  }
}

async function isOn(): Promise<boolean> {
  try {
    return fitnessOn(parseHealthConfig(await getMeta<unknown>('health', undefined)), native.fitnessAvailable());
  } catch {
    return false;
  }
}

async function save(activity: FitnessActivity, start: number, end: number): Promise<void> {
  try {
    const kcal = workoutKcal(activity, end - start, workoutWeight(await db.weights.toArray()));
    await native.finishWorkout({ activity, start, end, kcal });
  } catch (e) {
    return setFitnessError(fitnessErrorText(e));
  }
  await setFitnessError(null);
}

export async function startFitness(startedAt: number): Promise<void> {
  if (!(await isOn())) return;
  try {
    await native.startWorkout('traditionalStrengthTraining', startedAt);
  } catch (e) {
    await setFitnessError(fitnessErrorText(e));
  }
}

export async function finishFitness(start: number, end: number): Promise<void> {
  if (await isOn()) await save('traditionalStrengthTraining', start, end);
}

export async function discardFitness(): Promise<void> {
  if (!(await isOn())) return;
  try {
    await native.discardWorkout();
  } catch (e) {
    await setFitnessError(fitnessErrorText(e));
  }
}

/** Cardio hat keine laufende Sitzung: das Workout wird im Nachhinein von now − minutes (höchstens MAX_CARDIO_MIN) bis now gespeichert. */
export async function cardioFitness(minutes: number, now: number): Promise<void> {
  const capped = cardioWorkoutMinutes(minutes);
  if (capped > 0 && (await isOn())) await save('highIntensityIntervalTraining', now - capped * 60000, now);
}
