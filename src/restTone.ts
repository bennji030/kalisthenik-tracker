/** Ein Pausenton, der mehr als 2 s nach dem Ende käme, wird nicht mehr gespielt. */
export const REST_TONE_GRACE_MS = 2000;

export function restToneDue(endAt: number, now: number): boolean {
  const late = now - endAt;
  return late >= 0 && late <= REST_TONE_GRACE_MS;
}
