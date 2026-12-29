import type { EntryLog, Exercise, ExType, Session, SetLog, Slot, Template, WeightEntry } from './db';
import { isCardioSession, strengthOnly } from './cardio';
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
/** Anteile der drei Teile am Gesamtwert; fehlt einer, teilen sich die übrigen das Gewicht im selben Verhältnis. */
export const MOMENTUM_SHARES = { progression: 50, volume: 30, weight: 20 } as const;
/** Höchstwert, solange sich keine vergleichbare Übung verbessert hat. */
export const STALLED_MAX = 40;
const EPS = 1e-6;

export interface MomentumInput {
  templates: Template[];
  sessions: Session[];
  exercises: Exercise[];
  weights: WeightEntry[];
  goal?: BodyGoal;
}

/** value = 0–100; die Faktoren liegen bei 0–1, null = ohne Grundlage und nicht mitgezählt. volume = Plan erfüllt. */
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

/** Plan erfüllt: Mittel über die Slots; Sätze über dem Plan bringen nichts und gleichen nichts aus. */
function volumeFactor(templates: Template[], weekA: Session[], exercises: Map<string, Exercise>): number | null {
  if (!weekA.length) return 0;
  const shares: number[] = [];
  for (const t of templates) {
    for (const slot of t.slots) {
      const planned = slot.sets * t.weekdays.length;
      // Gelöschte Übungen kommen in keinem Training mehr vor.
      if (planned <= 0 || !exercises.has(slot.exerciseId)) continue;
      let done = 0;
      for (const s of weekA) {
        // Mit Schmerzen gelten die Slots des Trainingstags als voll erfüllt.
        if (hasPain(s) && s.templateId === t.id) {
          done += slot.sets;
          continue;
        }
        const entry = s.entries.find((e) => e.slotId === slot.id);
        if (entry) done += Math.min(slot.sets, doneSets(entry).length);
      }
      shares.push(Math.min(1, done / planned));
    }
  }
  return shares.length ? mean(shares) : null;
}

const sum = (values: (number | null)[]) => values.reduce<number>((a, v) => a + (v ?? 0), 0);
const sign = (diff: number) => (Math.abs(diff) > EPS ? diff : 0);

/**
 * Vergleicht zwei Leistungen (gezählte Sätze): > 0, wenn a besser ist. Das Gewicht wird über gleich viele Sätze
 * verglichen, damit weggelassene leichtere Sätze nicht als Steigerung gelten.
 */
function compare(a: SetLog[], b: SetLog[], type: ExType): number {
  if (type === 'hold') return sign(sum(a.map((s) => s.sec)) - sum(b.map((s) => s.sec)));
  if (type === 'weighted') {
    const n = Math.min(a.length, b.length);
    const kg = (sets: SetLog[]) => sum(sets.slice(0, n).map((s) => s.weight)) / n;
    const diff = sign(kg(a) - kg(b));
    if (diff !== 0) return diff;
  }
  return sign(sum(a.map((s) => s.reps)) - sum(b.map((s) => s.reps)));
}

/** Beste Leistung des Slots in einer Woche: die ersten geplanten, erledigten Sätze; null = nicht trainiert. */
function best(week: Session[], slot: Slot, type: ExType): SetLog[] | null {
  let top: SetLog[] | null = null;
  for (const s of week) {
    for (const e of s.entries) {
      if (e.slotId !== slot.id || !doneSets(e).length) continue;
      const p = doneSets(e).slice(0, slot.sets);
      if (!top || compare(p, top, type) > 0) top = p;
    }
  }
  return top;
}

/** Je vergleichbarem Slot 1 = besser, 0,5 = gleich, 0 = schlechter als in der Woche davor. */
function progressionScores(templates: Template[], weekA: Session[], weekB: Session[], exercises: Map<string, Exercise>): number[] {
  if (!weekA.length) return [0];
  const scores: number[] = [];
  // Slots aus einem Training mit Schmerzen fallen heraus, auch ohne erledigten Satz.
  const painSlots = new Set([...weekA, ...weekB].filter(hasPain).flatMap((s) => s.entries.map((e) => e.slotId)));
  for (const t of templates) {
    for (const slot of t.slots) {
      const type = exercises.get(slot.exerciseId)?.type;
      if (!slot.progression || slot.sets <= 0 || !type || painSlots.has(slot.id)) continue;
      const a = best(weekA, slot, type);
      const b = best(weekB, slot, type);
      if (!a || !b) continue;
      const diff = compare(a, b, type);
      scores.push(diff > 0 ? 1 : diff < 0 ? 0 : 0.5);
    }
  }
  return scores;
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
 * Momentum 0–100: letzte fertige Woche (Mo–So, lokal) gegen die Woche davor, aus Progression (50 %), erfülltem Plan
 * (30 %) und Körpergewicht (20 %). Hat sich keine vergleichbare Übung verbessert, höchstens STALLED_MAX.
 * null, solange die Daten nicht vor der letzten fertigen Woche beginnen.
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
  const scores = progressionScores(templates, weekA, weekB, exercises);
  const progression = scores.length ? mean(scores) : null;
  const weight = weightFactor(input.weights, startB, startA, end, input.goal ?? 'recomp');

  const parts = [
    { share: MOMENTUM_SHARES.progression, factor: progression },
    { share: MOMENTUM_SHARES.volume, factor: volume },
    { share: MOMENTUM_SHARES.weight, factor: weight },
  ].filter((p): p is { share: 50 | 30 | 20; factor: number } => p.factor !== null);
  if (!parts.length) return null;
  const total = parts.reduce((sum, p) => sum + p.share, 0);
  const raw = Math.round((100 * parts.reduce((sum, p) => sum + p.share * p.factor, 0)) / total + EPS);
  const stalled = scores.length > 0 && !scores.includes(1);
  return { value: Math.max(0, Math.min(stalled ? STALLED_MAX : 100, raw)), volume, progression, weight };
}
