// Count-up of the Essen gauge, pure: eased progress and rounded value over elapsed time.
export const COUNT_UP_MS = 750;

export const easeOut = (p: number) => 1 - Math.pow(1 - p, 3);

export function countUpProgress(elapsedMs: number, durationMs = COUNT_UP_MS): number {
  if (!(durationMs > 0) || elapsedMs >= durationMs) return 1;
  if (!(elapsedMs > 0)) return 0;
  return easeOut(elapsedMs / durationMs);
}

export function countUpValue(target: number, elapsedMs: number, durationMs = COUNT_UP_MS): number {
  const p = countUpProgress(elapsedMs, durationMs);
  return p >= 1 ? target : Math.round(target * p);
}
