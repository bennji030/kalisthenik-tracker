import type { EntryLog, ExType, SetLog } from './db';
import { entrySucceeded } from './progression';
import { fmtKg } from './util';

type SetValues = Pick<SetLog, 'reps' | 'weight' | 'sec'>;

/** Eine kompakte Zeile für erledigte Sätze: "8 · 8 · 7 × 10 kg". */
export function setLine(sets: SetValues[], type: ExType): string {
  if (!sets.length) return '–';
  if (type === 'hold') return `${sets.map((s) => s.sec ?? 0).join(' · ')} s`;
  const reps = sets.map((s) => s.reps ?? 0);
  if (type === 'reps') return reps.join(' · ');
  const weights = sets.map((s) => s.weight ?? 0);
  if (weights.every((w) => w === weights[0])) {
    return weights[0] ? `${reps.join(' · ')} × ${fmtKg(weights[0])} kg` : reps.join(' · ');
  }
  return reps.map((r, i) => (weights[i] ? `${r} × ${fmtKg(weights[i])} kg` : String(r))).join(' · ');
}

/** Text eines einzelnen Satzes für die Detailseite. */
export function setText(set: SetValues, type: ExType): string {
  const reps = set.reps ?? 0;
  const weight = set.weight ?? 0;
  const sec = set.sec ?? 0;
  if (type === 'hold') return reps > 0 ? `${sec} s · ${reps} Wdh.` : `${sec} s`;
  if (type === 'weighted' && weight) return `${reps} Wdh. · ${fmtKg(weight)} kg`;
  return `${reps} Wdh.`;
}

export type EntryStatus = 'ok' | 'missed' | 'free';

export function entryStatus(entry: EntryLog): EntryStatus {
  if (entry.kind === 'free') return 'free';
  return entrySucceeded(entry) ? 'ok' : 'missed';
}

export const STATUS_TEXT: Record<EntryStatus, string> = { ok: 'Ziel erreicht', missed: 'Ziel nicht erreicht', free: 'frei' };
