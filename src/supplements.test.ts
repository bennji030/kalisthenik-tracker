import { describe, expect, it } from 'vitest';
import type { Supplement, SupplementLog } from './db';
import { lastDayKeys } from './habits';
import {
  byOrder, cleanDraft, cleanName, dayStatus, fmtAmount, fmtSupplement, isSupplementList, isSupplementLogList, isValidAmount,
  nextOrder, supplementDots, takenLabel, wheelValue,
} from './supplements';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const supp = (id: string, patch: Partial<Supplement> = {}): Supplement => ({ id, name: id, unit: 'g', amount: 5, active: true, order: 0, ...patch });
const log = (supplementId: string, date: string, takenAt = 1): SupplementLog => ({ supplementId, date, takenAt });

describe('isValidAmount', () => {
  it('accepts whole numbers from 1 to 100', () => {
    expect(isValidAmount(1)).toBe(true);
    expect(isValidAmount(100)).toBe(true);
  });
  it('rejects 0, 101, fractions and non-numbers', () => {
    for (const n of [0, 101, 2.5, -1, NaN, Infinity, '5', null, undefined]) expect(isValidAmount(n)).toBe(false);
  });
});

describe('cleanName', () => {
  it('trims', () => expect(cleanName('  Kreatin ')).toBe('Kreatin'));
  it('is null for an empty or blank name', () => {
    expect(cleanName('')).toBeNull();
    expect(cleanName('   ')).toBeNull();
  });
});

describe('cleanDraft', () => {
  it('returns the trimmed draft', () => {
    expect(cleanDraft({ name: ' Omega 3 ', unit: 'Kapseln', amount: 3 })).toEqual({ name: 'Omega 3', unit: 'Kapseln', amount: 3 });
  });
  it('is null without a name, with a bad amount or a bad unit', () => {
    expect(cleanDraft({ name: ' ', unit: 'g', amount: 5 })).toBeNull();
    expect(cleanDraft({ name: 'Kreatin', unit: 'g', amount: 0 })).toBeNull();
    expect(cleanDraft({ name: 'Kreatin', unit: 'g', amount: 101 })).toBeNull();
    expect(cleanDraft({ name: 'Kreatin', unit: 'ml' as 'g', amount: 5 })).toBeNull();
  });
});

describe('isSupplementList', () => {
  it('accepts an empty list (old backups) and valid rows', () => {
    expect(isSupplementList([])).toBe(true);
    expect(isSupplementList([supp('a'), supp('b', { unit: 'Kapseln', amount: 100, active: false, order: 1 })])).toBe(true);
  });
  it('rejects non-lists and non-objects', () => {
    expect(isSupplementList(undefined)).toBe(false);
    expect(isSupplementList({})).toBe(false);
    expect(isSupplementList([null])).toBe(false);
    expect(isSupplementList(['a'])).toBe(false);
  });
  it('rejects invalid units', () => {
    expect(isSupplementList([{ ...supp('a'), unit: 'ml' }])).toBe(false);
    expect(isSupplementList([{ ...supp('a'), unit: undefined }])).toBe(false);
  });
  it('rejects the amounts 0, 101 and 2.5', () => {
    for (const amount of [0, 101, 2.5, '5']) expect(isSupplementList([{ ...supp('a'), amount }])).toBe(false);
  });
  it('rejects a missing name, a non-boolean active and a non-finite order', () => {
    expect(isSupplementList([{ ...supp('a'), name: ' ' }])).toBe(false);
    expect(isSupplementList([{ ...supp('a'), name: 5 }])).toBe(false);
    expect(isSupplementList([{ ...supp('a'), active: 1 }])).toBe(false);
    expect(isSupplementList([{ ...supp('a'), order: NaN }])).toBe(false);
    expect(isSupplementList([{ ...supp('a'), order: '0' }])).toBe(false);
  });
  it('rejects missing and duplicate ids', () => {
    expect(isSupplementList([{ ...supp('a'), id: '' }])).toBe(false);
    expect(isSupplementList([supp('a'), supp('a')])).toBe(false);
  });
});

describe('isSupplementLogList', () => {
  const ids = new Set(['a', 'b']);
  it('accepts an empty list (old backups) and valid rows', () => {
    expect(isSupplementLogList([], new Set())).toBe(true);
    expect(isSupplementLogList([log('a', '2026-06-01'), log('b', '2026-06-01'), log('a', '2026-06-02')], ids)).toBe(true);
  });
  it('rejects logs that point to an unknown supplement', () => {
    expect(isSupplementLogList([log('c', '2026-06-01')], ids)).toBe(false);
    expect(isSupplementLogList([log('a', '2026-06-01')], new Set())).toBe(false);
  });
  it('rejects a duplicate supplement and day', () => {
    expect(isSupplementLogList([log('a', '2026-06-01', 1), log('a', '2026-06-01', 2)], ids)).toBe(false);
  });
  it('rejects bad day keys and a non-finite takenAt', () => {
    expect(isSupplementLogList([log('a', '1.6.2026')], ids)).toBe(false);
    expect(isSupplementLogList([{ ...log('a', '2026-06-01'), date: 20260601 }], ids)).toBe(false);
    expect(isSupplementLogList([log('a', '2026-06-01', NaN)], ids)).toBe(false);
    expect(isSupplementLogList([{ ...log('a', '2026-06-01'), takenAt: '1' }], ids)).toBe(false);
  });
  it('rejects non-lists and non-objects', () => {
    expect(isSupplementLogList(undefined, ids)).toBe(false);
    expect(isSupplementLogList([null], ids)).toBe(false);
  });
});

describe('fmtAmount / fmtSupplement', () => {
  it('formats grams and capsules', () => {
    expect(fmtSupplement(supp('x', { name: 'Kreatin', amount: 5 }))).toBe('Kreatin · 5 g');
    expect(fmtSupplement(supp('x', { name: 'Omega 3', unit: 'Kapseln', amount: 3 }))).toBe('Omega 3 · 3 Kapseln');
  });
  it('uses the singular for one capsule', () => {
    expect(fmtAmount({ unit: 'Kapseln', amount: 1 })).toBe('1 Kapsel');
    expect(fmtAmount({ unit: 'g', amount: 1 })).toBe('1 g');
    expect(fmtAmount({ unit: 'Kapseln', amount: 100 })).toBe('100 Kapseln');
  });
});

describe('takenLabel', () => {
  it('shows the 24 h time with leading zeros', () => {
    expect(takenLabel(at(2026, 6, 15, 10, 29))).toBe('Genommen 10:29');
    expect(takenLabel(at(2026, 6, 15, 7, 5))).toBe('Genommen 07:05');
    expect(takenLabel(at(2026, 6, 15, 23, 59))).toBe('Genommen 23:59');
  });
});

describe('dayStatus', () => {
  const list = [supp('b', { order: 2 }), supp('paused', { order: 1, active: false }), supp('a', { order: 0 })];
  it('lists the active supplements by order with the log of that day', () => {
    const taken = log('a', '2026-06-15', 99);
    const s = dayStatus(list, [taken, log('b', '2026-06-14')], '2026-06-15');
    expect(s.map((x) => x.supplement.id)).toEqual(['a', 'b']);
    expect(s[0].log).toEqual(taken);
    expect(s[1].log).toBeNull();
  });
  it('is empty without supplements or when all are paused', () => {
    expect(dayStatus([], [], '2026-06-15')).toEqual([]);
    expect(dayStatus([supp('a', { active: false })], [log('a', '2026-06-15')], '2026-06-15')).toEqual([]);
  });
  it('does not reorder the given list', () => {
    expect(byOrder(list).map((s) => s.id)).toEqual(['a', 'paused', 'b']);
    expect(list.map((s) => s.id)).toEqual(['b', 'paused', 'a']);
  });
});

describe('supplementDots', () => {
  const now = at(2026, 6, 15);
  it('has 30 dots in lastDayKeys order', () => {
    const { dots, takenCount } = supplementDots([log('a', '2026-06-15'), log('a', '2026-06-13')], 'a', now);
    expect(dots).toHaveLength(30);
    expect(lastDayKeys(now)[29]).toBe('2026-06-15');
    expect(dots[29]).toBe(true);
    expect(dots[28]).toBe(false);
    expect(dots[27]).toBe(true);
    expect(takenCount).toBe(2);
  });
  it('counts the oldest day of the window but not the day before or days after today', () => {
    const { dots, takenCount } = supplementDots([log('a', '2026-05-17'), log('a', '2026-05-16'), log('a', '2026-06-16')], 'a', now);
    expect(dots[0]).toBe(true);
    expect(takenCount).toBe(1);
  });
  it('ignores other supplements', () => {
    expect(supplementDots([log('b', '2026-06-15')], 'a', now).takenCount).toBe(0);
  });
  it('is all false without logs', () => {
    const { dots, takenCount } = supplementDots([], 'a', now);
    expect(dots.every((d) => !d)).toBe(true);
    expect(takenCount).toBe(0);
  });
});

describe('nextOrder', () => {
  it('is 0 for the first supplement', () => expect(nextOrder([])).toBe(0));
  it('is the highest order plus one', () => expect(nextOrder([{ order: 3 }, { order: 7 }, { order: 1 }])).toBe(8));
});

describe('wheelValue', () => {
  it('maps the row to its value', () => {
    expect(wheelValue(0, 40)).toBe(1);
    expect(wheelValue(160, 40)).toBe(5);
    expect(wheelValue(99 * 40, 40)).toBe(100);
  });
  it('rounds to the nearest row', () => {
    expect(wheelValue(179, 40)).toBe(5);
    expect(wheelValue(181, 40)).toBe(6);
  });
  it('clamps overscroll at both ends', () => {
    expect(wheelValue(-120, 40)).toBe(1);
    expect(wheelValue(200 * 40, 40)).toBe(100);
  });
});
