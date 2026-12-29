import type { EntryLog, ExType, Slot, SuggestKind } from './db';
import { fmtKg } from './util';

export interface Suggestion {
  kind: SuggestKind;
  weight: number | null;
  reps: (number | null)[];
  sec: (number | null)[];
  label: string;
}

const EPS = 1e-9;

/** Wurde jedes Satz-Ziel erreicht (Wdh. und Gewicht, bei Halteübungen die Zielzeit)? */
export function entrySucceeded(e: EntryLog): boolean {
  const withTarget = e.sets.filter((s) => s.targetReps != null || s.targetSec != null);
  if (!withTarget.length) return false;
  return withTarget.every(
    (s) =>
      s.done &&
      (s.targetReps == null || ((s.reps ?? 0) >= s.targetReps && (s.weight ?? 0) >= (s.targetWeight ?? 0) - EPS)) &&
      (s.targetSec == null || (s.sec ?? 0) >= s.targetSec),
  );
}

/** Gewicht, mit dem die meisten Sätze gemacht wurden, bei Gleichstand das schwerere; ohne erledigten Satz mit Gewicht null. */
export function workingWeight(e: EntryLog): number | null {
  const counts = new Map<number, number>();
  for (const s of e.sets) {
    if (s.done && s.weight != null) counts.set(s.weight, (counts.get(s.weight) ?? 0) + 1);
  }
  let best: number | null = null;
  for (const [w, c] of counts) {
    const bestCount = best == null ? 0 : counts.get(best)!;
    if (best == null || c > bestCount || (c === bestCount && w > best)) best = w;
  }
  return best;
}

/** Basisgewicht eines bewerteten Eintrags: Arbeitsgewicht, aber nie unter dem Ziel. */
function baseWeight(e: EntryLog, slot: Slot): number {
  const working = workingWeight(e);
  const target = e.sets[0]?.targetWeight ?? null;
  if (working != null && target != null) return Math.max(working, target);
  return working ?? target ?? slot.startWeight;
}

/** Wurde mit mehr Gewicht trainiert als vorgegeben? */
function isRaised(e: EntryLog): boolean {
  const working = workingWeight(e);
  const target = e.sets[0]?.targetWeight ?? null;
  return working != null && target != null && working > target + EPS;
}

function roundTo(x: number, step: number): number {
  const r = step > 0 ? Math.round(x / step) * step : x;
  return Math.round(r * 100) / 100;
}

/**
 * Doppelte Progression, Wiederholung für Wiederholung:
 *  4,4,4,4 → 5,4,4,4 → 5,5,4,4 → … → 5,5,5,5 → 6,5,5,5 → … → 6,6,6,6 → +Gewicht, zurück auf 4,4,4,4.
 *  Nicht geschafft → gleiches Ziel. 3× in Folge auf demselben Gewicht nicht geschafft → −10 %.
 *
 * Mit Zusatzgewicht zählt immer das Basisgewicht (`baseWeight()`): das Gewicht der meisten Sätze, nie unter dem Ziel.
 *  Selbst erhöht und nicht geschafft → das neue Gewicht bleibt, Ziel sind die Wdh. von diesem Tag.
 *  Fehlversuche und −10 % rechnen mit dem Basisgewicht; eine Erhöhung direkt nach −10 % beginnt neu zu zählen.
 *
 * @param history Einträge dieser Übung (dieses Trainingstags), neuester zuerst, nur abgeschlossene Trainings.
 */
export function suggest(slot: Slot, type: ExType, history: EntryLog[]): Suggestion {
  const n = slot.sets;
  const fill = <T,>(v: T): T[] => Array.from({ length: n }, () => v);
  const weighted = type === 'weighted';
  const last = history[0];

  // Halteübung mit Zielzeit: festes Ziel pro Satz, keine automatische Steigerung.
  if (type === 'hold' && slot.targetSec != null && slot.targetSec >= 1) {
    return {
      kind: 'target',
      weight: null,
      reps: fill(null),
      sec: fill(slot.targetSec),
      label: `Zielzeit ${slot.targetSec} s pro Satz`,
    };
  }

  // Freie Übungen (Skills, Haltezeiten): Werte vom letzten Mal vorschlagen, nichts bewerten.
  if (type === 'hold' || !slot.progression) {
    if (!last) {
      return {
        kind: 'free',
        weight: weighted ? slot.startWeight : null,
        reps: fill(type === 'hold' ? null : slot.repMin),
        sec: fill(null),
        label: 'Frei – trag ein, was du machst',
      };
    }
    const done = last.sets.filter((s) => s.done);
    const src = done.length ? done : last.sets;
    const pick = (i: number) => src[Math.min(i, src.length - 1)];
    return {
      kind: 'free',
      weight: weighted ? (pick(0)?.weight ?? slot.startWeight) : null,
      reps: Array.from({ length: n }, (_, i) => pick(i)?.reps ?? null),
      sec: Array.from({ length: n }, (_, i) => pick(i)?.sec ?? null),
      label: 'Frei – Werte vom letzten Mal',
    };
  }

  // Letztes Mal frei eingetragen (z. B. im Training hinzugefügt): wie ein erstes Mal, mit dem Gewicht von damals.
  if (last && !last.sets.some((s) => s.targetReps != null)) {
    return {
      kind: 'first',
      weight: weighted ? (workingWeight(last) ?? slot.startWeight) : null,
      reps: fill(slot.repMin),
      sec: fill(null),
      label: weighted ? 'Erstes Mal – Gewicht prüfen und anpassen' : 'Erstes Mal – Startwerte',
    };
  }

  if (!last) {
    return {
      kind: 'first',
      weight: weighted ? slot.startWeight : null,
      reps: fill(slot.repMin),
      sec: fill(null),
      label: weighted ? 'Erstes Mal – Gewicht prüfen und anpassen' : 'Erstes Mal – Startwerte',
    };
  }

  const baseW = weighted ? baseWeight(last, slot) : null;

  if (entrySucceeded(last)) {
    const reps = Array.from({ length: n }, (_, i) => {
      const s = last.sets[i];
      if (!s) return slot.repMin;
      return Math.min(slot.repMax, Math.max(s.targetReps ?? 0, s.reps ?? 0, slot.repMin));
    });

    if (reps.every((r) => r >= slot.repMax)) {
      if (weighted) {
        const w = Math.round(((baseW ?? 0) + slot.increment) * 100) / 100;
        return {
          kind: 'up-weight',
          weight: w,
          reps: fill(slot.repMin),
          sec: fill(null),
          label: `Alles geschafft → +${fmtKg(slot.increment)} kg, zurück auf ${slot.repMin} Wdh.`,
        };
      }
      return {
        kind: 'maxed',
        weight: null,
        reps,
        sec: fill(null),
        label: 'Obergrenze erreicht – schwerere Variante oder Gewicht dazu',
      };
    }

    // +1 beim ersten Satz mit den wenigsten Wdh. → 5,4,4,4 → 5,5,4,4 → 5,5,5,4 …
    const min = Math.min(...reps);
    const idx = reps.indexOf(min);
    reps[idx]++;
    return { kind: 'up-reps', weight: baseW, reps, sec: fill(null), label: `+1 Wdh. in Satz ${idx + 1}` };
  }

  // Nicht geschafft: Fehlversuche in Folge auf demselben Basisgewicht zählen.
  let fails = 0;
  for (const e of history) {
    if (entrySucceeded(e)) break;
    if (baseW != null) {
      // Frei eingetragene Trainings sind keine Fehlversuche.
      if (!e.sets.some((s) => s.targetReps != null)) break;
      if (Math.abs(baseWeight(e, slot) - baseW) > EPS) break;
    }
    fails++;
    // Nach −10 % selbst wieder erhöht: ältere Fehlversuche zählen nicht mehr.
    if (weighted && e.kind === 'deload' && isRaised(e)) break;
  }

  if (weighted && fails >= 3) {
    const w = Math.max(0, roundTo((baseW ?? 0) * 0.9, slot.increment));
    return {
      kind: 'deload',
      weight: w,
      reps: fill(slot.repMin),
      sec: fill(null),
      label: `3× in Folge nicht geschafft → ${fmtKg(w)} kg (≈ −10 %), neu aufbauen`,
    };
  }

  if (weighted && isRaised(last)) {
    return {
      kind: 'repeat',
      weight: baseW,
      reps: Array.from({ length: n }, (_, i) => {
        const s = last.sets[i];
        return s?.done ? Math.min(slot.repMax, Math.max(slot.repMin, s.reps ?? 0)) : slot.repMin;
      }),
      sec: fill(null),
      label: `Gewicht erhöht – weiter mit ${fmtKg(baseW)} kg`,
    };
  }

  return {
    kind: 'repeat',
    weight: baseW,
    reps: Array.from({ length: n }, (_, i) => last.sets[i]?.targetReps ?? slot.repMin),
    sec: fill(null),
    label: fails >= 2 ? `Gleiches Ziel, ${fails + 1}. Versuch` : 'Letztes Mal knapp verpasst – gleiches Ziel',
  };
}
