import { COUNTDOWN_MS } from './interval';

/** Dauer eines Halte-Satzes: Zielzeit, sonst die Sekunden im Feld; null = hochzählen ohne Ende. */
export function holdDuration(set: { targetSec: number | null; sec: number | null }): number | null {
  if (set.targetSec != null && set.targetSec >= 1) return set.targetSec;
  if (set.sec != null && set.sec >= 1) return set.sec;
  return null;
}

export interface HoldState {
  phase: 'countdown' | 'hold' | 'done';
  shownSec: number;
}

/** Phase und angezeigte Sekunden: 3 s Countdown, dann von der Dauer herunter oder ohne Dauer hoch. */
export function holdState(duration: number | null, elapsed: number): HoldState {
  if (elapsed < COUNTDOWN_MS) return { phase: 'countdown', shownSec: Math.ceil((COUNTDOWN_MS - Math.max(0, elapsed)) / 1000) };
  const t = elapsed - COUNTDOWN_MS;
  if (duration == null) return { phase: 'hold', shownSec: Math.floor(t / 1000) };
  const left = Math.ceil((duration * 1000 - t) / 1000);
  return left > 0 ? { phase: 'hold', shownSec: left } : { phase: 'done', shownSec: 0 };
}

/** Ganze gehaltene Sekunden, höchstens die Dauer; null = noch nichts gehalten, das Feld bleibt. */
export function heldSec(duration: number | null, elapsed: number): number | null {
  const t = (elapsed - COUNTDOWN_MS) / 1000;
  const sec = Math.floor(duration == null ? t : Math.min(t, duration));
  return sec >= 1 ? sec : null;
}
