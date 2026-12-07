import type { EntryLog, Exercise, ExType, Session, Template, WeightEntry } from './db';
import { isCardioSession, strengthOnly } from './cardio';
import { parseMuscles, type Muscle } from './muscles';
import type { BodyGoal } from './profile';
import { weekStart } from './streak';
import { dayTs } from './weight';

/** Zielbereich der Gewichtsänderung in % pro Woche, Ränder zählen voll. */
export const WEIGHT_BANDS: Record<BodyGoal, readonly [number, number]> = {
  lose: [-1, -0.25],
  gain: [0.1, 0.5],
  recomp: [-0.3, 0.3],
};
/** Außerhalb des Bereichs fällt der Gewichtsfaktor über so viele Prozentpunkte linear auf 0. */
export const WEIGHT_FALLOFF = 0.5;
const EPS = 1e-6;

export interface MomentumInput {
  templates: Template[];
  sessions: Session[];
  exercises: Exercise[];
  weights: WeightEntry[];
  goal?: BodyGoal;
}

/** value = 0–100; die Faktoren liegen bei 0–1, null = ohne Grundlage und nicht mitgezählt. */
export interface Momentum {
  value: number;
  volume: number | null;
  progression: number | null;
  weight: number | null;
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** Montag 00:00 (lokal) weeks Wochen vor from; über setDate, damit Wochen mit Zeitumstellung stimmen. */
function weeksBefore(from: Date, weeks: number): number {
  const d = new Date(from);
  d.setDate(d.getDate() - 7 * weeks);
  return d.getTime();
}

const doneSets = (entry: EntryLog) => entry.sets.filter((s) => s.done);
/** „Etwas hat wehgetan“: das Training wird neutral gewertet. */
const hasPain = (s: Session) => s.pain === true;

function volumeFactor(templates: Template[], weekA: Session[], exercises: Map<string, Exercise>): number | null {
  if (!weekA.length) return 0;
  const musclesOf = (exerciseId: string) => parseMuscles(exercises.get(exerciseId)?.muscles);
  const planned = new Map<Muscle, number>();
  for (const t of templates) {
    for (const slot of t.slots) {
      for (const m of musclesOf(slot.exerciseId)) planned.set(m, (planned.get(m) ?? 0) + slot.sets * t.weekdays.length);
    }
  }
  const done = new Map<Muscle, number>();
  const add = (exerciseId: string, n: number) => {
    for (const m of musclesOf(exerciseId)) done.set(m, (done.get(m) ?? 0) + n);
  };
  for (const s of weekA) {
    // Mit Schmerzen zählen die Slots des Trainingstags mindestens ihre geplanten Sätze.
    const slots = hasPain(s) ? templates.find((t) => t.id === s.templateId)?.slots ?? [] : [];
    for (const slot of slots) {
      const entry = s.entries.find((e) => e.slotId === slot.id);
      add(slot.exerciseId, Math.max(slot.sets, entry ? doneSets(entry).length : 0));
    }
    for (const e of s.entries) {
      if (!slots.some((slot) => slot.id === e.slotId)) add(e.exerciseId, doneSets(e).length);
    }
  }
  const shares = [...planned].filter(([, sets]) => sets > 0).map(([m, sets]) => Math.min(1, (done.get(m) ?? 0) / sets));
  return shares.length ? mean(shares) : null;
}

/** Leistung eines Eintrags aus den erledigten Sätzen; verglichen wird von vorn nach hinten. */
function performance(entry: EntryLog, type: ExType): number[] {
  const sets = doneSets(entry);
  const sum = (pick: (s: EntryLog['sets'][number]) => number | null) => sets.reduce((a, s) => a + (pick(s) ?? 0), 0);
  if (type === 'weighted') return [sum((s) => s.weight) / sets.length, sum((s) => s.reps)];
  return [sum((s) => (type === 'hold' ? s.sec : s.reps))];
}

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (Math.abs(a[i] - b[i]) > EPS) return a[i] - b[i];
  }
  return 0;
}

/** Beste Leistung des Slots in den Sessions einer Woche; null = nicht trainiert. */
function best(week: Session[], slotId: string, type: ExType): number[] | null {
  let top: number[] | null = null;
  for (const s of week) {
    for (const e of s.entries) {
      if (e.slotId !== slotId || !doneSets(e).length) continue;
      const p = performance(e, type);
      if (!top || compare(p, top) > 0) top = p;
    }
  }
  return top;
}

function progressionFactor(templates: Template[], weekA: Session[], weekB: Session[], exercises: Map<string, Exercise>): number | null {
  if (!weekA.length) return 0;
  const scores: number[] = [];
  // Slots aus einem Training mit Schmerzen fallen heraus, auch ohne erledigten Satz.
  const painSlots = new Set([...weekA, ...weekB].filter(hasPain).flatMap((s) => s.entries.map((e) => e.slotId)));
  for (const t of templates) {
    for (const slot of t.slots) {
      const type = exercises.get(slot.exerciseId)?.type;
      if (!slot.progression || !type || painSlots.has(slot.id)) continue;
      const a = best(weekA, slot.id, type);
      const b = best(weekB, slot.id, type);
      if (!a || !b) continue;
      const diff = compare(a, b);
      scores.push(diff > 0 ? 1 : diff < 0 ? 0 : 0.5);
    }
  }
  return scores.length ? mean(scores) : null;
}

function weightFactor(weights: WeightEntry[], startB: number, startA: number, end: number, goal: BodyGoal): number | null {
  const kg = (from: number, to: number) => weights.filter((w) => dayTs(w.date) >= from && dayTs(w.date) < to).map((w) => w.kg);
  const a = kg(startA, end);
  const b = kg(startB, startA);
  if (!a.length || !b.length) return null;
  const change = ((mean(a) - mean(b)) / mean(b)) * 100;
  const [low, high] = WEIGHT_BANDS[goal];
  const distance = Math.max(low - change, change - high, 0);
  return distance <= EPS ? 1 : Math.max(0, 1 - distance / WEIGHT_FALLOFF);
}

/**
 * Momentum 0–100: letzte fertige Woche (Mo–So, lokal) gegen die Woche davor, aus Volumen, Progression und
 * Körpergewicht zu gleichen Teilen. null, solange die Daten nicht vor der letzten fertigen Woche beginnen.
 */
export function momentum(input: MomentumInput, now: number): Momentum | null {
  const w0 = weekStart(now);
  const end = w0.getTime();
  const startA = weeksBefore(w0, 1);
  const startB = weeksBefore(w0, 2);

  const sessions = input.sessions.filter((s) => s.finishedAt != null && !isCardioSession(s));
  const first = Math.min(...sessions.map((s) => s.startedAt), ...input.weights.map((w) => dayTs(w.date)));
  if (!(first < startA)) return null;

  const templates = strengthOnly(input.templates);
  const exercises = new Map(input.exercises.map((e) => [e.id, e]));
  const inWeek = (from: number, to: number) => sessions.filter((s) => s.startedAt >= from && s.startedAt < to);
  const weekA = inWeek(startA, end);
  const weekB = inWeek(startB, startA);

  const volume = volumeFactor(templates, weekA, exercises);
  const progression = progressionFactor(templates, weekA, weekB, exercises);
  const weight = weightFactor(input.weights, startB, startA, end, input.goal ?? 'recomp');
  const factors = [volume, progression, weight].filter((f): f is number => f !== null);
  if (!factors.length) return null;
  return { value: Math.max(0, Math.min(100, Math.round(100 * mean(factors)))), volume, progression, weight };
}
