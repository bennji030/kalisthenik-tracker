/** Partikel-Kugel auf Home anfassen: reine Rechnungen ohne DOM und Canvas. */

/** Ab dieser Strecke (px) ist eine Berührung ein Ziehen und kein Tippen mehr. */
export const TAP_SLOP = 10;
/** Reichweite und größter Schub des Fingers, als Anteil der Kugelbreite: auf dem Handy (Kugel 143 px) reicht der Finger gut 85 px weit und schiebt bis zu 43 px. Schub höchstens die halbe Reichweite, sonst stauen sich die Partikel zu einem harten Rand; Reichweite höchstens 0,8, sonst wandert die ganze Kugel. */
export const PUSH_RADIUS = 0.6;
export const PUSH_STRENGTH = 0.3;
/** Längster Zeitschritt der Feder: nach einer Pause springt nichts. */
export const MAX_DT_MS = 32;

const STIFFNESS = 0.00025;
const DAMPING = 0.024;

export function isDrag(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > TAP_SLOP;
}

/** Schub eines Partikels bei (px, py) weg vom Finger bei (fx, fy): am Finger strength, am Rand von radius weich 0; schreibt in out. */
export function repel(
  px: number, py: number, fx: number, fy: number, radius: number, strength: number, out: { x: number; y: number },
): { x: number; y: number } {
  const dx = px - fx;
  const dy = py - fy;
  const d = Math.hypot(dx, dy);
  if (d >= radius) {
    out.x = 0;
    out.y = 0;
  } else if (d < 0.5) {
    // Genau unter dem Finger gibt es keine Richtung: fest nach oben.
    out.x = 0;
    out.y = -strength;
  } else {
    const m = (strength * (1 - d / radius) ** 2) / d;
    out.x = dx * m;
    out.y = dy * m;
  }
  return out;
}

/** Ein Schritt einer gedämpften Feder auf einer Achse Richtung target; schreibt in out. */
export function springStep(
  pos: number, vel: number, target: number, dtMs: number, out: { pos: number; vel: number },
): { pos: number; vel: number } {
  const dt = Math.max(0, Math.min(MAX_DT_MS, dtMs));
  const v = vel + (STIFFNESS * (target - pos) - DAMPING * vel) * dt;
  out.vel = v;
  out.pos = pos + v * dt;
  return out;
}
