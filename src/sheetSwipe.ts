import { touchAxis } from './calendarGesture';

/** Anteil der Sheet-Höhe, ab dem das Loslassen schließt. */
export const SHEET_COMMIT_FRACTION = 0.25;
/** Abwärts-Geschwindigkeit (px/ms), ab der ein Wisch schließt. */
export const SHEET_COMMIT_VELOCITY = 0.5;
/** Mindestweg (px) für den schnellen Wisch. */
export const SHEET_MIN_FLING = 24;

/** true = schließen, false = zurückfedern. dy abwärts positiv, vy in px/ms. */
export function sheetDismiss(dy: number, vy: number, height: number): boolean {
  if (dy <= 0) return false;
  if (dy >= height * SHEET_COMMIT_FRACTION) return true;
  return vy >= SHEET_COMMIT_VELOCITY && dy >= SHEET_MIN_FLING;
}

/** Das Sheet folgt dem Finger nur nach unten, nie über seine Ruhelage. */
export function sheetOffset(dy: number): number {
  return Math.max(0, dy);
}

/**
 * Darf der Zug beginnen? Kopf (Griff, Titel) immer, Inhalt nur ganz oben
 * gescrollt und bei überwiegend senkrechter Bewegung nach unten.
 */
export function sheetDragStart(fromHeader: boolean, scrollTop: number, dx: number, dy: number): boolean {
  const axis = touchAxis(dx, dy);
  if (axis !== 'y' || dy <= 0) return false;
  return fromHeader || scrollTop <= 0;
}
