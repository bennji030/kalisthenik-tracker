import type { Session, Slot, Template, WeightEntry } from './db';
import { isCardio, isCardioSession } from './cardio';
import { lastDayKeys } from './habits';
import { MUSCLES, type Muscle } from './muscles';
import { WEEKDAYS_LONG, fmtShortDate } from './util';
import { dayKey, dayTs, rollingAverages } from './weight';

/** Sekunden Arbeit pro Satz; die Pause nach dem letzten Satz zählt als Wechselzeit. */
const SET_WORK_SEC = 45;

/** Geschätzte Dauer in Minuten, auf 5 gerundet, mindestens 5; 0 ohne Übungen. */
export function estimateMinutes(slots: Pick<Slot, 'sets' | 'restSec'>[]): number {
  if (!slots.length) return 0;
  const sec = slots.reduce((s, x) => s + x.sets * (SET_WORK_SEC + x.restSec), 0);
  return Math.max(5, Math.round(sec / 60 / 5) * 5);
}

/** Nächster geplanter Trainingstag in den 7 Tagen nach heute. */
export function nextTraining(
  templates: Pick<Template, 'name' | 'weekdays'>[],
  now: number,
): { label: string; names: string[] } | null {
  const today = new Date(now).getDay();
  for (let i = 1; i <= 7; i++) {
    const wd = (today + i) % 7;
    const names = templates.filter((t) => t.weekdays.includes(wd)).map((t) => t.name);
    if (names.length) return { label: i === 1 ? 'Morgen' : WEEKDAYS_LONG[wd], names };
  }
  return null;
}

/** Home-Titel: der Name aus dem Profil; ohne Namen die Begrüßung nach Uhrzeit (Morgen 5–10 Uhr, Tag 11–17 Uhr, sonst Abend). */
export function greeting(now: number, name?: string): string {
  const n = name?.trim();
  if (n) return n;
  const h = new Date(now).getHours();
  return h >= 5 && h < 11 ? 'Guten Morgen' : h >= 11 && h < 18 ? 'Guten Tag' : 'Guten Abend';
}

/** Deutsche Namen der Muskeln aus muscleLoad(), stärkste zuerst; gleich stark in der Reihenfolge von MUSCLES. */
export function muscleNames(load: Partial<Record<Muscle, number>>): string[] {
  return MUSCLES
    .filter((m) => (load[m.id] ?? 0) > 0)
    .sort((a, b) => (load[b.id] ?? 0) - (load[a.id] ?? 0))
    .map((m) => m.label);
}

type OrbTemplate = Pick<Template, 'name' | 'weekdays' | 'order' | 'slots' | 'kind'>;
type OrbSession = Pick<Session, 'id' | 'startedAt' | 'finishedAt' | 'kind'>;

export type OrbAction<T> =
  | { type: 'open'; sessionId: string }
  | { type: 'start'; template: T }
  | { type: 'training' };

export interface OrbContent<T> { word: string; chip: string; action: OrbAction<T> }

/** Wort, Chip und Ziel der Partikel-Kugel auf Home; gleiche Reihenfolge wie die Heute-Karte. */
export function orbContent<T extends OrbTemplate>(templates: T[], sessions: OrbSession[], now: number): OrbContent<T> {
  const active = sessions.find((s) => s.finishedAt == null);
  if (active) return { word: 'Läuft', chip: 'Training fortsetzen ›', action: { type: 'open', sessionId: active.id } };

  const next = nextTraining(templates, now);
  const nextChip = !next ? 'Zum Training ›' : `Nächstes Training ${next.label === 'Morgen' ? 'morgen' : next.label} ›`;
  const today = dayKey(now);
  const doneToday = sessions.filter((s) => s.finishedAt != null && dayKey(s.startedAt) === today);
  if (doneToday.some((s) => !isCardioSession(s))) return { word: 'Erledigt ✓', chip: nextChip, action: { type: 'training' } };

  const wd = new Date(now).getDay();
  const todays = templates.filter((t) => t.weekdays.includes(wd)).sort((a, b) => a.order - b.order);
  const strength = todays.find((t) => !isCardio(t));
  if (strength) {
    const n = strength.slots.length;
    const m = estimateMinutes(strength.slots);
    return {
      word: strength.name,
      chip: `${n === 1 ? '1 Übung' : `${n} Übungen`}${m > 0 ? ` · ca. ${m} min` : ''} ›`,
      action: { type: 'start', template: strength },
    };
  }
  if (todays.length) {
    return { word: 'Cardio', chip: doneToday.length ? 'Cardio erledigt ›' : 'Zum Training ›', action: { type: 'training' } };
  }
  return { word: 'Ruhetag', chip: nextChip, action: { type: 'training' } };
}

/** 7-Tage-Schnitt der letzten 30 Tage; der Schnitt nutzt auch ältere Einträge. */
export function weightTrend(entries: WeightEntry[], now: number): { x: number; y: number; label: string }[] {
  const first = lastDayKeys(now)[0];
  return rollingAverages(entries)
    .filter((p) => p.date >= first)
    .map((p) => ({ x: dayTs(p.date), y: p.avg, label: fmtShortDate(dayTs(p.date)) }));
}
