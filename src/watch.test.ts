import { describe, expect, it } from 'vitest';
import type { ExType, SetLog } from './db';
import { createNative, native, nextSet, type Bridge } from './native';
import { watchState, type WatchEntry, type WatchState } from './watch';

const set = (p: Partial<SetLog> = {}): SetLog => ({
  targetReps: null, targetWeight: null, targetSec: null, reps: null, weight: null, sec: null, done: false, ...p,
});
const entry = (name: string | undefined, type: ExType | undefined, sets: SetLog[], groupId?: string): WatchEntry => ({
  name, type, sets, ...(groupId ? { groupId } : {}),
});
const state = (entries: WatchEntry[], focus = 0, restEndAt: number | null = null, now = 1000) =>
  watchState({ templateName: 'Pull A', startedAt: 500, entries, focus, restEndAt, now });

describe('watchState target', () => {
  it('shows reps and added weight for weighted sets', () => {
    expect(state([entry('Klimmzüge', 'weighted', [set({ reps: 6, weight: 10 })])]).target).toBe('6 × +10 kg');
    expect(state([entry('Klimmzüge', 'weighted', [set({ reps: 5, weight: 1.25 })])]).target).toBe('5 × +1,25 kg');
    expect(state([entry('Klimmzüge', 'weighted', [set({ reps: 8, weight: -5 })])]).target).toBe('8 × -5 kg');
  });

  it('shows only reps for weighted sets without weight and for bodyweight sets', () => {
    expect(state([entry('Dips', 'weighted', [set({ reps: 8, weight: 0 })])]).target).toBe('8 Wdh.');
    expect(state([entry('Dips', 'weighted', [set({ reps: 8 })])]).target).toBe('8 Wdh.');
    expect(state([entry('Liegestütze', 'reps', [set({ reps: 12, weight: 10 })])]).target).toBe('12 Wdh.');
  });

  it('shows seconds for holds', () => {
    expect(state([entry('L-Sit', 'hold', [set({ sec: 30, reps: 5 })])]).target).toBe('30 s');
  });

  it('is empty when the needed value or the type is missing', () => {
    expect(state([entry('Klimmzüge', 'weighted', [set({ weight: 10 })])]).target).toBe('');
    expect(state([entry('Liegestütze', 'reps', [set()])]).target).toBe('');
    expect(state([entry('L-Sit', 'hold', [set({ reps: 5 })])]).target).toBe('');
    expect(state([entry('Rätsel', undefined, [set({ reps: 5, sec: 5 })])]).target).toBe('');
  });

  it('uses the values of the current set, not of the first', () => {
    const e = entry('Klimmzüge', 'weighted', [set({ reps: 6, weight: 10, done: true }), set({ reps: 5, weight: 12.5 })]);
    expect(state([e])).toMatchObject({ exercise: 'Klimmzüge', set: 'Satz 2/2', target: '5 × +12,5 kg' });
  });
});

describe('watchState current set', () => {
  const a = entry('Klimmzüge', 'weighted', [set({ reps: 6, weight: 10, done: true }), set({ reps: 6, weight: 10 })]);
  const b = entry('Dips', 'reps', [set({ reps: 8, done: true }), set({ reps: 8, done: true }), set({ reps: 7 })]);
  const full = entry('Rudern', 'reps', [set({ reps: 10, done: true })]);

  it('stays on the focused entry while it has an open set', () => {
    expect(state([a, b], 1)).toMatchObject({ exercise: 'Dips', set: 'Satz 3/3', target: '7 Wdh.' });
    expect(state([a, b], 0)).toMatchObject({ exercise: 'Klimmzüge', set: 'Satz 2/2' });
  });

  it('falls back to the first entry with an open set', () => {
    expect(state([a, full, b], 1)).toMatchObject({ exercise: 'Klimmzüge', set: 'Satz 2/2' });
    expect(state([full, b], 5)).toMatchObject({ exercise: 'Dips', set: 'Satz 3/3' });
  });

  it('skips entries without a name', () => {
    const ghost = entry(undefined, undefined, [set({ reps: 5 })]);
    expect(state([ghost, b], 0)).toMatchObject({ exercise: 'Dips', set: 'Satz 3/3' });
    expect(state([ghost], 0)).toMatchObject({ exercise: null, set: '', target: '' });
  });

  it('reports no exercise when every set is done', () => {
    expect(state([full, full], 0)).toEqual({
      templateName: 'Pull A', exercise: null, set: '', target: '', startedAt: 500, restEndsAt: null,
    });
    expect(state([], 0).exercise).toBeNull();
  });

  it('follows the round order inside a group', () => {
    const g1 = entry('Klimmzüge', 'reps', [set({ reps: 6, done: true }), set({ reps: 6 })], 'g');
    const g2 = entry('Dips', 'reps', [set({ reps: 8 }), set({ reps: 8 })], 'g');
    expect(state([g1, g2], 0)).toMatchObject({ exercise: 'Dips', set: 'Satz 1/2', target: '8 Wdh.' });
  });

  it('agrees with nextSet() for the same entries and index', () => {
    const ghost = entry(undefined, 'reps', [set({ reps: 5 })]);
    const g1 = entry('Muscle-up', 'reps', [set({ reps: 3, done: true }), set({ reps: 3 })], 'g');
    const g2 = entry('Handstand', 'hold', [set({ sec: 20 }), set({ sec: 20 })], 'g');
    const lists = [[a, b], [a, full, b], [full, b], [ghost, b], [full, full], [g1, g2, a], [a, g1, g2], []];
    for (const entries of lists) {
      for (let focus = 0; focus <= entries.length; focus++) {
        const s = state(entries, focus);
        const n = nextSet(entries, focus);
        expect({ exercise: s.exercise, set: s.set }).toEqual(n ?? { exercise: null, set: '' });
      }
    }
  });
});

describe('watchState rest', () => {
  const e = [entry('Dips', 'reps', [set({ reps: 8 })])];

  it('passes a rest that ends in the future', () => {
    expect(state(e, 0, 90_000, 1000).restEndsAt).toBe(90_000);
  });

  it('drops a rest that is over or missing', () => {
    expect(state(e, 0, 1000, 1000).restEndsAt).toBeNull();
    expect(state(e, 0, 900, 1000).restEndsAt).toBeNull();
    expect(state(e, 0, null, 1000).restEndsAt).toBeNull();
  });

  it('passes template name and start through', () => {
    expect(state(e)).toMatchObject({ templateName: 'Pull A', startedAt: 500 });
  });
});

type Call = [string, string, unknown];

function fakeBridge(available?: (name: string) => boolean, fail = false): Bridge & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    nativePromise(plugin, method, options) {
      calls.push([plugin, method, options]);
      return fail ? Promise.reject(new Error('nope')) : Promise.resolve({});
    },
    ...(available ? { isPluginAvailable: available } : {}),
  };
}

const sample: WatchState = {
  templateName: 'Pull A', exercise: 'Dips', set: 'Satz 2/4', target: '8 Wdh.', startedAt: 500, restEndsAt: 90_000,
};

describe('sendWatch', () => {
  it('is a no-op without a bridge', async () => {
    await expect(createNative(null).sendWatch(sample)).resolves.toBeUndefined();
    await expect(createNative(null).sendWatch(null)).resolves.toBeUndefined();
    await expect(native.sendWatch(sample)).resolves.toBeUndefined();
  });

  it('is a no-op when the bridge has no isPluginAvailable', async () => {
    const b = fakeBridge();
    await expect(createNative(b).sendWatch(sample)).resolves.toBeUndefined();
    expect(b.calls).toEqual([]);
  });

  it('is a no-op when the plugin is not available', async () => {
    const asked: string[] = [];
    const b = fakeBridge((name) => { asked.push(name); return false; });
    const n = createNative(b);
    await expect(n.sendWatch(sample)).resolves.toBeUndefined();
    await expect(n.sendWatch(null)).resolves.toBeUndefined();
    expect(asked).toEqual(['Watch', 'Watch']);
    expect(b.calls).toEqual([]);
  });

  it('sends the state and the inactive marker to the Watch plugin', async () => {
    const b = fakeBridge((name) => name === 'Watch');
    const n = createNative(b);
    await n.sendWatch(sample);
    await n.sendWatch({ ...sample, exercise: null, set: '', target: '', restEndsAt: null });
    await n.sendWatch(null);
    expect(b.calls).toEqual([
      ['Watch', 'sendState', { active: true, templateName: 'Pull A', exercise: 'Dips', set: 'Satz 2/4', target: '8 Wdh.', startedAt: 500, restEndsAt: 90_000 }],
      ['Watch', 'sendState', { active: true, templateName: 'Pull A', exercise: null, set: '', target: '', startedAt: 500, restEndsAt: null }],
      ['Watch', 'sendState', { active: false }],
    ]);
  });

  it('keeps the order of the calls', async () => {
    const b = fakeBridge((name) => name === 'Watch');
    const n = createNative(b);
    void n.sendWatch(sample);
    await n.sendWatch(null);
    expect(b.calls.map((c) => (c[2] as { active: boolean }).active)).toEqual([true, false]);
  });

  it('does not reject when the plugin fails', async () => {
    const b = fakeBridge((name) => name === 'Watch', true);
    const n = createNative(b);
    await expect(n.sendWatch(sample)).resolves.toBeUndefined();
    await expect(n.sendWatch(null)).resolves.toBeUndefined();
    expect(b.calls).toHaveLength(2);
  });
});
