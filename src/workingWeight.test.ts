import { describe, expect, it } from 'vitest';
import type { EntryLog, SetLog, Slot, SuggestKind } from './db';
import { suggest, workingWeight } from './progression';

const slot: Slot = { id: 's', exerciseId: 'e', sets: 4, repMin: 4, repMax: 6, increment: 2, startWeight: 10, restSec: 180, progression: true };

interface Opts {
  target?: number | null;
  targets?: (number | null)[];
  kind?: SuggestKind;
  open?: number[]; // nicht erledigte Sätze (Index), Werte bleiben gespeichert
}

/** Eintrag mit Gewicht und Wdh. pro Satz; Ziel ohne Angabe 16 kg × 4,4,4,4. */
function entry(weights: number | (number | null)[], reps: (number | null)[], o: Opts = {}): EntryLog {
  const { target = 16, targets = [4, 4, 4, 4], kind = 'repeat', open = [] } = o;
  const sets: SetLog[] = reps.map((r, i) => ({
    targetReps: targets[i] ?? null, targetWeight: target, targetSec: null,
    reps: r, weight: Array.isArray(weights) ? weights[i] : weights, sec: null, done: !open.includes(i),
  }));
  return { slotId: 's', exerciseId: 'e', restSec: 180, sets, kind, label: '', lastSummary: null };
}
const next = (...history: EntryLog[]) => suggest(slot, 'weighted', history);

describe('workingWeight', () => {
  const ww = (weights: (number | null)[], open: number[] = []) => workingWeight(entry(weights, weights.map(() => 4), { open }));

  it('Gewicht der meisten Sätze', () => {
    expect(ww([16, 20, 20, 20])).toBe(20);
    expect(ww([20, 16, 16, 16])).toBe(16);
  });
  it('Gleichstand → das schwerere', () => {
    expect(ww([16, 16, 20, 20])).toBe(20);
    expect(ww([20, 20, 16, 16])).toBe(20);
  });
  it('nicht erledigte Sätze und Sätze ohne Gewicht zählen nicht', () => {
    expect(ww([16, 20, 20, 20], [1, 2, 3])).toBe(16);
    expect(ww([16, null, null, null])).toBe(16);
  });
  it('kein erledigter Satz mit Gewicht → null', () => {
    expect(ww([16, 16], [0, 1])).toBeNull();
    expect(ww([null, null])).toBeNull();
    expect(ww([])).toBeNull();
  });
});

describe('suggest: selbst erhöht und nicht geschafft', () => {
  it('bleibt beim neuen Gewicht mit den Wdh. von diesem Tag', () => {
    const s = next(entry(20, [4, 4, 4, 3]));
    expect(s.kind).toBe('repeat');
    expect(s.weight).toBe(20);
    expect(s.reps).toEqual([4, 4, 4, 4]);
    expect(s.label).toBe('Gewicht erhöht – weiter mit 20 kg');
  });
  it('Wdh. pro Satz auf repMin…repMax begrenzt', () => {
    expect(next(entry(20, [5, 4, 7, 3], { targets: [6, 6, 6, 5] })).reps).toEqual([5, 4, 6, 4]);
  });
  it('nicht erledigter Satz → repMin, auch mit vorausgefüllten Wdh.', () => {
    const s = next(entry(20, [5, 5, 5, 6], { targets: [6, 6, 6, 6], open: [3] }));
    expect(s.kind).toBe('repeat');
    expect(s.weight).toBe(20);
    expect(s.reps).toEqual([5, 5, 5, 4]);
  });
  it('fehlende Sätze und Sätze ohne Wdh. → repMin', () => {
    expect(next(entry(20, [5, null], { targets: [6, 6] })).reps).toEqual([5, 4, 4, 4]);
  });
  it('Label mit deutschem Komma', () => {
    expect(next(entry(17.25, [4, 4, 4, 3])).label).toBe('Gewicht erhöht – weiter mit 17,25 kg');
  });
});

describe('suggest: geschafft', () => {
  it('erster Satz leichter → +1 Wdh. auf dem Arbeitsgewicht', () => {
    const s = next(entry([16, 20, 20, 20], [4, 4, 4, 4]));
    expect(s.kind).toBe('up-reps');
    expect(s.weight).toBe(20);
    expect(s.reps).toEqual([5, 4, 4, 4]);
  });
  it('alle Sätze an der Obergrenze → Arbeitsgewicht + Schritt', () => {
    const s = next(entry([16, 20, 20, 20], [6, 6, 6, 6]));
    expect(s.kind).toBe('up-weight');
    expect(s.weight).toBe(22);
    expect(s.reps).toEqual([4, 4, 4, 4]);
  });
});

describe('suggest: Fehlversuche auf dem Basisgewicht', () => {
  const raised = entry(20, [4, 4, 4, 3]);

  it('3× mit 20 kg nicht geschafft → −10 % von 20 kg', () => {
    const s = next(raised, raised, raised);
    expect(s.kind).toBe('deload');
    expect(s.weight).toBe(18);
    expect(s.reps).toEqual([4, 4, 4, 4]);
  });
  it('Fehlversuche auf dem alten Gewicht zählen nach der Erhöhung nicht', () => {
    const old = entry(16, [4, 4, 4, 3]);
    const s = next(raised, old, old);
    expect(s.kind).toBe('repeat');
    expect(s.weight).toBe(20);
  });
  it('nach −10 % wieder erhöht → kein sofortiges −10 %', () => {
    const old = entry(20, [4, 4, 4, 3], { target: 20 });
    const back = entry(20, [4, 4, 4, 3], { target: 18, kind: 'deload' });
    const s = next(back, old, old, old);
    expect(s.kind).toBe('repeat');
    expect(s.weight).toBe(20);
    // Der erhöhte Eintrag selbst zählt mit: zwei weitere Fehlversuche → −10 %.
    expect(next(old, back, old, old).kind).toBe('repeat');
    expect(next(old, old, back, old).kind).toBe('deload');
  });
  it('freier Eintrag mit gleichem Gewicht ist kein Fehlversuch', () => {
    const old = entry(20, [4, 4, 4, 3], { target: 20 });
    const free = entry(20, [4, 4, 4, 4], { target: null, targets: [], kind: 'free' });
    expect(next(old, old, free, old).kind).toBe('repeat');
  });
  it('leichter als das Ziel → Zielgewicht und Ziele bleiben', () => {
    const s = next(entry(16, [5, 5, 4, 4], { target: 20, targets: [5, 5, 4, 4] }));
    expect(s.kind).toBe('repeat');
    expect(s.weight).toBe(20);
    expect(s.reps).toEqual([5, 5, 4, 4]);
    expect(s.label).toBe('Letztes Mal knapp verpasst – gleiches Ziel');
  });
});

describe('suggest: nach einem Eintrag ohne Ziele', () => {
  const free = { target: null, targets: [], kind: 'free' as const };

  it('erstes Mal mit dem Arbeitsgewicht', () => {
    const s = next(entry([16, 20, 20], [8, 8, 8], free));
    expect(s.kind).toBe('first');
    expect(s.weight).toBe(20);
  });
  it('ohne Gewicht → Startgewicht', () => {
    expect(next(entry([null, null], [8, 8], free)).weight).toBe(10);
  });
});
