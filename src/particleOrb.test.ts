import { describe, expect, it } from 'vitest';
import {
  MAX_PARTICLES, MIN_FONT_PX, SCATTER_MS, SCATTER_PERIOD_MS,
  fitFont, project, scatterPhase, scrollFade, spherePoints, truncateText,
} from './particleOrb';

describe('spherePoints', () => {
  it('MAX_PARTICLES liegt zwischen 600 und 900', () => {
    expect(MAX_PARTICLES).toBeGreaterThanOrEqual(600);
    expect(MAX_PARTICLES).toBeLessThanOrEqual(900);
  });
  it('liefert die gewünschte Anzahl', () => expect(spherePoints(100)).toHaveLength(100));
  it('deckelt bei MAX_PARTICLES', () => expect(spherePoints(5000)).toHaveLength(MAX_PARTICLES));
  it('gibt nichts bei 0 oder weniger zurück', () => {
    expect(spherePoints(0)).toEqual([]);
    expect(spherePoints(-3)).toEqual([]);
  });
  it('alle Punkte haben Länge 1', () => {
    for (const p of spherePoints(500)) expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(1, 6);
  });
  it('ist deterministisch', () => expect(spherePoints(300)).toEqual(spherePoints(300)));
});

describe('project', () => {
  const out = { x: 0, y: 0, depth: 0 };
  it('bleibt im Kreis um die Mitte, Tiefe in [0, 1]', () => {
    const pts = spherePoints(400);
    for (const angle of [0, 0.7, 2, 3.9, 12.5]) {
      for (const p of pts) {
        const q = project(p, angle, 70, 100, 80, out);
        expect(Math.hypot(q.x - 100, q.y - 80)).toBeLessThanOrEqual(70 + 1e-6);
        expect(q.depth).toBeGreaterThanOrEqual(0);
        expect(q.depth).toBeLessThanOrEqual(1);
      }
    }
  });
  it('vorne ist depth 1, hinten 0', () => {
    expect(project({ x: 0, y: 0, z: 1 }, 0, 50, 0, 0, out).depth).toBeCloseTo(1);
    expect(project({ x: 0, y: 0, z: -1 }, 0, 50, 0, 0, out).depth).toBeCloseTo(0);
  });
  it('dreht um die senkrechte Achse', () => {
    const q = project({ x: 0, y: 0, z: 1 }, Math.PI / 2, 50, 10, 20, out);
    expect(q.x).toBeCloseTo(60);
    expect(q.y).toBeCloseTo(20);
    expect(q.depth).toBeCloseTo(0.5);
  });
  it('schreibt in out', () => expect(project({ x: 1, y: 0, z: 0 }, 0, 1, 0, 0, out)).toBe(out));
});

describe('scatterPhase', () => {
  const start = SCATTER_PERIOD_MS - SCATTER_MS;
  it('Periode 4–6 s, Dauer etwa 0,6 s', () => {
    expect(SCATTER_PERIOD_MS).toBeGreaterThanOrEqual(4000);
    expect(SCATTER_PERIOD_MS).toBeLessThanOrEqual(6000);
    expect(SCATTER_MS).toBeGreaterThanOrEqual(500);
    expect(SCATTER_MS).toBeLessThanOrEqual(700);
  });
  it('ist außerhalb des Fensters 0', () => {
    for (const t of [0, 1, 1000, start, SCATTER_PERIOD_MS, SCATTER_PERIOD_MS + 2000]) expect(scatterPhase(t)).toBe(0);
  });
  it('liegt im Fenster in [0, 1] und erreicht fast 1', () => {
    let max = 0;
    for (let t = start; t <= SCATTER_PERIOD_MS; t += 5) {
      const p = scatterPhase(t);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
      max = Math.max(max, p);
    }
    expect(max).toBeGreaterThan(0.99);
  });
  it('wiederholt sich jede Periode', () => {
    expect(scatterPhase(start + 200)).toBeGreaterThan(0);
    expect(scatterPhase(3 * SCATTER_PERIOD_MS + start + 200)).toBeCloseTo(scatterPhase(start + 200));
  });
});

describe('scrollFade', () => {
  it('ist oben 1', () => {
    expect(scrollFade(0, 200)).toBe(1);
    expect(scrollFade(-20, 200)).toBe(1);
  });
  it('ist ab der Höhe 0', () => {
    expect(scrollFade(200, 200)).toBe(0);
    expect(scrollFade(900, 200)).toBe(0);
    expect(scrollFade(10, 0)).toBe(0);
  });
  it('fällt dazwischen monoton', () => {
    let last = 1;
    for (let y = 1; y < 200; y += 7) {
      const f = scrollFade(y, 200);
      expect(f).toBeLessThan(last);
      expect(f).toBeGreaterThan(0);
      last = f;
    }
  });
});

describe('fitFont', () => {
  it('lässt passenden Text bei der Basisgröße', () => {
    expect(fitFont(80, 28, 110)).toBe(28);
    expect(fitFont(110, 28, 110)).toBe(28);
  });
  it('verkleinert, bis es passt', () => {
    const size = fitFont(220, 28, 110);
    expect(size).toBe(14);
    expect((220 * size) / 28).toBeLessThanOrEqual(110);
  });
  it('geht nie unter die Mindestgröße', () => {
    expect(fitFont(5000, 28, 110)).toBe(MIN_FONT_PX);
    expect(fitFont(5000, 28, 110, 9)).toBe(9);
    expect(fitFont(300, 28, 0)).toBe(MIN_FONT_PX);
  });
});

describe('truncateText', () => {
  const measure = (s: string) => Array.from(s).length * 10;
  it('lässt passenden Text unverändert', () => expect(truncateText('Pull A', measure, 60)).toBe('Pull A'));
  it('kürzt mit …', () => {
    const cut = truncateText('Oberkörper Zug schwer mit Ringen', measure, 120);
    expect(cut).toBe('Oberkörper…');
    expect(measure(cut)).toBeLessThanOrEqual(120);
  });
  it('lässt kein Leerzeichen vor dem …', () => expect(truncateText('Pull A schwer', measure, 80)).toBe('Pull A…'));
  it('gibt im Notfall nur … zurück', () => expect(truncateText('Pull', measure, 5)).toBe('…'));
});
