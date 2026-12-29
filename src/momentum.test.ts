import { describe, expect, it } from 'vitest';
import type { EntryLog, Exercise, Session, SetLog, Slot, Template, WeightEntry } from './db';
import { WEIGHT_BANDS, WEIGHT_FALLOFF, momentum, type MomentumInput } from './momentum';
import { dayKey } from './weight';

// Dienstag 10.11.2026: Woche A = Mo 2.11. bis So 8.11., Woche B = Mo 26.10. bis So 1.11.
const now = new Date(2026, 10, 10, 10).getTime();
const at = (m: number, d: number, h = 12, min = 0) => new Date(2026, m, d, h, min).getTime();
const A = at(10, 3);
const B = at(9, 27);

const exercises: Exercise[] = [
  { id: 'pull', name: 'Klimmzug', type: 'weighted', muscles: ['lats', 'biceps'] },
  { id: 'push', name: 'Liegestütz', type: 'reps', muscles: ['chest'] },
  { id: 'hang', name: 'Hängen', type: 'hold', muscles: ['forearms'] },
  { id: 'squat', name: 'Kniebeuge', type: 'reps', muscles: ['thighs'] },
  { id: 'plain', name: 'Ohne Muskeln', type: 'reps' },
];

const slot = (id: string, exerciseId: string, sets = 3, progression = true): Slot => ({
  id, exerciseId, sets, repMin: 4, repMax: 8, increment: 2.5, startWeight: 0, restSec: 120, progression,
});
const template = (id: string, slots: Slot[], weekdays = [1], kind?: 'cardio'): Template => ({
  id, name: id, weekdays, order: 0, slots, ...(kind ? { kind } : {}),
});

const set = (v: Partial<SetLog>, done = true): SetLog => ({
  targetReps: null, targetWeight: null, targetSec: null, reps: null, weight: null, sec: null, done, ...v,
});
const entry = (slotId: string, exerciseId: string, sets: SetLog[]): EntryLog => ({
  slotId, exerciseId, restSec: 120, sets, kind: 'repeat', label: '', lastSummary: null,
});
let n = 0;
const session = (startedAt: number, entries: EntryLog[], extra: Partial<Session> = {}): Session => ({
  id: `s${n++}`, templateId: 't', templateName: 'T', startedAt, finishedAt: startedAt + 3600e3, entries, ...extra,
});
const weigh = (ts: number, kg: number): WeightEntry => ({ date: dayKey(ts), kg });

/** n erledigte Sätze mit denselben Werten. */
const sets = (count: number, v: Partial<SetLog>) => Array.from({ length: count }, () => set(v));
const pulls = (count: number, weight: number, reps: number) => entry('p', 'pull', sets(count, { weight, reps }));

const plan = [template('pullDay', [slot('p', 'pull')])];
const run = (input: Partial<MomentumInput>, when = now) =>
  momentum({ templates: plan, sessions: [], exercises, weights: [], ...input }, when);

describe('momentum: Wochen', () => {
  const both = (a: number, b: number) => [session(a, [pulls(3, 10, 5)]), session(b, [pulls(3, 10, 4)])];

  it('Sonntag 23:59 zählt zur letzten Woche, Montag 00:00 zur laufenden', () => {
    expect(run({ sessions: both(at(10, 8, 23, 59), B) })).toMatchObject({ volume: 1, progression: 1 });
    expect(run({ sessions: both(at(10, 9, 0, 0), B) })).toMatchObject({ volume: 0, progression: 0 });
  });

  it('Montag 00:00 beginnt Woche A, Sonntag 23:59 davor ist Woche B', () => {
    expect(run({ sessions: both(at(10, 2, 0, 0), B) })).toMatchObject({ volume: 1, progression: 1 });
    expect(run({ sessions: [session(at(10, 1, 23, 59), [pulls(3, 10, 5)]), session(B, [pulls(3, 10, 4)])] }))
      .toMatchObject({ volume: 0, progression: 0 });
  });

  it('bleibt die ganze Woche gleich und wechselt am Montag 00:00', () => {
    const sessions = both(A, B);
    const monday = run({ sessions }, at(10, 9, 0, 0));
    expect(monday).toMatchObject({ value: 100 });
    expect(run({ sessions }, at(10, 12, 18))).toEqual(monday);
    expect(run({ sessions }, at(10, 15, 23, 59))).toEqual(monday);
    // Ab Mo 16.11. ist die leere Woche 9.–15.11. die letzte.
    expect(run({ sessions }, at(10, 16, 0, 0))).toMatchObject({ value: 0, volume: 0, progression: 0 });
  });

  it('Wochen mit Zeitumstellung beginnen am Montag 00:00 (Europa 25.10., USA 1.11.)', () => {
    // now = Mo 2.11.: Woche A = 26.10. bis 1.11., Woche B = 19.10. bis 25.10.
    const when = at(10, 2, 9);
    const sessions = [session(at(9, 26, 0, 30), [pulls(3, 10, 5)]), session(at(9, 19, 0, 30), [pulls(3, 10, 4)])];
    expect(run({ sessions }, when)).toMatchObject({ volume: 1, progression: 1 });
    expect(run({ sessions: [sessions[0], session(at(9, 18, 23, 30), [pulls(3, 10, 4)])] }, when))
      .toMatchObject({ volume: 1, progression: null });
    expect(run({ weights: [weigh(at(9, 19, 0), 80), weigh(at(9, 26, 0), 80)] }, when)).toMatchObject({ weight: 1 });
  });

  it('Gewichtseinträge zählen nach ihrem Tag', () => {
    expect(run({ weights: [weigh(at(10, 1), 80), weigh(at(10, 2), 80)] })).toMatchObject({ weight: 1 });
    expect(run({ weights: [weigh(at(10, 1), 80), weigh(at(10, 9), 80)] })).toMatchObject({ weight: null });
  });
});

describe('momentum: ab wann', () => {
  it('ohne Daten → null', () => expect(run({})).toBeNull());

  it('Daten nur in Woche A → null', () => {
    expect(run({ sessions: [session(A, [pulls(3, 10, 5)])] })).toBeNull();
    expect(run({ weights: [weigh(A, 80)] })).toBeNull();
    expect(run({ sessions: [session(at(10, 2, 0, 0), [pulls(3, 10, 5)])], weights: [weigh(at(10, 2), 80)] })).toBeNull();
  });

  it('erste Daten in Woche B → Wert', () => {
    expect(run({ sessions: [session(at(10, 1, 23, 59), [pulls(3, 10, 5)])] })).not.toBeNull();
    expect(run({ sessions: [session(A, [pulls(3, 10, 5)])], weights: [weigh(B, 80)] })).toMatchObject({ value: 100 });
  });

  it('erste Daten weit vor Woche B → Wert', () => {
    expect(run({ sessions: [session(at(5, 1), [pulls(3, 10, 5)])] })).toMatchObject({ value: 0 });
  });

  it('Cardio und laufende Trainings sind keine Daten', () => {
    expect(run({ sessions: [session(B, [], { kind: 'cardio' }), session(A, [pulls(3, 10, 5)])] })).toBeNull();
    expect(run({ sessions: [session(B, [pulls(3, 10, 5)], { finishedAt: null }), session(A, [pulls(3, 10, 5)])] })).toBeNull();
  });
});

describe('momentum: Cardio und laufende Trainings', () => {
  const base = [session(B, [pulls(3, 10, 4)])];

  it('Cardio in Woche A ist kein Training', () => {
    expect(run({ sessions: [...base, session(A, [pulls(3, 10, 5)], { kind: 'cardio' })] }))
      .toMatchObject({ value: 0, volume: 0, progression: 0 });
  });

  it('ein laufendes Training in Woche A zählt nicht', () => {
    expect(run({ sessions: [...base, session(A, [pulls(3, 10, 5)], { finishedAt: null })] }))
      .toMatchObject({ value: 0, volume: 0, progression: 0 });
  });

  it('Cardio-Tage im Plan zählen nicht zu den geplanten Sätzen', () => {
    const templates = [...plan, template('cardio', [slot('c', 'push')], [3], 'cardio')];
    expect(run({ templates, sessions: [...base, session(A, [pulls(3, 10, 5)])] })).toMatchObject({ volume: 1 });
  });
});

describe('momentum: Volumen', () => {
  const before = session(B, [pulls(3, 10, 5)]);
  const volume = (templates: Template[], entries: EntryLog[]) =>
    run({ templates, sessions: [before, session(A, entries)] })?.volume;

  it('alle geplanten Sätze gemacht → 1', () => expect(volume(plan, [pulls(3, 10, 5)])).toBe(1));

  it('nur erledigte Sätze zählen', () => {
    const e = entry('p', 'pull', [set({ weight: 10, reps: 5 }), set({ weight: 10, reps: 5 }, false), set({}, false)]);
    expect(volume(plan, [e])).toBeCloseTo(1 / 3);
  });

  it('Mittel über die geplanten Übungen', () => {
    const templates = [template('day', [slot('p', 'pull', 4), slot('q', 'push', 4)])];
    // Klimmzug 2/4, Liegestütz 0/4.
    expect(volume(templates, [pulls(2, 10, 5)])).toBeCloseTo(1 / 4);
  });

  it('ein Muskel, der nicht im Plan steht, wird ignoriert', () => {
    expect(volume(plan, [pulls(3, 10, 5), entry('x', 'squat', sets(5, { reps: 10 }))])).toBe(1);
    // Keine Beine geplant, keine Beine trainiert: kostet nichts.
    expect(volume(plan, [pulls(3, 10, 5)])).toBe(1);
  });

  it('mehr als geplant zählt höchstens 1 und gleicht nichts aus', () => {
    const templates = [template('day', [slot('p', 'pull', 3), slot('q', 'push', 3)])];
    expect(volume(plan, [pulls(9, 10, 5)])).toBe(1);
    expect(volume(templates, [pulls(9, 10, 5)])).toBe(0.5);
  });

  it('ein Tag an zwei Wochentagen verdoppelt die geplanten Sätze', () => {
    const twice = [template('pullDay', [slot('p', 'pull')], [1, 4])];
    expect(volume(twice, [pulls(3, 10, 5)])).toBe(0.5);
    const sessions = [before, session(at(10, 2), [pulls(3, 10, 5)]), session(at(10, 5), [pulls(3, 10, 5)])];
    expect(run({ templates: twice, sessions })?.volume).toBe(1);
  });

  it('eine im Training hinzugefügte Übung bringt nichts', () => {
    const templates = [template('day', [slot('p', 'pull', 3), slot('q', 'push', 3)])];
    expect(volume(templates, [pulls(3, 10, 5), entry('added', 'push', sets(3, { reps: 10 }))])).toBe(0.5);
  });

  it('Sätze aus mehreren Trainings der Woche summieren sich', () => {
    const sessions = [before, session(at(10, 3), [pulls(1, 10, 5)]), session(at(10, 5), [pulls(2, 10, 5)])];
    expect(run({ sessions })?.volume).toBe(1);
  });

  it('Übungen ohne Muskeln zählen mit, ein leerer Plan → null', () => {
    const templates = [template('day', [slot('z', 'plain')])];
    const z = () => entry('z', 'plain', sets(3, { reps: 5 }));
    expect(run({ templates, sessions: [session(B, [z()]), session(A, [z()])] }))
      .toEqual({ value: 40, volume: 1, progression: 0.5, weight: null });
    expect(run({ templates: [], sessions: [before, session(A, [pulls(3, 10, 5)])], weights: [weigh(B, 80), weigh(A, 80)] }))
      .toEqual({ value: 100, volume: null, progression: null, weight: 1 });
  });

  it('kein Training in Woche A → 0', () => {
    expect(run({ sessions: [before] })).toMatchObject({ volume: 0, progression: 0, value: 0 });
  });
});

describe('momentum: Progression', () => {
  const templates = [template('day', [slot('p', 'pull'), slot('q', 'push'), slot('h', 'hang')])];
  const score = (b: EntryLog[], a: EntryLog[], t = templates) =>
    run({ templates: t, sessions: [session(B, b), session(A, a)] })?.progression;
  const pushes = (...reps: number[]) => entry('q', 'push', reps.map((r) => set({ reps: r })));
  const hangs = (...sec: number[]) => entry('h', 'hang', sec.map((s) => set({ sec: s })));

  it('weighted: mehr Gewicht → 1, auch mit weniger Wiederholungen', () => {
    expect(score([pulls(3, 10, 8)], [pulls(3, 12.5, 4)])).toBe(1);
  });
  it('weighted: gleiches Gewicht, mehr Wiederholungen → 1', () => {
    expect(score([pulls(3, 10, 4)], [entry('p', 'pull', [set({ weight: 10, reps: 5 }), set({ weight: 10, reps: 4 }), set({ weight: 10, reps: 4 })])])).toBe(1);
  });
  it('weighted: gleich → 0,5', () => expect(score([pulls(3, 10, 5)], [pulls(3, 10, 5)])).toBe(0.5));
  it('weighted: weniger Gewicht → 0, auch mit mehr Wiederholungen', () => {
    expect(score([pulls(3, 10, 4)], [pulls(3, 7.5, 8)])).toBe(0);
  });
  it('weighted: gleiches Gewicht, weniger Wiederholungen → 0', () => {
    expect(score([pulls(3, 10, 5)], [pulls(3, 10, 4)])).toBe(0);
  });
  it('weighted: Gewichte werden mit Toleranz verglichen', () => {
    const third = entry('p', 'pull', [set({ weight: 0.1, reps: 5 }), set({ weight: 0.2, reps: 5 }), set({ weight: 0.3, reps: 5 })]);
    expect(score([pulls(3, 0.2, 5)], [third])).toBe(0.5);
  });

  it('reps: mehr / gleich / weniger', () => {
    expect(score([pushes(10, 10, 10)], [pushes(11, 10, 10)])).toBe(1);
    expect(score([pushes(10, 10, 10)], [pushes(12, 10, 8)])).toBe(0.5);
    expect(score([pushes(10, 10, 10)], [pushes(10, 10, 9)])).toBe(0);
  });

  it('hold: mehr / gleich / weniger Sekunden', () => {
    expect(score([hangs(30, 30)], [hangs(35, 30)])).toBe(1);
    expect(score([hangs(30, 30)], [hangs(30, 30)])).toBe(0.5);
    expect(score([hangs(30, 30)], [hangs(30, 25)])).toBe(0);
  });

  it('fehlende Werte zählen als 0, nicht erledigte Sätze gar nicht', () => {
    const open = entry('q', 'push', [set({ reps: 10 }), set({ reps: 50 }, false)]);
    expect(score([pushes(10)], [open])).toBe(0.5);
    expect(score([entry('q', 'push', [set({})])], [pushes(1)])).toBe(1);
  });

  it('Mittel über die Slots', () => {
    expect(score([pulls(3, 10, 4), pushes(10), hangs(30)], [pulls(3, 10, 5), pushes(10), hangs(20)])).toBe(0.5);
  });

  it('die beste Leistung der Woche zählt', () => {
    const sessions = [
      session(at(9, 27), [pushes(10)]), session(at(9, 29), [pushes(12)]),
      session(at(10, 3), [pushes(13)]), session(at(10, 5), [pushes(8)]),
    ];
    expect(run({ templates, sessions })?.progression).toBe(1);
  });

  it('freie Slots zählen nicht', () => {
    const free = [template('day', [slot('p', 'pull', 3, false), slot('q', 'push')])];
    expect(score([pulls(3, 10, 8), pushes(10)], [pulls(3, 5, 1), pushes(11)], free)).toBe(1);
    expect(score([pulls(3, 10, 4)], [pulls(3, 10, 5)], [template('day', [slot('p', 'pull', 3, false)])])).toBeNull();
  });

  it('ein Slot nur in einer der beiden Wochen zählt nicht', () => {
    expect(score([pushes(10)], [pulls(3, 10, 5), pushes(10)])).toBe(0.5);
    expect(score([pulls(3, 10, 5), pushes(10)], [pushes(11)])).toBe(1);
    expect(score([pulls(3, 10, 5)], [pushes(11)])).toBeNull();
  });

  it('ein Eintrag ohne erledigten Satz gilt als nicht trainiert', () => {
    const untouched = entry('p', 'pull', [set({ weight: 20, reps: 8 }, false)]);
    expect(score([pulls(3, 10, 5), pushes(10)], [untouched, pushes(10)])).toBe(0.5);
  });

  it('Einträge zählen nach der Slot-ID, nicht nach der Übung', () => {
    const other = entry('elsewhere', 'pull', sets(3, { weight: 30, reps: 8 }));
    expect(score([pulls(3, 10, 5)], [pulls(3, 10, 5), other])).toBe(0.5);
  });
});

describe('momentum: Körpergewicht', () => {
  /** Faktor für eine Änderung um pct % von 80 kg. */
  const factor = (pct: number, goal?: MomentumInput['goal']) =>
    run({ weights: [weigh(B, 80), weigh(A, 80 * (1 + pct / 100))], goal })?.weight;

  it('exportiert die Bereiche und den Abfall', () => {
    expect(WEIGHT_BANDS).toEqual({ lose: [-1, -0.25], gain: [0.1, 0.5], recomp: [-0.3, 0.3] });
    expect(WEIGHT_FALLOFF).toBe(0.5);
  });

  it('Abnehmen: im Bereich, am Rand, im Abfall, darüber hinaus', () => {
    expect(factor(-0.5, 'lose')).toBe(1);
    expect(factor(-1, 'lose')).toBe(1);
    expect(factor(-0.25, 'lose')).toBe(1);
    expect(factor(0, 'lose')).toBeCloseTo(0.5);
    expect(factor(-1.25, 'lose')).toBeCloseTo(0.5);
    expect(factor(0.25, 'lose')).toBeCloseTo(0);
    expect(factor(1, 'lose')).toBe(0);
    expect(factor(-2, 'lose')).toBe(0);
  });

  it('Zunehmen: im Bereich, am Rand, im Abfall, darüber hinaus', () => {
    expect(factor(0.3, 'gain')).toBe(1);
    expect(factor(0.1, 'gain')).toBe(1);
    expect(factor(0.5, 'gain')).toBe(1);
    expect(factor(0, 'gain')).toBeCloseTo(0.8);
    expect(factor(0.75, 'gain')).toBeCloseTo(0.5);
    expect(factor(-0.4, 'gain')).toBeCloseTo(0);
    expect(factor(-1, 'gain')).toBe(0);
    expect(factor(2, 'gain')).toBe(0);
  });

  it('Rekomposition: im Bereich, am Rand, im Abfall, darüber hinaus', () => {
    expect(factor(0, 'recomp')).toBe(1);
    expect(factor(0.3, 'recomp')).toBe(1);
    expect(factor(-0.3, 'recomp')).toBe(1);
    expect(factor(0.55, 'recomp')).toBeCloseTo(0.5);
    expect(factor(-0.4, 'recomp')).toBeCloseTo(0.8);
    expect(factor(1, 'recomp')).toBe(0);
    expect(factor(-1, 'recomp')).toBe(0);
  });

  it('ohne Ziel gilt Rekomposition', () => {
    for (const pct of [0, 0.3, -0.4, 0.55, 1]) expect(factor(pct)).toBe(factor(pct, 'recomp'));
    expect(factor(-0.5)).not.toBe(factor(-0.5, 'lose'));
  });

  it('Wochenwert = Mittel aller Einträge der Woche', () => {
    const weights = [weigh(at(9, 26), 79), weigh(at(10, 1), 81), weigh(at(10, 2), 80.4), weigh(at(10, 8), 80)];
    // 80 → 80,2 = +0,25 %
    expect(run({ weights, goal: 'gain' })?.weight).toBe(1);
    expect(run({ weights, goal: 'lose' })?.weight).toBeCloseTo(0);
  });

  it('braucht einen Eintrag in beiden Wochen', () => {
    expect(run({ weights: [weigh(B, 80)] })).toMatchObject({ weight: null });
    expect(run({ weights: [weigh(at(9, 20), 80), weigh(A, 80)] })).toMatchObject({ weight: null });
    expect(run({ weights: [weigh(B, 80), weigh(at(10, 9), 80)] })).toMatchObject({ weight: null });
  });
});

describe('momentum: Gesamtwert', () => {
  const trained = [session(B, [pulls(3, 10, 5)]), session(A, [pulls(3, 10, 5)])];

  it('Progression zählt 50, Plan 30, Gewicht 20 Prozent', () => {
    const better = [session(B, [pulls(3, 10, 4)]), session(A, [pulls(3, 10, 5)])];
    // Volumen 1, Progression 1, Gewicht 0.
    expect(run({ sessions: better, weights: [weigh(B, 80), weigh(A, 82)] }))
      .toEqual({ value: 80, volume: 1, progression: 1, weight: 0 });
    expect(run({ sessions: better, weights: [weigh(B, 80), weigh(A, 80)] })).toMatchObject({ value: 100, weight: 1 });
  });

  it('ohne Steigerung höchstens 40, auch ohne Gewicht', () => {
    expect(run({ sessions: trained })).toEqual({ value: 40, volume: 1, progression: 0.5, weight: null });
    expect(run({ sessions: trained, weights: [weigh(A, 80)] })).toMatchObject({ value: 40, weight: null });
  });

  it('ohne Progression zählen Volumen und Gewicht 30 zu 20, ohne Deckel', () => {
    const sessions = [session(B, [entry('x', 'squat', sets(3, { reps: 10 }))]), session(A, [pulls(3, 10, 5)])];
    expect(run({ sessions, weights: [weigh(B, 80), weigh(A, 82)] }))
      .toEqual({ value: 60, volume: 1, progression: null, weight: 0 });
  });

  it('nur das Gewicht, kein Training → allein der Gewichtsanteil', () => {
    expect(run({ templates: [], weights: [weigh(B, 80), weigh(A, 80)] })).toMatchObject({ value: 20, volume: 0, progression: 0 });
  });

  it('alle Faktoren null → null', () => {
    const z = () => entry('z', 'plain', sets(3, { reps: 5 }));
    expect(run({ templates: [], sessions: [session(B, [z()]), session(A, [z()])] })).toBeNull();
  });

  it('rundet auf eine ganze Zahl zwischen 0 und 100', () => {
    // Volumen 1/2, Progression 1 → 65/80 = 81,25 → 81
    const templates = [template('pullDay', [slot('p', 'pull')], [1, 4])];
    const m = run({ templates, sessions: [session(B, [pulls(3, 10, 4)]), session(A, [pulls(3, 10, 5)])] });
    expect(m?.volume).toBe(0.5);
    expect(m?.value).toBe(81);
    expect(Number.isInteger(m?.value)).toBe(true);
    expect(run({ sessions: [session(B, [pulls(3, 10, 4)]), session(A, [pulls(3, 10, 5)])], weights: [weigh(B, 80), weigh(A, 80)] })?.value).toBe(100);
    expect(run({ sessions: [session(B, [pulls(3, 10, 4)])], weights: [weigh(B, 80), weigh(A, 90)] })?.value).toBe(0);
  });
});
