import { describe, expect, it } from 'vitest';
import { DEFAULT_WORKOUT_KG, FITNESS_ERRORS, fitnessErrorText, fitnessOn, workoutKcal, workoutWeight } from './fitness';
import { DEFAULT_SHORTCUT, parseHealthConfig, type HealthConfig } from './health';
import { createNative, type Bridge } from './native';

const HOUR = 3_600_000;

describe('workoutKcal', () => {
  it('estimates active energy with net METs', () => {
    expect(workoutKcal('traditionalStrengthTraining', 3_600_000, 80)).toBe(200);
    expect(workoutKcal('highIntensityIntervalTraining', 1_800_000, 80)).toBe(280);
  });
  it('rounds to whole kcal', () => {
    expect(workoutKcal('traditionalStrengthTraining', 47 * 60000, 82.4)).toBe(161); // 2,5 × 82,4 × 0,7833 = 161,4
    expect(workoutKcal('traditionalStrengthTraining', 45 * 60000, 75)).toBe(141); // 140,625
    expect(workoutKcal('highIntensityIntervalTraining', 60000, 75)).toBe(9); // 8,75
  });
  it('gives 0 for no or negative duration', () => {
    expect(workoutKcal('traditionalStrengthTraining', 0, 80)).toBe(0);
    expect(workoutKcal('highIntensityIntervalTraining', -HOUR, 80)).toBe(0);
  });
  it('gives 0 for invalid input', () => {
    expect(workoutKcal('traditionalStrengthTraining', NaN, 80)).toBe(0);
    expect(workoutKcal('traditionalStrengthTraining', Infinity, 80)).toBe(0);
    expect(workoutKcal('traditionalStrengthTraining', HOUR, NaN)).toBe(0);
    expect(workoutKcal('traditionalStrengthTraining', HOUR, 0)).toBe(0);
    expect(workoutKcal('traditionalStrengthTraining', HOUR, -80)).toBe(0);
    expect(workoutKcal('running' as never, HOUR, 80)).toBe(0);
  });
});

describe('workoutWeight', () => {
  it('takes the entry with the latest date, whatever the order', () => {
    const weights = [
      { date: '2026-11-30', kg: 81.2 },
      { date: '2026-12-02', kg: 80.4 },
      { date: '2026-12-01', kg: 80.9 },
    ];
    expect(workoutWeight(weights)).toBe(80.4);
    expect(workoutWeight([...weights].reverse())).toBe(80.4);
  });
  it('falls back to 75 kg without an entry', () => {
    expect(DEFAULT_WORKOUT_KG).toBe(75);
    expect(workoutWeight([])).toBe(75);
  });
});

describe('fitnessOn', () => {
  const base: HealthConfig = { url: '', token: '', shortcut: DEFAULT_SHORTCUT };
  it('is on once access is allowed and the plugin is there', () => {
    expect(fitnessOn({ ...base, healthKit: true }, true)).toBe(true);
  });
  it('is off without the plugin', () => {
    expect(fitnessOn({ ...base, healthKit: true }, false)).toBe(false);
  });
  it('is off before access is allowed', () => {
    expect(fitnessOn(base, true)).toBe(false);
  });
  it('is off when switched off', () => {
    expect(fitnessOn({ ...base, healthKit: true, fitness: false }, true)).toBe(false);
  });
});

describe('fitnessErrorText', () => {
  it('recognises the permission rejection of the plugin', () => {
    expect(fitnessErrorText(new Error(FITNESS_ERRORS.permission))).toBe(FITNESS_ERRORS.permission);
    expect(fitnessErrorText({ message: FITNESS_ERRORS.permission })).toBe(FITNESS_ERRORS.permission);
    expect(fitnessErrorText(FITNESS_ERRORS.permission)).toBe(FITNESS_ERRORS.permission);
  });
  it('never passes a native message on', () => {
    for (const e of [new Error('HKErrorDomain 5 <script>'), { message: 7 }, 'x', null, undefined, 3]) {
      expect(fitnessErrorText(e)).toBe(FITNESS_ERRORS.save);
    }
  });
  it('has the German texts', () => {
    expect(FITNESS_ERRORS.save).toBe('Training konnte nicht in Apple Fitness gespeichert werden');
    expect(FITNESS_ERRORS.permission).toBe('Kein Zugriff zum Speichern in Apple Fitness');
  });
});

describe('parseHealthConfig with fitness fields', () => {
  const stored = { url: 'https://x.example', token: 'abc', shortcut: 'Sync', healthKit: true };
  it('leaves both out when they are missing', () => {
    const c = parseHealthConfig(stored);
    expect(c).toEqual(stored);
    expect('fitness' in c).toBe(false);
    expect('fitnessError' in c).toBe(false);
    expect(parseHealthConfig(undefined)).toEqual({ url: '', token: '', shortcut: DEFAULT_SHORTCUT });
  });
  it('keeps fitness: false and a non-empty error', () => {
    expect(parseHealthConfig({ ...stored, fitness: false, fitnessError: FITNESS_ERRORS.save })).toEqual({
      ...stored, fitness: false, fitnessError: FITNESS_ERRORS.save,
    });
  });
  it('drops every other fitness value', () => {
    for (const fitness of [true, 0, 'false', null, 'off', {}]) {
      expect('fitness' in parseHealthConfig({ ...stored, fitness }), String(fitness)).toBe(false);
    }
  });
  it('drops an empty or non-string error', () => {
    for (const fitnessError of ['', 5, null, true, {}, ['x']]) {
      expect('fitnessError' in parseHealthConfig({ ...stored, fitnessError }), String(fitnessError)).toBe(false);
    }
  });
});

describe('native fitness calls', () => {
  type Call = { plugin: string; method: string; options: unknown };
  const fake = (plugins: string[], fail = false) => {
    const calls: Call[] = [];
    const bridge: Bridge = {
      nativePromise(plugin, method, options) {
        calls.push({ plugin, method, options });
        return fail ? Promise.reject(new Error(FITNESS_ERRORS.permission)) : Promise.resolve({ ignored: 1 });
      },
      isPluginAvailable: (name) => plugins.includes(name),
    };
    return { calls, native: createNative(bridge) };
  };

  it('reports the plugin only when it is built in', () => {
    expect(fake(['FitnessWorkout']).native.fitnessAvailable()).toBe(true);
    expect(fake(['HealthDays']).native.fitnessAvailable()).toBe(false);
    expect(createNative(null).fitnessAvailable()).toBe(false);
    const noCheck: Bridge = { nativePromise: () => Promise.resolve() };
    expect(createNative(noCheck).fitnessAvailable()).toBe(false);
  });

  it('passes plugin, method and options through', async () => {
    const { calls, native } = fake(['FitnessWorkout']);
    await expect(native.requestFitness()).resolves.toBeUndefined();
    await expect(native.startWorkout('traditionalStrengthTraining', 1000)).resolves.toBeUndefined();
    await expect(native.finishWorkout({ activity: 'highIntensityIntervalTraining', start: 1000, end: 5000, kcal: 280 })).resolves.toBeUndefined();
    await expect(native.discardWorkout()).resolves.toBeUndefined();
    expect(calls).toEqual([
      { plugin: 'FitnessWorkout', method: 'requestAuthorization', options: undefined },
      { plugin: 'FitnessWorkout', method: 'start', options: { activity: 'traditionalStrengthTraining', start: 1000 } },
      { plugin: 'FitnessWorkout', method: 'finish', options: { activity: 'highIntensityIntervalTraining', start: 1000, end: 5000, kcal: 280 } },
      { plugin: 'FitnessWorkout', method: 'discard', options: undefined },
    ]);
  });

  it('passes a rejection of the plugin on to the caller', async () => {
    const { native } = fake(['FitnessWorkout'], true);
    await expect(native.startWorkout('traditionalStrengthTraining', 1)).rejects.toThrow(FITNESS_ERRORS.permission);
    await expect(native.finishWorkout({ activity: 'traditionalStrengthTraining', start: 1, end: 2, kcal: 0 })).rejects.toThrow();
    await expect(native.requestFitness()).rejects.toThrow();
  });

  it('rejects without calling when the plugin is missing', async () => {
    const { calls, native } = fake(['HealthDays']);
    await expect(native.requestFitness()).rejects.toThrow();
    await expect(native.startWorkout('traditionalStrengthTraining', 1)).rejects.toThrow();
    await expect(native.finishWorkout({ activity: 'traditionalStrengthTraining', start: 1, end: 2, kcal: 3 })).rejects.toThrow();
    await expect(native.discardWorkout()).rejects.toThrow();
    expect(calls).toEqual([]);
  });

  it('rejects in the browser (no bridge)', async () => {
    const native = createNative(null);
    await expect(native.requestFitness()).rejects.toThrow();
    await expect(native.startWorkout('traditionalStrengthTraining', 1)).rejects.toThrow();
    await expect(native.finishWorkout({ activity: 'traditionalStrengthTraining', start: 1, end: 2, kcal: 3 })).rejects.toThrow();
    await expect(native.discardWorkout()).rejects.toThrow();
  });
});
