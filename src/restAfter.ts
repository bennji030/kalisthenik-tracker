interface RestEntry {
  restSec: number;
  restAfterSec?: number;
  sets: { done: boolean }[];
}

/** Pause in Sekunden nach einem abgehakten Satz von Übung `ei` (`done` enthält den Satz schon). */
export function restAfterSet(entries: RestEntry[], ei: number): number {
  if (entries.every((e) => e.sets.every((s) => s.done))) return 0;
  const e = entries[ei];
  let sec = e.restSec;
  if (e.sets.every((s) => s.done) && typeof e.restAfterSec === 'number' && Number.isFinite(e.restAfterSec) && e.restAfterSec >= 0) {
    sec = e.restAfterSec;
  }
  return Number.isFinite(sec) && sec > 0 ? sec : 0;
}
