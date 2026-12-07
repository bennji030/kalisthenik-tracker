import { describe, expect, it } from 'vitest';
import type { EntryLog, Exercise, Session, SetLog, Slot, Template } from './db';
import { momentum, type MomentumInput } from './momentum';

// Dienstag 10.11.2026: Woche A = Mo 2.11. bis So 8.11., Woche B = Mo 26.10. bis So 1.11.
const now = new Date(2026, 10, 10, 10).getTime();
const at = (m: number, d: number) => new Date(2026, m, d, 12).getTime();
const A = at(10, 3);
const B = at(9, 27);

const exercises: Exercise[] = [
  { id: 'pull', name: 'Klimmzug', type: 'weighted', muscles: ['lats', 'biceps'] },
  { id: 'push', name: 'Liegestütz', type: 'reps', muscles: ['chest'] },
  { id: 'squat', name: 'Kniebeuge', type: 'reps', muscles: ['thighs'] },
];

const slot = (id: string, exerciseId: string, sets = 3): Slot => ({
  id, exerciseId, sets, repMin: 4, repMax: 8, increment: 2.5, startWeight: 0, restSec: 120, progression: true,
});
const template = (id: string, slots: Slot[], weekdays = [1]): Template => ({ id, name: id, weekdays, order: 0, slots });

const set = (v: Partial<SetLog>, done = true): SetLog => ({
  targetReps: null, targetWeight: null, targetSec: null, reps: null, weight: null, sec: null, done, ...v,
});
const entry = (slotId: string, exerciseId: string, sets: SetLog[]): EntryLog => ({
  slotId, exerciseId, restSec: 120, sets, kind: 'repeat', label: '', lastSummary: null,
});
let n = 0;
const session = (startedAt: number, entries: EntryLog[], extra: Partial<Session> = {}): Session => ({
  id: `s${n++}`, templateId: 'day', templateName: 'Tag', startedAt, finishedAt: startedAt + 3600e3, entries, ...extra,
});
const sets = (count: number, v: Partial<SetLog>) => Array.from({ length: count }, () => set(v));
const pulls = (count: number, weight: number, reps: number) => entry('p', 'pull', sets(count, { weight, reps }));
const pushes = (count: number, reps: number) => entry('u', 'push', sets(count, { reps }));

const PAIN = { pain: true } as const;
const run = (input: Partial<MomentumInput>) => momentum({ templates: [], sessions: [], exercises, weights: [], ...input }, now);

describe('momentum mit Schmerzen: Volumen', () => {
  // 2 Wochentage × 3 Sätze = 6 geplante Sätze pro Woche.
  const twice = [template('day', [slot('p', 'pull')], [1, 4])];
  const before = session(B, [pulls(3, 10, 5)]);
  const volume = (templates: Template[], entries: EntryLog[], extra: Partial<Session> = {}) =>
    run({ templates, sessions: [before, session(A, entries, extra)] })?.volume;

  it('weniger Sätze als geplant → die geplanten Sätze zählen', () => {
    expect(volume(twice, [pulls(1, 10, 5)], PAIN)).toBeCloseTo(3 / 6);
    expect(volume(twice, [pulls(1, 10, 5)])).toBeCloseTo(1 / 6);
  });

  it('mehr Sätze als geplant zählen voll', () => {
    expect(volume(twice, [pulls(5, 10, 5)], PAIN)).toBeCloseTo(5 / 6);
    expect(volume(twice, [pulls(5, 10, 5)])).toBeCloseTo(5 / 6);
  });

  it('ein ganz ausgelassener Slot zählt seine geplanten Sätze', () => {
    const templates = [template('day', [slot('p', 'pull'), slot('u', 'push')])];
    expect(volume(templates, [pulls(3, 10, 5)], PAIN)).toBe(1);
    expect(volume(templates, [pulls(3, 10, 5), entry('u', 'push', [set({}, false)])], PAIN)).toBe(1);
    // lats 1, biceps 1, chest 0
    expect(volume(templates, [pulls(3, 10, 5)])).toBeCloseTo(2 / 3);
  });

  it('nur die Slots des eigenen Trainingstags werden aufgefüllt', () => {
    const templates = [template('day', [slot('p', 'pull')]), template('legs', [slot('q', 'squat')], [3])];
    // lats 1, biceps 1, thighs 0
    expect(volume(templates, [pulls(1, 10, 5)], PAIN)).toBeCloseTo(2 / 3);
  });

  it('Einträge außerhalb des Trainingstags zählen ihre erledigten Sätze', () => {
    const templates = [template('day', [slot('p', 'pull')]), template('legs', [slot('q', 'squat')], [3])];
    const added = entry('free', 'squat', sets(1, { reps: 10 }));
    // lats 1, biceps 1, thighs 1/3
    expect(volume(templates, [pulls(1, 10, 5), added], PAIN)).toBeCloseTo((1 + 1 + 1 / 3) / 3);
  });

  it('Trainingstag gibt es nicht mehr → erledigte Sätze wie bisher', () => {
    const templates = [template('other', [slot('p', 'pull')], [1, 4])];
    expect(volume(templates, [pulls(1, 10, 5)], PAIN)).toBeCloseTo(1 / 6);
  });

  it('nur pain === true zählt als Schmerzen', () => {
    const odd = (pain: unknown) => ({ pain } as unknown as Partial<Session>);
    for (const pain of [false, 1, 'true', null]) expect(volume(twice, [pulls(1, 10, 5)], odd(pain))).toBeCloseTo(1 / 6);
  });
});

describe('momentum mit Schmerzen: Progression', () => {
  const templates = [template('day', [slot('p', 'pull'), slot('u', 'push')])];
  // Klimmzug schlechter, Liegestütz besser als in der Woche davor.
  const weekA = [pulls(3, 10, 4), pushes(3, 12)];
  const weekB = [pulls(3, 10, 5), pushes(3, 10)];
  const progression = (sessions: Session[]) => run({ templates, sessions })?.progression;

  it('ohne Schmerzen wie bisher', () => {
    expect(progression([session(A, weekA), session(B, weekB)])).toBe(0.5);
  });

  it('Slot aus einem Schmerz-Training in Woche A fällt heraus, andere Slots zählen', () => {
    const sessions = [session(A, [weekA[0]], PAIN), session(at(10, 5), [weekA[1]]), session(B, weekB)];
    expect(progression(sessions)).toBe(1);
    expect(progression(sessions.map(({ pain: _pain, ...s }) => s))).toBe(0.5);
  });

  it('Slot aus einem Schmerz-Training in Woche B fällt heraus, andere Slots zählen', () => {
    const sessions = [session(A, weekA), session(B, [weekB[1]], PAIN), session(at(9, 29), [weekB[0]])];
    expect(progression(sessions)).toBe(0);
    expect(progression(sessions.map(({ pain: _pain, ...s }) => s))).toBe(0.5);
  });

  it('auch ein Eintrag ohne erledigten Satz nimmt den Slot heraus', () => {
    const skipped = entry('p', 'pull', [set({}, false)]);
    const sessions = [session(A, [skipped, weekA[1]], PAIN), session(at(10, 5), [weekA[0]]), session(B, weekB)];
    expect(progression(sessions)).toBeNull();
  });

  it('alle Slots ausgenommen → null', () => {
    expect(progression([session(A, weekA, PAIN), session(B, weekB)])).toBeNull();
    expect(progression([session(A, weekA), session(B, weekB, PAIN)])).toBeNull();
  });

  it('kein Training in Woche A bleibt 0', () => {
    expect(progression([session(B, weekB, PAIN)])).toBe(0);
  });
});

describe('momentum mit Schmerzen: Gesamtwert', () => {
  const templates = [template('day', [slot('p', 'pull')])];

  it('ein schwaches Training mit Schmerzen drückt den Wert nicht', () => {
    const sessions = [session(A, [pulls(1, 10, 3)], PAIN), session(B, [pulls(3, 10, 5)])];
    expect(run({ templates, sessions })).toEqual({ value: 100, volume: 1, progression: null, weight: null });
    expect(run({ templates, sessions: sessions.map(({ pain: _pain, ...s }) => s) }))
      .toEqual({ value: 17, volume: 1 / 3, progression: 0, weight: null });
  });
});
