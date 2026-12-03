/** Partikel-Kugel auf Home: reine Rechnungen ohne DOM und Canvas. */

/** Obergrenze für alle gezeichneten Partikel (Kugel + Text). */
export const MAX_PARTICLES = 900;
/** Alle SCATTER_PERIOD_MS zerfällt das Wort für SCATTER_MS und setzt sich wieder zusammen. */
export const SCATTER_PERIOD_MS = 5000;
export const SCATTER_MS = 600;
export const MIN_FONT_PX = 11;

export interface Point3 { x: number; y: number; z: number }
/** depth: 0 = hinten, 1 = vorne (für Größe und Deckkraft). */
export interface Projected { x: number; y: number; depth: number }

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Gleichmäßig verteilte Punkte auf der Einheitskugel (Fibonacci), höchstens MAX_PARTICLES. */
export function spherePoints(count: number): Point3[] {
  const n = Math.max(0, Math.min(MAX_PARTICLES, Math.floor(count)));
  const points: Point3[] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * GOLDEN_ANGLE;
    points.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r });
  }
  return points;
}

/** Dreht p um die senkrechte Achse und projiziert flach auf den Bildschirm; schreibt in out (keine Allokation pro Bild). */
export function project(p: Point3, angle: number, radius: number, cx: number, cy: number, out: Projected): Projected {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  out.x = cx + (p.x * cos + p.z * sin) * radius;
  out.y = cy + p.y * radius;
  out.depth = (p.z * cos - p.x * sin + 1) / 2;
  return out;
}

/** 0 = Wort steht, bis 1 = zerstreut; nur im letzten SCATTER_MS jeder Periode ungleich 0. */
export function scatterPhase(tMs: number): number {
  const local = ((tMs % SCATTER_PERIOD_MS) + SCATTER_PERIOD_MS) % SCATTER_PERIOD_MS;
  const start = SCATTER_PERIOD_MS - SCATTER_MS;
  if (local <= start) return 0;
  return Math.max(0, Math.min(1, Math.sin((Math.PI * (local - start)) / SCATTER_MS)));
}

/** Deckkraft beim Hochscrollen: 1 ganz oben, 0 sobald height weggescrollt ist. */
export function scrollFade(scrollY: number, height: number): number {
  if (scrollY <= 0) return 1;
  if (height <= 0 || scrollY >= height) return 0;
  return 1 - scrollY / height;
}

/** Schriftgröße, mit der ein bei base gemessener Text in available passt; nie unter min. */
export function fitFont(measured: number, base: number, available: number, min = MIN_FONT_PX): number {
  if (measured <= available) return base;
  return Math.max(min, Math.floor((base * available) / measured));
}

/** Kürzt mit "…", bis measure(text) in maxWidth passt (für die Mindestgröße). */
export function truncateText(text: string, measure: (s: string) => number, maxWidth: number): string {
  if (measure(text) <= maxWidth) return text;
  const chars = Array.from(text);
  while (chars.length > 1) {
    chars.pop();
    const cut = `${chars.join('').trimEnd()}…`;
    if (measure(cut) <= maxWidth) return cut;
  }
  return '…';
}

/** Das Wort für die Kugel: ganz, wenn es passt; sonst ohne das Häkchen am Ende; erst dann mit "…" gekürzt. */
export function fitWord(text: string, measure: (s: string) => number, maxWidth: number): string {
  if (measure(text) <= maxWidth) return text;
  const bare = text.endsWith(' ✓') ? text.slice(0, -2) : text;
  return truncateText(bare, measure, maxWidth);
}

/** Deckkraft eines Kugelpartikels: floor ganz hinten, 0,9 ganz vorn. */
export function sphereAlpha(depth: number, floor: number): number {
  return floor + (0.9 - floor) * depth;
}
