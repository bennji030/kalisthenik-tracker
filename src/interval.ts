export interface IntervalConfig {
  rounds: number;
  workSec: number;
  restSec: number;
}

export const DEFAULT_INTERVAL: IntervalConfig = { rounds: 8, workSec: 40, restSec: 20 };
export const COUNTDOWN_MS = 3000;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const snap5 = (n: number, min: number) => clamp(Math.round(n / 5) * 5, min, 600);

/** Werte in die erlaubten Grenzen: Runden 1–99, Belastung 5–600 s, Pause 0–600 s (5er-Schritte). */
export function clampInterval(c: IntervalConfig): IntervalConfig {
  return {
    rounds: clamp(Math.round(c.rounds), 1, 99),
    workSec: snap5(c.workSec, 5),
    restSec: snap5(c.restSec, 0),
  };
}

/** Meta `interval`: ungültige oder fehlende Felder fallen auf den Default zurück. */
export function parseIntervalConfig(value: unknown): IntervalConfig {
  const v = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const num = (x: unknown, def: number) => (typeof x === 'number' && Number.isFinite(x) ? x : def);
  return clampInterval({
    rounds: num(v.rounds, DEFAULT_INTERVAL.rounds),
    workSec: num(v.workSec, DEFAULT_INTERVAL.workSec),
    restSec: num(v.restSec, DEFAULT_INTERVAL.restSec),
  });
}

export interface IntervalClock {
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
}

export const startClock = (now: number): IntervalClock => ({ startedAt: now, pausedAt: null, pausedMs: 0 });

export function pauseClock(clock: IntervalClock, now: number): IntervalClock {
  return clock.pausedAt == null ? { ...clock, pausedAt: now } : clock;
}

export function resumeClock(clock: IntervalClock, now: number): IntervalClock {
  return clock.pausedAt == null ? clock : { ...clock, pausedAt: null, pausedMs: clock.pausedMs + (now - clock.pausedAt) };
}

/** Laufzeit ohne Pausen; im pausierten Zustand bleibt sie stehen. */
export function elapsedMs(clock: IntervalClock, now: number): number {
  const end = clock.pausedAt ?? now;
  return Math.max(0, end - clock.startedAt - clock.pausedMs);
}

export function totalMs(c: IntervalConfig): number {
  return (c.rounds * c.workSec + (c.rounds - 1) * c.restSec) * 1000;
}

export interface IntervalState {
  phase: 'countdown' | 'work' | 'rest' | 'done';
  round: number;
  leftSec: number;
  phaseSec: number;
  progress: number;
}

/** Phase zur gelaufenen Zeit: 3 s Countdown, je Runde Belastung + Pause, nach der letzten Runde keine Pause. */
export function intervalState(c: IntervalConfig, elapsed: number): IntervalState {
  const e = Math.max(0, elapsed);
  const phased = (phase: 'countdown' | 'work' | 'rest', round: number, spanMs: number, inMs: number): IntervalState => ({
    phase,
    round,
    leftSec: Math.ceil((spanMs - inMs) / 1000),
    phaseSec: spanMs / 1000,
    progress: Math.min(1, inMs / spanMs),
  });
  if (e < COUNTDOWN_MS) return phased('countdown', 1, COUNTDOWN_MS, e);
  const t = e - COUNTDOWN_MS;
  if (t >= totalMs(c)) return { phase: 'done', round: c.rounds, leftSec: 0, phaseSec: 0, progress: 1 };
  const workMs = c.workSec * 1000;
  const cycle = workMs + c.restSec * 1000;
  const r = Math.floor(t / cycle);
  const within = t - r * cycle;
  return within < workMs ? phased('work', r + 1, workMs, within) : phased('rest', r + 1, c.restSec * 1000, within - workMs);
}

/** Gelaufene Zeit ohne Countdown, auf die Gesamtdauer begrenzt, in gerundeten Minuten. */
export function runMinutes(c: IntervalConfig, elapsed: number): number {
  return Math.round(clamp(elapsed - COUNTDOWN_MS, 0, totalMs(c)) / 60000);
}

export const intervalNote = (c: IntervalConfig): string => `Intervall ${c.rounds} × ${c.workSec}/${c.restSec} s`;
