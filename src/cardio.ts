import { db, getMeta, setMeta, type Session, type Template } from './db';
import { entryNoon } from './entryDay';
import { cardioFitness } from './fitnessWorkout';
import { fmtKg, uid } from './util';
import { dayKey } from './weight';

type Kinded = { kind?: unknown };

export function isCardio(t: Kinded): boolean {
  return t.kind === 'cardio';
}

export function isCardioSession(s: Kinded): boolean {
  return s.kind === 'cardio';
}

/** Krafttage und Krafttrainings: alles ohne kind 'cardio' (auch alte Daten und Backups). */
export function strengthOnly<T extends Kinded>(items: T[]): T[] {
  return items.filter((x) => x.kind !== 'cardio');
}

export function cardioOnly<T extends Kinded>(items: T[]): T[] {
  return items.filter((x) => x.kind === 'cardio');
}

const DISTANCE_MIN = 0.1;
const DISTANCE_MAX = 200;

export function isValidDistance(km: unknown): boolean {
  return typeof km === 'number' && Number.isFinite(km) && km >= DISTANCE_MIN && km <= DISTANCE_MAX;
}

/** Strecke auf 2 Stellen gerundet; undefined, wenn sie danach nicht gültig ist. */
export function cleanDistance(km: number | null): number | undefined {
  if (km == null) return undefined;
  const rounded = Math.round(km * 100) / 100;
  return isValidDistance(rounded) ? rounded : undefined;
}

/** z. B. "5,2 km" */
export function fmtDistance(km: number): string {
  return `${fmtKg(km)} km`;
}

/** Tempo als "5:46 min/km" */
export function fmtPace(minutes: number, km: number): string {
  const sec = Math.round((minutes * 60) / km);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} min/km`;
}

/** Backup-Prüfung: jede Session ohne Strecke oder mit einer gültigen. */
export function isSessionDistanceList(sessions: unknown[]): boolean {
  return sessions.every((s) => {
    const km = (s as { distanceKm?: unknown } | null)?.distanceKm;
    return km === undefined || isValidDistance(km);
  });
}

/** "30 min · 5,2 km · 5:46 min/km · Laufen", "30 min", "Laufen" oder "Erledigt"; ungültige Werte (z. B. aus Backups) werden ignoriert. */
export function cardioSummary(s: { minutes?: unknown; distanceKm?: unknown; note?: unknown }): string {
  const parts: string[] = [];
  const min = typeof s.minutes === 'number' && Number.isFinite(s.minutes) ? Math.round(s.minutes) : 0;
  if (min > 0) parts.push(`${min} min`);
  if (isValidDistance(s.distanceKm)) {
    const km = s.distanceKm as number;
    parts.push(fmtDistance(km));
    if (min > 0) parts.push(fmtPace(min, km));
  }
  if (typeof s.note === 'string' && s.note.trim()) parts.push(s.note.trim());
  return parts.length ? parts.join(' · ') : 'Erledigt';
}

/** Abgehaktes Cardio als abgeschlossene Session; day = anderer Tag (YYYY-MM-DD), sonst jetzt. */
export function cardioSession(
  template: Pick<Template, 'id' | 'name'>,
  day: string | undefined,
  minutes: number | null,
  note: string,
  now: number,
  distanceKm: number | null = null,
): Session {
  const at = day && day !== dayKey(now) ? entryNoon(day) : now;
  const session: Session = {
    id: uid(),
    templateId: template.id,
    templateName: template.name,
    startedAt: at,
    finishedAt: at,
    entries: [],
    kind: 'cardio',
  };
  if (minutes != null && Number.isFinite(minutes) && Math.round(minutes) > 0) session.minutes = Math.round(minutes);
  const km = cleanDistance(distanceKm);
  if (km !== undefined) session.distanceKm = km;
  if (note.trim()) session.note = note.trim();
  return session;
}

export async function logCardio(
  template: Template,
  day: string | undefined,
  minutes: number | null,
  note: string,
  distanceKm: number | null = null,
) {
  const now = Date.now();
  await db.sessions.add(cardioSession(template, day, minutes, note, now, distanceKm));
  // Nur für heute und mit Dauer: ein Workout ohne Dauer oder für einen anderen Tag gibt es in Apple Fitness nicht.
  const today = !day || day === dayKey(now);
  if (today && minutes != null && Number.isFinite(minutes) && Math.round(minutes) > 0) void cardioFitness(minutes, now);
}

/** Storage used by ensureCardioDay(); transaction() must run its callbacks one at a time. */
export interface CardioDayStore {
  transaction(fn: () => Promise<void>): Promise<void>;
  isDone(): Promise<boolean>;
  templates(): Promise<Template[]>;
  add(template: Template): Promise<void>;
  markDone(): Promise<void>;
}

/** Einmalig: legt den Cardio-Tag (Mittwoch) an, falls es noch keinen gibt; danach nie wieder. */
export function ensureCardioDay(store: CardioDayStore): Promise<void> {
  return store.transaction(async () => {
    if (await store.isDone()) return;
    const templates = await store.templates();
    if (!templates.some(isCardio)) {
      const order = templates.length ? Math.max(...templates.map((t) => t.order)) + 1 : 0;
      await store.add({ id: uid(), name: 'Cardio', weekdays: [3], kind: 'cardio', order, slots: [] });
    }
    await store.markDone();
  });
}

export const cardioDayDbStore: CardioDayStore = {
  transaction: (fn) => db.transaction('rw', db.templates, db.meta, fn),
  isDone: async () => (await getMeta('cardioDay', false)) === true,
  templates: () => db.templates.toArray(),
  add: async (t) => { await db.templates.add(t); },
  markDone: () => setMeta('cardioDay', true),
};

export function ensureCardioDayInDb(): Promise<void> {
  return ensureCardioDay(cardioDayDbStore);
}
