import { describe, expect, it } from 'vitest';
import { createNative, type Bridge } from './native';
import { parseWorkouts, prefillDistance, readTodayDistance, workoutDistanceKm, type NativeWorkout } from './workoutDistance';

const NOW = new Date(2026, 2, 3, 15, 0).getTime();
const w = (activity: NativeWorkout['activity'], meters?: number, own = false): NativeWorkout =>
  meters === undefined ? { activity, own } : { activity, meters, own };

describe('workoutDistanceKm', () => {
  it('sums running and cycling', () => {
    expect(workoutDistanceKm([w('running', 5200), w('cycling', 12345.6)])).toBe(17.55);
  });
  it('ignores own, other and workouts without meters', () => {
    expect(workoutDistanceKm([w('running', 5000, true), w('other', 9000), w('walking')])).toBeNull();
    expect(workoutDistanceKm([w('running', 5000, true), w('walking', 2000), w('other', 9000), w('cycling')])).toBe(2);
  });
  it('gives null outside 0,1 to 200 km or for nothing', () => {
    expect(workoutDistanceKm([w('running', 80)])).toBeNull();
    expect(workoutDistanceKm([w('cycling', 250000)])).toBeNull();
    expect(workoutDistanceKm([])).toBeNull();
  });
});

describe('parseWorkouts', () => {
  it('accepts a valid answer', () => {
    expect(parseWorkouts({ workouts: [{ activity: 'running', meters: 100, own: false }, { activity: 'other', own: true }] })).toEqual([
      { activity: 'running', meters: 100, own: false },
      { activity: 'other', own: true },
    ]);
    expect(parseWorkouts({ workouts: [] })).toEqual([]);
  });
  it('gives null for anything else', () => {
    const bad: unknown[] = [
      undefined, null, 'x', 5, [], {}, { workouts: {} }, { workouts: [null] }, { workouts: [[]] },
      { workouts: [], extra: 1 },
      { workouts: [{ activity: 'running', own: false, extra: 1 }] },
      { workouts: [{ activity: 'swimming', own: false }] },
      { workouts: [{ activity: 'running', meters: -1, own: false }] },
      { workouts: [{ activity: 'running', meters: NaN, own: false }] },
      { workouts: [{ activity: 'running', meters: '5', own: false }] },
      { workouts: [{ activity: 'running', meters: 5, own: 'no' }] },
      { workouts: [{ activity: 'running', meters: 5 }] },
    ];
    for (const b of bad) expect(parseWorkouts(b), JSON.stringify(b)).toBeNull();
  });
});

describe('readTodayDistance', () => {
  it('passes the local day key and sums', async () => {
    const asked: string[] = [];
    const km = await readTodayDistance(async (d) => { asked.push(d); return { workouts: [{ activity: 'running', meters: 5000, own: false }] }; }, NOW);
    expect(asked).toEqual(['2026-03-03']);
    expect(km).toBe(5);
  });
  it('gives null when read rejects or answers wrongly', async () => {
    expect(await readTodayDistance(() => Promise.reject(new Error('x')), NOW)).toBeNull();
    expect(await readTodayDistance(async () => ({ nope: 1 }), NOW)).toBeNull();
  });
});

describe('prefillDistance', () => {
  it('fills only an untouched empty field', () => {
    expect(prefillDistance(3, false, 5)).toBe(3);
    expect(prefillDistance(null, true, 5)).toBeNull();
    expect(prefillDistance(null, false, 5)).toBe(5);
    expect(prefillDistance(null, false, null)).toBeNull();
  });
});

describe('native.readWorkouts', () => {
  it('rejects without a bridge', async () => {
    await expect(createNative(null).readWorkouts('2026-03-03')).rejects.toThrow();
  });
  it('calls the plugin', async () => {
    const calls: unknown[][] = [];
    const answer = { workouts: [] };
    const bridge: Bridge = {
      nativePromise: (...args: unknown[]) => { calls.push(args); return Promise.resolve(answer); },
      isPluginAvailable: (n) => n === 'HealthDays',
    };
    await expect(createNative(bridge).readWorkouts('2026-03-03')).resolves.toBe(answer);
    expect(calls).toEqual([['HealthDays', 'readWorkouts', { date: '2026-03-03' }]]);
  });
});
