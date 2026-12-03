/** Partikel-Kugel auf Home anfassen: reine Rechnungen ohne DOM und Canvas. */

/** Ab dieser Strecke (px) ist eine Berührung ein Ziehen und kein Tippen mehr. */
export const TAP_SLOP = 10;
/** Reichweite und größter Schub des Fingers, als Anteil der Kugelbreite: auf dem Handy (Kugel 143 px) reicht der Finger gut 85 px weit und schiebt bis zu 43 px. Schub höchstens die halbe Reichweite, sonst stauen sich die Partikel zu einem harten Rand; Reichweite höchstens 0,8, sonst wandert die ganze Kugel. */
export const PUSH_RADIUS = 0.6;
export const PUSH_STRENGTH = 0.3;
/** Jeder Partikel weicht ein wenig anders aus: Richtung um bis zu ±JITTER_ANGLE (rad) gedreht, Schub mal JITTER_MIN bis JITTER_MAX. So verwischt die Wolke, statt sich als Ring um den Finger zu legen. */
export const JITTER_ANGLE = 0.6;
export const JITTER_MIN = 0.6;
export const JITTER_MAX = 1.4;
/** Rand um die Kugel, als Anteil der Kugelbreite: so weit dürfen Partikel hinausfliegen, dabei blenden sie aus. */
export const EDGE_PAD = 0.25;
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

/** Fester Pseudo-Zufall 0 bis 1 pro Partikel und Kanal: bei jedem Start gleich. */
function hash(i: number, salt: number): number {
  const v = Math.sin((i + salt) * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** Fester Drehwinkel von Partikel i, zwischen -JITTER_ANGLE und +JITTER_ANGLE. */
export function jitterAngle(i: number): number {
  return (hash(i, 0.37) * 2 - 1) * JITTER_ANGLE;
}

/** Fester Schub-Faktor von Partikel i, zwischen JITTER_MIN und JITTER_MAX. */
export function jitterFactor(i: number): number {
  return JITTER_MIN + hash(i, 0.83) * (JITTER_MAX - JITTER_MIN);
}

/** Dreht den Schub um den Winkel mit (cos, sin) und streckt ihn um factor; ändert push selbst (keine Allokation pro Bild). */
export function jitter(push: { x: number; y: number }, cos: number, sin: number, factor: number): { x: number; y: number } {
  const x = (push.x * cos - push.y * sin) * factor;
  push.y = (push.x * sin + push.y * cos) * factor;
  push.x = x;
  return push;
}

/** Deckkraft eines Partikels bei (x, y): 1 in der Kugelfläche (0 bis size), außerhalb weich auf 0 bis zum Rand pad. */
export function edgeFade(x: number, y: number, size: number, pad: number): number {
  const outside = Math.max(-x, x - size, -y, y - size);
  if (outside <= 0) return 1;
  if (pad <= 0 || outside >= pad) return 0;
  return 1 - outside / pad;
}
