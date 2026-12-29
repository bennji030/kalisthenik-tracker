import { describe, expect, it } from 'vitest';
import type { EntryLog, Exercise, Session, SetLog, Slot, Template } from './db';
import { MOMENTUM_SHARES, STALLED_MAX, momentum } from './momentum';

// Dienstag 10.11.2026: Woche A = Mo 2.11. bis So 8.11., Woche B = Mo 26.10. bis So 1.11.
const now = new Date(2026, 10, 10, 10).getTime();
const A = new Date(2026, 10, 3, 12).getTime();
const A2 = new Date(2026, 10, 5, 12).getTime();
const B = new Date(2026, 9, 27, 12).getTime();
const weights = [{ date: '2026-10-27', kg: 80 }, { date: '2026-11-03', kg: 80 }];

const exercises: Exercise[] = [
  { id: 'dips', name: 'Dips', type: 'weighted' },
  { id: 'push', name: 'Liegestütz', type: 'reps' },
  { id: 'hang', name: 'Hängen', type: 'hold' },
];
const slot = (id: string, exerciseId: string, sets = 4, progression = true): Slot => ({
  id, exerciseId, sets, repMin: 4, repMax: 8, increment: 2.5, startWeight: 0, restSec: 120, progression,
});
const day = (slots: Slot[], weekdays = [1]): Template => ({ id: 'day', name: 'Tag', weekdays, order: 0, slots });
const log = (slotId: string, exerciseId: string, values: Partial<SetLog>[]): EntryLog => ({
  slotId, exerciseId, restSec: 120, kind: 'repeat', label: '', lastSummary: null,
  sets: values.map((v) => ({ targetReps: null, targetWeight: null, targetSec: null, reps: null, weight: null, sec: null, done: true, ...v })),
});
const dips = (kg: number, ...reps: number[]) => log('d', 'dips', reps.map((r) => ({ weight: kg, reps: r })));
const push = (...reps: number[]) => log('p', 'push', reps.map((r) => ({ reps: r })));
const session = (startedAt: number, entries: EntryLog[], extra: Partial<Session> = {}): Session => ({
  id: `${startedAt}`, templateId: 'day', templateName: 'Tag', startedAt, finishedAt: startedAt + 3600e3, entries, ...extra,
});
const run = (templates: Template[], sessions: Session[], ex = exercises) =>
  momentum({ templates, sessions, exercises: ex, weights }, now);

const onlyDips = [day([slot('d', 'dips')])];
const both = [day([slot('d', 'dips'), slot('p', 'push')])];

it('Anteile und Deckel', () => {
  expect(MOMENTUM_SHARES).toEqual({ progression: 50, volume: 30, weight: 20 });
  expect(STALLED_MAX).toBe(40);
});

describe('Extrasätze', () => {
  const before = session(B, [dips(16, 4, 4, 4, 4)]);

  it('sind keine Steigerung', () => {
    const same = run(onlyDips, [before, session(A, [dips(16, 4, 4, 4, 4)])]);
    const extra = run(onlyDips, [before, session(A, [dips(16, 4, 4, 4, 4, 8, 8)])]);
    expect(extra).toEqual(same);
    expect(extra).toMatchObject({ progression: 0.5, value: 40 });
  });

  it('auch bei reinen Wiederholungen und Haltezeiten nicht', () => {
    const plan = [day([slot('p', 'push', 2), slot('h', 'hang', 2)])];
    const hang = (...sec: number[]) => log('h', 'hang', sec.map((s) => ({ sec: s })));
    expect(run(plan, [session(B, [push(10, 10), hang(30, 30)]), session(A, [push(10, 10, 10), hang(30, 30, 30)])]))
      .toMatchObject({ progression: 0.5, volume: 1 });
  });

  it('in Woche B verschlechtern sie den Vergleich nicht', () => {
    expect(run(onlyDips, [session(B, [dips(16, 4, 4, 4, 4, 4)]), session(A, [dips(16, 5, 4, 4, 4)])]))
      .toMatchObject({ progression: 1 });
  });

  it('gleichen kein ausgelassenes Training aus', () => {
    const twice = [day([slot('d', 'dips')], [1, 4])];
    expect(run(twice, [before, session(A, [dips(16, 4, 4, 4, 4, 4, 4, 4, 4)])])).toMatchObject({ volume: 0.5 });
  });

  it('ein leichterer Extrasatz schadet nicht', () => {
    const e = dips(16, 5, 4, 4, 4);
    e.sets.push({ ...e.sets[0], weight: 5, reps: 12 });
    expect(run(onlyDips, [before, session(A, [e])])).toMatchObject({ progression: 1, value: 100 });
  });
});

describe('Deckel ohne Steigerung', () => {
  const before = session(B, [dips(16, 4, 4, 4, 4), push(10, 10, 10, 10)]);

  it('+1 Wiederholung in einer Übung hebt ihn auf', () => {
    // Dips besser, Liegestütz gleich: 50 × 0,75 + 30 + 20 = 87,5 → 88
    expect(run(both, [before, session(A, [dips(16, 5, 4, 4, 4), push(10, 10, 10, 10)])])).toMatchObject({ value: 88 });
    expect(run(both, [before, session(A, [dips(16, 4, 4, 4, 4), push(10, 10, 10, 10)])])).toMatchObject({ value: 40 });
  });

  it('mehr Gewicht mit weniger Wiederholungen ist auch eine Steigerung', () => {
    expect(run(onlyDips, [session(B, [dips(16, 6, 6, 6, 6)]), session(A, [dips(20, 4, 4, 4, 4)])])).toMatchObject({ value: 100 });
  });

  it('ein niedrigerer Wert bleibt niedriger', () => {
    // Nur ein Satz Dips: Steigerung 0, Plan 1/8, Gewicht 1 → 23,75 → 24
    expect(run(both, [before, session(A, [dips(16, 4)])])).toMatchObject({ progression: 0, value: 24 });
  });

  it('freie Übungen heben ihn nicht auf', () => {
    const plan = [day([slot('d', 'dips'), slot('p', 'push', 4, false)])];
    expect(run(plan, [before, session(A, [dips(16, 4, 4, 4, 4), push(20, 20, 20, 20)])])).toMatchObject({ value: 40 });
  });

  it('gilt nicht, wenn nichts vergleichbar ist', () => {
    expect(run(onlyDips, [session(B, [dips(16, 4, 4, 4, 4)]), session(A, [dips(16, 4)], { pain: true })]))
      .toEqual({ value: 100, volume: 1, progression: null, weight: 1 });
    // Woche B ohne Training.
    const older = session(B - 7 * 86400e3, [dips(16, 4, 4, 4, 4)]);
    expect(run(onlyDips, [older, session(A, [dips(16, 4, 4, 4, 4)])])).toMatchObject({ value: 100, progression: null });
  });
});

describe('Vergleich und Rundung', () => {
  const ramp = (...sets: [number, number][]) => log('d', 'dips', sets.map(([weight, reps]) => ({ weight, reps })));

  it('leichtere Sätze weglassen ist keine Steigerung', () => {
    expect(run(onlyDips, [session(B, [ramp([20, 5], [20, 5], [15, 5])]), session(A, [ramp([20, 5])])]))
      .toMatchObject({ progression: 0 });
  });

  it('mehr Gewicht zählt auch mit weniger Sätzen', () => {
    expect(run(onlyDips, [session(B, [dips(16, 5, 5, 5, 5)]), session(A, [dips(20, 5, 5, 5)])])).toMatchObject({ progression: 1 });
  });

  it('genau ,5 wird aufgerundet', () => {
    // Plan (2/3 + 1/2) / 2 × 30 = 17,5; Steigerung und Gewicht 0.
    const plan = [day([slot('d', 'dips', 3), slot('p', 'push', 2)])];
    const m = momentum({
      templates: plan, exercises, weights: [{ date: '2026-10-27', kg: 80 }, { date: '2026-11-03', kg: 90 }],
      sessions: [session(B, [dips(16, 9, 9, 9), push(9, 9)]), session(A, [dips(16, 1, 1), push(1)])],
    }, now);
    expect(m?.value).toBe(18);
  });
});

describe('Plan erfüllt', () => {
  it('eine gelöschte Übung im Plan zählt nicht', () => {
    const sessions = [session(B, [dips(16, 4, 4, 4, 4)]), session(A, [dips(16, 5, 4, 4, 4)])];
    expect(run(both, sessions, exercises.filter((e) => e.id !== 'push'))).toMatchObject({ volume: 1 });
    expect(run(both, sessions)).toMatchObject({ volume: 0.5 });
  });

  it('Schmerzen: das Training zählt als voll, ein weiteres kommt dazu', () => {
    const twice = [day([slot('d', 'dips')], [1, 4])];
    const sessions = [session(B, [dips(16, 4, 4, 4, 4)]), session(A, [dips(16, 4)], { pain: true }), session(A2, [dips(16, 4, 4)])];
    expect(run(twice, sessions)).toMatchObject({ volume: 0.75 });
  });
});
