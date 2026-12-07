import { describe, expect, it } from 'vitest';
import type { Slot } from './db';
import { restAfterSet } from './restAfter';
import {
  cleanGroups, groupLabel, importGroups, importRowGroups, linkNext, nextInOrder, restAfterTick, roundLabel,
  setGroupRest, slotGroups, unlinkNext,
} from './slotGroups';

const slot = (id: string, groupId?: string, groupRestSec?: number, restSec = 120): Slot => ({
  id, exerciseId: `ex-${id}`, sets: 3, repMin: 6, repMax: 10, increment: 2.5, startWeight: 0, restSec, progression: true,
  ...(groupId !== undefined ? { groupId } : {}),
  ...(groupRestSec !== undefined ? { groupRestSec } : {}),
});
const ids = (slots: Slot[]) => slots.map((s) => s.groupId ?? '-').join(' ');
const g = (...groupIds: (string | undefined)[]) => groupIds.map((groupId) => ({ groupId }));

describe('slotGroups', () => {
  it('finds a run of two', () => {
    expect(slotGroups(g(undefined, 'a', 'a', undefined))).toEqual([{ id: 'a', start: 1, end: 2 }]);
  });
  it('ignores an id on a single slot and an empty id', () => {
    expect(slotGroups(g('a', 'b', '', ''))).toEqual([]);
  });
  it('keeps only the longest run of a split id', () => {
    expect(slotGroups(g('a', 'a', undefined, 'a', 'a', 'a'))).toEqual([{ id: 'a', start: 3, end: 5 }]);
  });
  it('keeps the first run on a tie', () => {
    expect(slotGroups(g('a', 'a', undefined, 'a', 'a'))).toEqual([{ id: 'a', start: 0, end: 1 }]);
  });
  it('returns several groups in list order', () => {
    expect(slotGroups(g('b', 'b', 'a', 'a', 'a'))).toEqual([{ id: 'b', start: 0, end: 1 }, { id: 'a', start: 2, end: 4 }]);
  });
  it('has no groups in a plan without group fields', () => {
    expect(slotGroups(g(undefined, undefined))).toEqual([]);
  });
});

describe('cleanGroups', () => {
  it('gives every member the rest of the first member', () => {
    const out = cleanGroups([slot('1', 'a', 90), slot('2', 'a', 30), slot('3', 'a')]);
    expect(out.map((s) => s.groupRestSec)).toEqual([90, 90, 90]);
  });
  it('rounds the rest', () => {
    expect(cleanGroups([slot('1', 'a', 45.4), slot('2', 'a')])[1].groupRestSec).toBe(45);
  });
  it('falls back to the first member’s restSec', () => {
    const out = cleanGroups([slot('1', 'a', undefined, 150), slot('2', 'a', 30)]);
    expect(out.map((s) => s.groupRestSec)).toEqual([150, 150]);
    expect(cleanGroups([slot('1', 'a', -5, 60), slot('2', 'a')])[0].groupRestSec).toBe(60);
    expect(cleanGroups([slot('1', 'a', NaN, 60), slot('2', 'a')])[0].groupRestSec).toBe(60);
  });
  it('keeps a rest of 0', () => {
    expect(cleanGroups([slot('1', 'a', 0), slot('2', 'a')])[1].groupRestSec).toBe(0);
  });
  it('removes both fields from slots outside a valid group', () => {
    const out = cleanGroups([slot('1', 'a', 90), slot('2'), slot('3', 'b', 60), slot('4', 'b', 60), slot('5', 'a', 90)]);
    expect(ids(out)).toBe('- - b b -');
    expect('groupId' in out[0]).toBe(false);
    expect('groupRestSec' in out[0]).toBe(false);
    expect('groupRestSec' in out[4]).toBe(false);
  });
  it('leaves the other fields alone', () => {
    const s = { ...slot('1', 'a', 90), restAfterSec: 20, targetSec: 30 };
    const { groupId: _g, groupRestSec: _r, ...rest } = s;
    expect(cleanGroups([s])[0]).toEqual(rest);
    expect(cleanGroups([s, slot('2', 'a')])[0]).toEqual(s);
  });
  it('does not mutate its input', () => {
    const input = [slot('1', 'a'), slot('2', 'a', 30), slot('3', 'x', 10)];
    const copy = JSON.parse(JSON.stringify(input));
    cleanGroups(input);
    expect(input).toEqual(copy);
  });
  it('keeps the longer part when a slot stands between members', () => {
    const out = cleanGroups([slot('1', 'a', 90), slot('x'), slot('2', 'a', 90), slot('3', 'a', 90)]);
    expect(ids(out)).toBe('- - a a');
  });
  it('keeps one group when a middle member is gone', () => {
    const all = [slot('1', 'a', 90), slot('2', 'a', 90), slot('3', 'a', 90)];
    expect(ids(cleanGroups(all.filter((s) => s.id !== '2')))).toBe('a a');
  });
});

describe('linkNext', () => {
  it('makes a new group with the first slot’s set rest', () => {
    const out = linkNext([slot('1', undefined, undefined, 180), slot('2'), slot('3')], 0, 'n');
    expect(ids(out)).toBe('n n -');
    expect(out.map((s) => s.groupRestSec)).toEqual([180, 180, undefined]);
  });
  it('lets the next slot join the group of slot i', () => {
    const out = linkNext([slot('1', 'a', 90), slot('2', 'a', 90), slot('3')], 1, 'n');
    expect(ids(out)).toBe('a a a');
    expect(out[2].groupRestSec).toBe(90);
  });
  it('lets slot i join the group of the next slot', () => {
    const out = linkNext([slot('1', undefined, undefined, 180), slot('2', 'a', 45), slot('3', 'a', 45)], 0, 'n');
    expect(ids(out)).toBe('a a a');
    expect(out.map((s) => s.groupRestSec)).toEqual([45, 45, 45]);
  });
  it('merges the next group into the group of slot i', () => {
    const out = linkNext([slot('1', 'a', 90), slot('2', 'a', 90), slot('3', 'b', 30), slot('4', 'b', 30)], 1, 'n');
    expect(ids(out)).toBe('a a a a');
    expect(out.map((s) => s.groupRestSec)).toEqual([90, 90, 90, 90]);
  });
  it('changes nothing inside one group', () => {
    const input = [slot('1', 'a', 90), slot('2', 'a', 90)];
    expect(linkNext(input, 0, 'n')).toEqual(input);
  });
  it('returns an unchanged copy for the last or an invalid index', () => {
    const input = [slot('1'), slot('2')];
    for (const i of [1, 2, -1, 0.5, NaN]) {
      const out = linkNext(input, i, 'n');
      expect(out).toEqual(input);
      expect(out).not.toBe(input);
    }
  });
  it('does not mutate its input', () => {
    const input = [slot('1'), slot('2')];
    linkNext(input, 0, 'n');
    expect(ids(input)).toBe('- -');
  });
});

describe('unlinkNext', () => {
  it('splits a group of four into two groups with the same rest', () => {
    const input = ['1', '2', '3', '4'].map((id) => slot(id, 'a', 90));
    const out = unlinkNext(input, 1, 'n');
    expect(ids(out)).toBe('a a n n');
    expect(out.map((s) => s.groupRestSec)).toEqual([90, 90, 90, 90]);
  });
  it('dissolves a part with one slot', () => {
    const input = ['1', '2', '3'].map((id) => slot(id, 'a', 90));
    expect(ids(unlinkNext(input, 0, 'n'))).toBe('- n n');
    expect(ids(unlinkNext(input, 1, 'n'))).toBe('a a -');
  });
  it('dissolves a group of two entirely', () => {
    const out = unlinkNext([slot('1', 'a', 90), slot('2', 'a', 90)], 0, 'n');
    expect(ids(out)).toBe('- -');
    expect(out.every((s) => !('groupRestSec' in s))).toBe(true);
  });
  it('returns an unchanged copy when the two are not in one group', () => {
    const input = [slot('1', 'a', 90), slot('2', 'a', 90), slot('3'), slot('4')];
    for (const i of [1, 2, 3, 9, -1]) {
      const out = unlinkNext(input, i, 'n');
      expect(out).toEqual(input);
      expect(out).not.toBe(input);
    }
  });
});

describe('setGroupRest', () => {
  const input = [slot('1', 'a', 90), slot('2', 'a', 90), slot('3', 'b', 30), slot('4')];
  it('sets the rest on every member of that group only', () => {
    expect(setGroupRest(input, 'a', 45).map((s) => s.groupRestSec)).toEqual([45, 45, 30, undefined]);
  });
  it('rounds and never goes below 0', () => {
    expect(setGroupRest(input, 'a', 59.6)[0].groupRestSec).toBe(60);
    expect(setGroupRest(input, 'a', -10)[0].groupRestSec).toBe(0);
  });
  it('keeps the stored rest without a number', () => {
    expect(setGroupRest(input, 'a', NaN)).toEqual(input);
  });
  it('does not mutate its input', () => {
    setGroupRest(input, 'a', 45);
    expect(input[0].groupRestSec).toBe(90);
  });
});

describe('groupLabel', () => {
  it('names two members Supersatz', () => {
    expect(groupLabel(2, 4, 90)).toBe('Supersatz · 4 Runden · 90 s Pause');
  });
  it('names three or more Zirkel', () => {
    expect(groupLabel(3, 4, 90)).toBe('Zirkel · 4 Runden · 90 s Pause');
    expect(groupLabel(5, 2, 120)).toBe('Zirkel · 2 Runden · 120 s Pause');
  });
  it('uses the singular for one round', () => {
    expect(groupLabel(2, 1, 60)).toBe('Supersatz · 1 Runde · 60 s Pause');
  });
  it('says keine Pause for 0', () => {
    expect(groupLabel(2, 3, 0)).toBe('Supersatz · 3 Runden · keine Pause');
  });
});

const e = (done: boolean[], groupId?: string, groupRestSec?: number, restSec = 120, restAfterSec?: number) => ({
  restSec, restAfterSec, groupId, groupRestSec, sets: done.map((d) => ({ done: d })),
});

describe('roundLabel', () => {
  it('shows the lowest round with an open set', () => {
    expect(roundLabel([e([false, false]), e([false, false])], 90)).toBe('Supersatz · Runde 1 von 2 · 90 s Pause');
    expect(roundLabel([e([true, false]), e([false, false])], 90)).toBe('Supersatz · Runde 1 von 2 · 90 s Pause');
    expect(roundLabel([e([true, false]), e([true, false])], 90)).toBe('Supersatz · Runde 2 von 2 · 90 s Pause');
  });
  it('skips rounds a shorter member does not have', () => {
    expect(roundLabel([e([true, true, false]), e([true]), e([true, true, false])], 0)).toBe('Zirkel · Runde 3 von 3 · keine Pause');
  });
  it('shows the number of rounds when all are done', () => {
    expect(roundLabel([e([true, true]), e([true, true])], 90)).toBe('Supersatz · 2 Runden · 90 s Pause');
  });
});

describe('nextInOrder', () => {
  it('goes A1, B1, A2, B2 in a group', () => {
    const order: string[] = [];
    const entries = [e([false, false], 'a'), e([false, false], 'a')];
    let ei = 0;
    for (let n = 0; n < 4; n++) {
      const next = nextInOrder(entries, ei)!;
      order.push(`${'AB'[next.ei]}${next.si + 1}`);
      entries[next.ei].sets[next.si].done = true;
      ei = next.ei;
    }
    expect(order).toEqual(['A1', 'B1', 'A2', 'B2']);
    expect(nextInOrder(entries, ei)).toBeNull();
  });
  it('starts at the first member, whichever member was ticked', () => {
    expect(nextInOrder([e([false, false], 'a'), e([true, false], 'a')], 1)).toEqual({ ei: 0, si: 0 });
  });
  it('skips a shorter member in late rounds', () => {
    const entries = [e([true, true, false], 'a'), e([true], 'a'), e([true, false, false], 'a')];
    expect(nextInOrder(entries, 0)).toEqual({ ei: 2, si: 1 });
    entries[2].sets[1].done = true;
    expect(nextInOrder(entries, 2)).toEqual({ ei: 0, si: 2 });
    entries[0].sets[2].done = true;
    expect(nextInOrder(entries, 0)).toEqual({ ei: 2, si: 2 });
  });
  it('uses the old rule outside groups', () => {
    const entries = [e([true, false]), e([false, false]), e([true, false, false])];
    expect(nextInOrder(entries, 2)).toEqual({ ei: 2, si: 1 });
    expect(nextInOrder([e([false, false]), e([true, true]), e([false])], 1)).toEqual({ ei: 0, si: 0 });
  });
  it('treats a group id on a single entry as ungrouped', () => {
    expect(nextInOrder([e([true, false], 'a'), e([false]), e([false], 'a')], 0)).toEqual({ ei: 0, si: 1 });
  });
  it('leaves a finished group for the first open entry', () => {
    expect(nextInOrder([e([false]), e([true], 'a'), e([true], 'a'), e([false])], 2)).toEqual({ ei: 0, si: 0 });
  });
  it('enters a group in round order from outside', () => {
    expect(nextInOrder([e([true, false], 'a'), e([false, false], 'a'), e([true])], 2)).toEqual({ ei: 1, si: 0 });
  });
  it('returns null when everything is done', () => {
    expect(nextInOrder([e([true], 'a'), e([true], 'a'), e([true])], 0)).toBeNull();
    expect(nextInOrder([], 0)).toBeNull();
  });
});

describe('restAfterTick', () => {
  it('gives no rest inside a round', () => {
    expect(restAfterTick([e([true, false], 'a', 90), e([false, false], 'a', 90)], 0, 0)).toBe(0);
  });
  it('gives the group rest when the round is complete', () => {
    expect(restAfterTick([e([true, false], 'a', 90), e([true, false], 'a', 90)], 1, 0)).toBe(90);
  });
  it('ignores restSec and restAfterSec of the members', () => {
    const entries = [e([true, true], 'a', 90, 200, 300), e([true, false], 'a', 90, 200, 300)];
    expect(restAfterTick(entries, 0, 1)).toBe(0);
  });
  it('counts a round as complete when shorter members have no such set', () => {
    expect(restAfterTick([e([true, true, false], 'a', 60), e([true], 'a', 60)], 0, 1)).toBe(60);
  });
  it('gives the group rest after the last round when later exercises are open', () => {
    expect(restAfterTick([e([true, true], 'a', 90), e([true, true], 'a', 90), e([false], undefined, undefined, 120)], 1, 1)).toBe(90);
  });
  it('gives no rest when the training is done', () => {
    expect(restAfterTick([e([true]), e([true, true], 'a', 90), e([true, true], 'a', 90)], 2, 1)).toBe(0);
  });
  it('gives no rest for a group rest of 0 or a missing one', () => {
    expect(restAfterTick([e([true, false], 'a', 0), e([true, false], 'a', 0)], 1, 0)).toBe(0);
    expect(restAfterTick([e([true, false], 'a'), e([true, false], 'a')], 1, 0)).toBe(0);
  });
  it('equals restAfterSet for ungrouped entries', () => {
    const lists = [
      [e([true, false, false], undefined, undefined, 90, 30), e([false])],
      [e([true, true], undefined, undefined, 90, 30), e([false])],
      [e([true, true], undefined, undefined, 90, 0), e([false])],
      [e([true]), e([true, true], undefined, undefined, 90, 30)],
      [e([true, false], 'x', 45, 90), e([false], undefined, undefined, 60)],
    ];
    for (const list of lists) {
      for (let ei = 0; ei < list.length; ei++) expect(restAfterTick(list, ei, 0)).toBe(restAfterSet(list, ei));
    }
  });
  it('uses the set rest of an ungrouped entry next to a group', () => {
    const entries = [e([true, false], undefined, undefined, 150), e([false], 'a', 90), e([false], 'a', 90)];
    expect(restAfterTick(entries, 0, 0)).toBe(150);
  });
});

describe('importGroups', () => {
  it('drops a groupId that is not a non-empty string', () => {
    const out = importGroups([{ ...slot('1'), groupId: 5 }, { ...slot('2'), groupId: 5 }, { ...slot('3'), groupId: '' }, { ...slot('4'), groupId: null }]);
    expect(out).toEqual([slot('1'), slot('2'), slot('3'), slot('4')]);
  });
  it('drops a bad groupRestSec and falls back to the set rest', () => {
    const out = importGroups([{ ...slot('1', 'a'), groupRestSec: '90' }, { ...slot('2', 'a'), groupRestSec: -1 }]) as Slot[];
    expect(out.map((s) => s.groupRestSec)).toEqual([120, 120]);
    expect(importGroups([{ ...slot('1'), groupRestSec: 30 }])).toEqual([slot('1')]);
  });
  it('keeps a valid group as it is', () => {
    const input = [slot('1', 'a', 90), slot('2', 'a', 90), slot('3')];
    expect(importGroups(input)).toEqual(input);
  });
  it('never changes the number of items or their other fields', () => {
    const input = [{ ...slot('1', 'a', 90), restAfterSec: 20, extra: 'x' }, { ...slot('2'), groupId: {} }, 7, null, 'text', [1]];
    const out = importGroups(input);
    expect(out).toHaveLength(input.length);
    expect(out[0]).toEqual({ ...slot('1'), restAfterSec: 20, extra: 'x' });
    expect(out[1]).toEqual(slot('2'));
    expect(out.slice(2)).toEqual([7, null, 'text', [1]]);
  });
  it('ungroups members without a usable rest at 0', () => {
    const out = importGroups([{ id: '1', groupId: 'a' }, { id: '2', groupId: 'a' }]);
    expect(out).toEqual([{ id: '1', groupId: 'a', groupRestSec: 0 }, { id: '2', groupId: 'a', groupRestSec: 0 }]);
  });
});

describe('importRowGroups', () => {
  it('cleans the slots of every template and keeps the rest of the row', () => {
    const rows = [
      { id: 't1', name: 'Pull A', weekdays: [1], order: 0, slots: [{ ...slot('1'), groupId: 5 }, slot('2', 'a', 90), slot('3', 'a', 90)] },
      { id: 't2', name: 'Cardio', weekdays: [3], order: 1, slots: [], kind: 'cardio' },
    ];
    const out = importRowGroups(rows, 'slots');
    expect(out[0]).toEqual({ ...rows[0], slots: [slot('1'), slot('2', 'a', 90), slot('3', 'a', 90)] });
    expect(out[1]).toEqual(rows[1]);
  });
  it('cleans the entries of a session', () => {
    const entry = (slotId: string, groupId?: unknown) => ({ slotId, exerciseId: 'x', restSec: 60, sets: [], ...(groupId !== undefined ? { groupId } : {}) });
    const out = importRowGroups([{ id: 's1', entries: [entry('1', 'a'), entry('2', 'b'), entry('3', 7)] }], 'entries');
    expect(out).toEqual([{ id: 's1', entries: [entry('1'), entry('2'), entry('3')] }]);
  });
  it('leaves rows without a list alone', () => {
    const rows = [{ id: 't1', slots: 'nope' }, { id: 't2' }, null, 3];
    expect(importRowGroups(rows, 'slots')).toEqual(rows);
  });
});
