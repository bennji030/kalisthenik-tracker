import { describe, expect, it } from 'vitest';
import type { EntryLog, Exercise, Session, SetLog, Slot } from './db';
import { entrySucceeded, suggest } from './progression';
import { sessionStats } from './finishSummary';
import { cleanSlot, previewText, slotSummary } from './planEdit';

const slot = (patch: Partial<Slot> = {}): Slot => ({
  id: 's1', exerciseId: 'e1', sets: 3, repMin: 4, repMax: 8, increment: 2.5, startWeight: 0, restSec: 60, progression: true, ...patch,
});

const set = (patch: Partial<SetLog> = {}): SetLog => ({
  targetReps: null, targetWeight: null, targetSec: null, reps: null, weight: null, sec: null, done: false, ...patch,
});

const entry = (sets: SetLog[], kind: EntryLog['kind'] = 'target'): EntryLog => ({
  slotId: 's1', exerciseId: 'e1', restSec: 60, sets, kind, label: '', lastSummary: null,
});

const hold = (sec: number | null, done = true, targetSec: number | null = 30) => set({ targetSec, sec, done });
const holdEx: Exercise = { id: 'e1', name: 'Hollow Body', type: 'hold' };

describe('suggest for hold exercises', () => {
  const last = entry([set({ sec: 20, done: true }), set({ sec: 15, done: true })], 'free');

  it('uses the target time for every set, without history', () => {
    expect(suggest(slot({ targetSec: 30 }), 'hold', [])).toEqual({
      kind: 'target', weight: null, reps: [null, null, null], sec: [30, 30, 30], label: 'Zielzeit 30 s pro Satz',
    });
  });

  it('ignores history and the progression flag, and never increases', () => {
    const reached = entry([hold(40), hold(40), hold(40)]);
    for (const progression of [true, false]) {
      for (const history of [[last], [reached], [reached, reached, reached]]) {
        const s = suggest(slot({ targetSec: 30, sets: 2, progression }), 'hold', history);
        expect(s.kind).toBe('target');
        expect(s.sec).toEqual([30, 30]);
      }
    }
  });

  it('stays free without a target time', () => {
    const first = suggest(slot(), 'hold', []);
    expect(first.kind).toBe('free');
    expect(first.sec).toEqual([null, null, null]);
    expect(first.label).toBe('Frei – trag ein, was du machst');

    const again = suggest(slot(), 'hold', [last]);
    expect(again.kind).toBe('free');
    expect(again.sec).toEqual([20, 15, 15]);
    expect(again.label).toBe('Frei – Werte vom letzten Mal');
  });

  it('ignores a target below 1', () => {
    expect(suggest(slot({ targetSec: 0 }), 'hold', []).kind).toBe('free');
  });

  it('ignores the target time for other exercise types', () => {
    expect(suggest(slot({ targetSec: 30 }), 'reps', []).kind).toBe('first');
    expect(suggest(slot({ targetSec: 30, progression: false }), 'weighted', []).kind).toBe('free');
  });
});

describe('entrySucceeded with hold targets', () => {
  it('succeeds at and above the target', () => {
    expect(entrySucceeded(entry([hold(30), hold(30)]))).toBe(true);
    expect(entrySucceeded(entry([hold(30), hold(45)]))).toBe(true);
  });

  it('fails when one set is below the target or has no time', () => {
    expect(entrySucceeded(entry([hold(30), hold(29)]))).toBe(false);
    expect(entrySucceeded(entry([hold(30), hold(null)]))).toBe(false);
  });

  it('fails when a set with a target is not done', () => {
    expect(entrySucceeded(entry([hold(30), hold(30, false)]))).toBe(false);
  });

  it('does not judge sets without a target (added with "+ Satz")', () => {
    expect(entrySucceeded(entry([hold(30), hold(10, true, null)]))).toBe(true);
    expect(entrySucceeded(entry([hold(10, true, null)], 'free'))).toBe(false);
  });

  it('keeps judging reps entries as before', () => {
    const reps = (r: number, w: number, done = true) => set({ targetReps: 5, targetWeight: 10, reps: r, weight: w, done });
    expect(entrySucceeded(entry([reps(5, 10), reps(6, 10)], 'up-reps'))).toBe(true);
    expect(entrySucceeded(entry([reps(5, 10), reps(4, 10)], 'up-reps'))).toBe(false);
    expect(entrySucceeded(entry([reps(5, 7.5)], 'up-reps'))).toBe(false);
    expect(entrySucceeded(entry([reps(5, 10, false)], 'up-reps'))).toBe(false);
  });
});

describe('sessionStats with a target hold entry', () => {
  const session = (entries: EntryLog[]): Session => ({
    id: 'x', templateId: 't', templateName: 'Pull A', startedAt: 0, finishedAt: 60000, entries,
  });
  const reps = entry([set({ targetReps: 5, reps: 5, done: true })], 'up-reps');
  const free = entry([set({ sec: 20, done: true })], 'free');

  it('counts a reached hold target as a hit', () => {
    const s = sessionStats(session([reps, free, entry([hold(30), hold(31)])]));
    expect(s.judged).toBe(2);
    expect(s.hits).toBe(2);
  });

  it('counts a missed hold target in judged only', () => {
    const s = sessionStats(session([reps, free, entry([hold(30), hold(20)])]));
    expect(s.judged).toBe(2);
    expect(s.hits).toBe(1);
  });
});

describe('cleanSlot with targetSec', () => {
  it('removes an empty, NaN, zero or negative target', () => {
    for (const targetSec of [undefined, NaN, 0, 0.4, -5, Infinity]) {
      expect('targetSec' in cleanSlot(slot({ targetSec }))).toBe(false);
    }
    expect('targetSec' in cleanSlot(slot())).toBe(false);
  });

  it('rounds to whole seconds', () => {
    expect(cleanSlot(slot({ targetSec: 29.6 })).targetSec).toBe(30);
    expect(cleanSlot(slot({ targetSec: 45 })).targetSec).toBe(45);
    expect(cleanSlot(slot({ targetSec: 1 })).targetSec).toBe(1);
  });

  it('leaves the other fields as they are', () => {
    expect(cleanSlot(slot({ targetSec: 30 }))).toEqual(slot({ targetSec: 30 }));
    expect(cleanSlot(slot())).toEqual(slot());
  });
});

describe('plan texts for target holds', () => {
  it('shows sets × seconds in the plan row', () => {
    expect(slotSummary(slot({ targetSec: 30 }), holdEx)).toBe('3 × 30 s · 1 min');
    expect(slotSummary(slot({ targetSec: 30, restSec: 0, progression: false }), holdEx)).toBe('3 × 30 s');
  });

  it('keeps "frei" for a hold without a target', () => {
    expect(slotSummary(slot(), holdEx)).toBe('3 Sätze · frei · 1 min');
  });

  it('ignores a target time on other exercise types', () => {
    expect(slotSummary(slot({ targetSec: 30 }), { ...holdEx, type: 'reps' })).toBe('3 × 4–8 · 1 min');
    expect(slotSummary(slot({ targetSec: 30, progression: false }), { ...holdEx, type: 'reps' })).toBe('3 Sätze · frei · 1 min');
  });

  it('previews the target seconds', () => {
    const s = suggest(slot({ targetSec: 30 }), 'hold', []);
    expect(previewText(s, 'hold', false)).toBe('Nächstes Mal: 30, 30, 30 s');
    expect(previewText(s, 'hold')).toBe('Nächstes Mal: 30, 30, 30 s');
  });
});
