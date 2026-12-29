import type { Session } from './db';

type Warmup = Pick<Session, 'warmupSec' | 'warmupStartedAt'>;

export function isWarmupRunning(s: Warmup): boolean {
  return s.warmupStartedAt != null;
}

/** Gesamtsekunden: gespeicherte plus der laufende Teil, nie negativ. */
export function warmupElapsed(s: Warmup, now: number): number {
  const running = s.warmupStartedAt != null ? Math.max(0, (now - s.warmupStartedAt) / 1000) : 0;
  return (s.warmupSec ?? 0) + running;
}

export type WarmupDisplay = 'idle' | 'running' | 'stopped';

/** `idle` = nie gestartet; `stopped` auch bei 0 gespeicherten Sekunden. */
export function warmupDisplay(s: Warmup): WarmupDisplay {
  if (isWarmupRunning(s)) return 'running';
  return s.warmupSec != null ? 'stopped' : 'idle';
}

/** Warm-up-Felder eines neuen Trainings: läuft ab Start, außer es wird für einen anderen Tag eingetragen. */
export function newSessionWarmup(startedAt: number, otherDay: boolean): Warmup {
  return otherDay ? {} : { warmupStartedAt: startedAt };
}

export function startWarmup<T extends Warmup>(s: T, now: number): T {
  return isWarmupRunning(s) ? s : { ...s, warmupStartedAt: now };
}

export function stopWarmup<T extends Warmup>(s: T, now: number): T {
  if (!isWarmupRunning(s)) return s;
  const { warmupStartedAt: _started, ...rest } = s;
  return { ...rest, warmupSec: Math.round(warmupElapsed(s, now)) } as unknown as T;
}

/** m:ss, Minuten ohne führende Null. */
export function fmtWarmupClock(sec: number): string {
  const t = Math.max(0, Math.floor(sec));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

export function warmupMinutes(sec: number): number {
  const m = Math.round(sec / 60);
  return sec > 0 ? Math.max(1, m) : m;
}
