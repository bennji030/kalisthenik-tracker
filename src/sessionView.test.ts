import { describe, expect, it } from 'vitest';
import type { EntryLog, SetLog } from './db';
import { entryStatus, setLine, setText } from './sessionView';

const set = (p: Partial<SetLog> = {}): SetLog => ({
  targetReps: null, targetWeight: null, targetSec: null, reps: null, weight: null, sec: null, done: true, ...p,
});
const entry = (sets: SetLog[], kind: EntryLog['kind'] = 'target'): EntryLog => ({ slotId: 's', exerciseId: 'e', restSec: 90, sets, kind, label: '', lastSummary: null });

describe('setLine', () => {
  it('reps', () => expect(setLine([set({ reps: 8 }), set({ reps: 8 }), set({ reps: 7 })], 'reps')).toBe('8 · 8 · 7'));
  it('weighted same weight', () => {
    expect(setLine([set({ reps: 8, weight: 10 }), set({ reps: 8, weight: 10 }), set({ reps: 7, weight: 10 })], 'weighted')).toBe('8 · 8 · 7 × 10 kg');
    expect(setLine([set({ reps: 8, weight: 1.25 })], 'weighted')).toBe('8 × 1,25 kg');
    expect(setLine([set({ reps: 8, weight: -5 })], 'weighted')).toContain('× ');
  });
  it('weighted weight 0 or null', () => {
    expect(setLine([set({ reps: 8, weight: 0 }), set({ reps: 6, weight: null })], 'weighted')).toBe('8 · 6');
  });
  it('weighted mixed', () => {
    expect(setLine([set({ reps: 8, weight: 10 }), set({ reps: 8, weight: 12.5 }), set({ reps: 6, weight: 0 })], 'weighted'))
      .toBe('8 × 10 kg · 8 × 12,5 kg · 6');
  });
  it('hold', () => expect(setLine([set({ sec: 30 }), set({ sec: 30 }), set({ sec: 25 })], 'hold')).toBe('30 · 30 · 25 s'));
  it('empty and missing values', () => {
    expect(setLine([], 'reps')).toBe('–');
    expect(setLine([set()], 'reps')).toBe('0');
  });
});

describe('setText', () => {
  it('reps', () => expect(setText(set({ reps: 8 }), 'reps')).toBe('8 Wdh.'));
  it('weighted', () => {
    expect(setText(set({ reps: 8, weight: 10 }), 'weighted')).toBe('8 Wdh. · 10 kg');
    expect(setText(set({ reps: 8, weight: 0 }), 'weighted')).toBe('8 Wdh.');
  });
  it('hold', () => {
    expect(setText(set({ sec: 30 }), 'hold')).toBe('30 s');
    expect(setText(set({ sec: 30, reps: 5 }), 'hold')).toBe('30 s · 5 Wdh.');
  });
  it('done flag does not matter', () => expect(setText(set({ reps: 8, done: false }), 'reps')).toBe('8 Wdh.'));
});

describe('entryStatus', () => {
  it('ok', () => expect(entryStatus(entry([set({ reps: 8, targetReps: 8 })]))).toBe('ok'));
  it('missed', () => expect(entryStatus(entry([set({ reps: 6, targetReps: 8 })]))).toBe('missed'));
  it('free', () => expect(entryStatus(entry([set({ reps: 6 })], 'free'))).toBe('free'));
});
