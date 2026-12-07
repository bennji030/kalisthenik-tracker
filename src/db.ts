import Dexie, { type Table } from 'dexie';
import { roundKg } from './weight';
import { mergeDay, nextManual, type DayField, type DayPatch } from './dayValues';
import type { Muscle } from './muscles';

/** weighted = Wdh. + Zusatzgewicht, reps = nur Wdh., hold = Haltezeit in Sekunden */
export type ExType = 'weighted' | 'reps' | 'hold';

export interface Exercise {
  id: string;
  name: string;
  type: ExType;
  muscles?: Muscle[]; // Muskelgruppen für die Körper-Grafik auf Home
}

/** Eine Übung innerhalb eines Trainingstags, mit eigenen Zielen. */
export interface Slot {
  id: string;
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  increment: number; // kg pro Steigerung
  startWeight: number; // kg beim allerersten Mal
  restSec: number;
  restAfterSec?: number; // Pause nach dem Satz, der die Übung abschließt, in ganzen Sekunden; fehlt = Satzpause
  progression: boolean; // false = frei (z. B. Skill-Training)
  targetSec?: number; // Zielzeit pro Satz in ganzen Sekunden, nur Halteübungen; fehlt = frei
  groupId?: string; // Supersatz/Zirkel: nebeneinander stehende Slots mit derselben id bilden eine Gruppe
  groupRestSec?: number; // Pause nach der Runde in ganzen Sekunden, bei allen Slots der Gruppe gleich
}

export interface Template {
  id: string;
  name: string;
  weekdays: number[]; // 0 = So, 1 = Mo, ...
  order: number;
  slots: Slot[];
  kind?: 'cardio'; // fehlt = Krafttag; Cardio-Tage haben slots: []
}

export interface SetLog {
  targetReps: number | null;
  targetWeight: number | null;
  targetSec: number | null;
  reps: number | null;
  weight: number | null;
  sec: number | null;
  done: boolean;
}

export type SuggestKind = 'first' | 'up-reps' | 'up-weight' | 'repeat' | 'deload' | 'maxed' | 'free' | 'target';

export interface EntryLog {
  slotId: string;
  exerciseId: string;
  restSec: number;
  restAfterSec?: number; // aus dem Slot übernommen, siehe Slot
  groupId?: string; // aus dem Slot übernommen, siehe Slot
  groupRestSec?: number; // aus dem Slot übernommen, siehe Slot
  sets: SetLog[];
  kind: SuggestKind;
  label: string;
  lastSummary: string | null;
}

export interface Session {
  id: string;
  templateId: string;
  templateName: string;
  startedAt: number;
  finishedAt: number | null;
  entries: EntryLog[];
  kind?: 'cardio'; // Cardio abgehakt: entries leer, finishedAt sofort gesetzt
  minutes?: number;
  distanceKm?: number; // Cardio-Strecke in km, 0,1–200, auf 2 Stellen gerundet
  note?: string;
  warmupSec?: number; // Warm-up-Stoppuhr: bisher gelaufene Sekunden
  warmupStartedAt?: number; // ms-Zeitpunkt, solange die Stoppuhr läuft
  pain?: true; // beim Speichern „Etwas hat wehgetan“ abgehakt; Momentum wertet das Training neutral
}

/** Körpergewicht, ein Eintrag pro lokalem Kalendertag (YYYY-MM-DD). */
export interface WeightEntry {
  date: string;
  kg: number;
}

/** Schritte, Kalorien, Protein, Kohlenhydrate und Fett, ein Eintrag pro lokalem Kalendertag (YYYY-MM-DD). */
export interface DayValues {
  date: string;
  steps?: number;
  kcal?: number;
  proteinG?: number;
  carbsG?: number; // Gramm
  fatG?: number; // Gramm
  burnedKcal?: number; // verbraucht (Aktiv- + Ruheenergie), nur aus Apple Health
  source: 'manual' | 'health';
  updatedAt: number; // ms
  manual?: DayField[]; // von Hand gesetzte Felder; Health überschreibt sie nicht
}

/** Ein Supplement mit fester Menge; pausiert (active: false) erscheint es nicht im Essen-Tab. */
export interface Supplement {
  id: string;
  name: string;
  unit: 'g' | 'Kapseln';
  amount: number; // ganze Zahl 1–100
  active: boolean;
  order: number;
}

/** Ein abgehaktes Supplement; höchstens ein Eintrag pro Supplement und lokalem Kalendertag. */
export interface SupplementLog {
  supplementId: string;
  date: string; // YYYY-MM-DD
  takenAt: number; // ms, Zeitpunkt des Abhakens
}

export interface Meta {
  key: string;
  value: unknown;
}

class KalisthenikDB extends Dexie {
  exercises!: Table<Exercise, string>;
  templates!: Table<Template, string>;
  sessions!: Table<Session, string>;
  meta!: Table<Meta, string>;
  weights!: Table<WeightEntry, string>;
  days!: Table<DayValues, string>;
  supplements!: Table<Supplement, string>;
  supplementLogs!: Table<SupplementLog, [string, string]>;

  constructor() {
    super('kalisthenik');
    this.version(1).stores({
      exercises: 'id, name',
      templates: 'id, order',
      sessions: 'id, templateId, startedAt, finishedAt',
      meta: 'key',
    });
    this.version(2).stores({ weights: 'date' });
    this.version(3).stores({ days: 'date' });
    this.version(4).stores({ supplements: 'id, order', supplementLogs: '[supplementId+date], supplementId, date' });
  }
}

export const db = new KalisthenikDB();

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const m = await db.meta.get(key);
  return m ? (m.value as T) : fallback;
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value });
}

/** Speichert das Gewicht für einen Tag; ein vorhandener Eintrag wird überschrieben. */
export async function saveWeight(date: string, kg: number) {
  await db.weights.put({ date, kg: roundKg(kg) });
}

/** Trägt Werte für einen Tag ein; nicht angegebene Felder bleiben erhalten. */
export async function saveDay(date: string, patch: DayPatch) {
  await db.transaction('rw', db.days, async () => {
    const existing = await db.days.get(date);
    const next = mergeDay(existing, date, patch, Date.now());
    // Immer eine Liste schreiben, auch leer: ohne Liste gälte die Zeile als komplett manuell.
    await db.days.put({ ...next, manual: nextManual(existing, next) });
  });
}
