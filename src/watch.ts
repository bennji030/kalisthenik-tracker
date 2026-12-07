// Zustand für die Apple-Watch-App (native/ios-src/watch/), rein: was die Uhr während des Trainings anzeigt.
import type { ExType, SetLog } from './db';
import { nextInOrder } from './slotGroups';
import { fmtAddedKg } from './util';

export interface WatchState {
  templateName: string;
  /** null = alle Sätze erledigt */
  exercise: string | null;
  /** „Satz 2/4“; leer ohne Übung */
  set: string;
  /** „6 × +10 kg“, „8 Wdh.“, „30 s“; leer, wenn unbekannt */
  target: string;
  startedAt: number;
  /** ms, nur solange eine Pause läuft */
  restEndsAt: number | null;
}

export interface WatchEntry {
  name: string | undefined;
  type: ExType | undefined;
  groupId?: string;
  sets: SetLog[];
}

export interface WatchInput {
  templateName: string;
  startedAt: number;
  entries: WatchEntry[];
  /** Übung des zuletzt abgehakten Satzes */
  focus: number;
  restEndAt: number | null;
  now: number;
}

function target(s: SetLog, type: ExType | undefined): string {
  if (type === 'hold') return s.sec != null ? `${s.sec} s` : '';
  if (type !== 'weighted' && type !== 'reps') return '';
  if (s.reps == null) return '';
  return type === 'weighted' && s.weight ? `${s.reps} × ${fmtAddedKg(s.weight)}` : `${s.reps} Wdh.`;
}

/** Aktueller Satz nach derselben Regel wie nextSet() in native.ts (Übungen ohne Namen zählen nicht, Gruppen in Rundenfolge). */
export function watchState({ templateName, startedAt, entries, focus, restEndAt, now }: WatchInput): WatchState {
  const next = nextInOrder(entries.map((e) => (e.name ? e : { ...e, sets: [] })), focus);
  const entry = next && entries[next.ei];
  return {
    templateName,
    exercise: entry ? entry.name! : null,
    set: entry ? `Satz ${next.si + 1}/${entry.sets.length}` : '',
    target: entry ? target(entry.sets[next.si], entry.type) : '',
    startedAt,
    restEndsAt: restEndAt != null && restEndAt > now ? restEndAt : null,
  };
}
