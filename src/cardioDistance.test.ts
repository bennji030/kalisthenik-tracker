import { describe, expect, it } from 'vitest';
import {
  cardioSession, cardioSummary, cleanDistance, fmtDistance, fmtPace, isSessionDistanceList, isValidDistance,
} from './cardio';

describe('isValidDistance', () => {
  it('accepts the boundaries', () => {
    expect(isValidDistance(0.1)).toBe(true);
    expect(isValidDistance(200)).toBe(true);
    expect(isValidDistance(5.2)).toBe(true);
  });
  it('rejects values just outside', () => {
    expect(isValidDistance(0.09)).toBe(false);
    expect(isValidDistance(200.01)).toBe(false);
    expect(isValidDistance(0)).toBe(false);
    expect(isValidDistance(-5)).toBe(false);
  });
  it('rejects everything that is not a finite number', () => {
    expect(isValidDistance(NaN)).toBe(false);
    expect(isValidDistance(Infinity)).toBe(false);
    expect(isValidDistance('5')).toBe(false);
    expect(isValidDistance('abc')).toBe(false);
    expect(isValidDistance(null)).toBe(false);
    expect(isValidDistance(undefined)).toBe(false);
  });
});

describe('cleanDistance', () => {
  it('rounds to 2 decimals', () => {
    expect(cleanDistance(5.234)).toBe(5.23);
    expect(cleanDistance(5.236)).toBe(5.24);
    expect(cleanDistance(5.2)).toBe(5.2);
    expect(cleanDistance(10)).toBe(10);
  });
  it('judges the rounded value', () => {
    expect(cleanDistance(0.096)).toBe(0.1);
    expect(cleanDistance(200.004)).toBe(200);
    expect(cleanDistance(200.006)).toBeUndefined();
  });
  it('returns undefined for invalid values', () => {
    expect(cleanDistance(null)).toBeUndefined();
    expect(cleanDistance(0)).toBeUndefined();
    expect(cleanDistance(0.05)).toBeUndefined();
    expect(cleanDistance(250)).toBeUndefined();
    expect(cleanDistance(NaN)).toBeUndefined();
    expect(cleanDistance(Infinity)).toBeUndefined();
  });
});

describe('fmtDistance', () => {
  it('uses the German format with up to 2 decimals', () => {
    expect(fmtDistance(5.2)).toBe('5,2 km');
    expect(fmtDistance(10)).toBe('10 km');
    expect(fmtDistance(1.25)).toBe('1,25 km');
    expect(fmtDistance(0.1)).toBe('0,1 km');
  });
});

describe('fmtPace', () => {
  it('shows minutes per km', () => {
    expect(fmtPace(30, 5.2)).toBe('5:46 min/km');
  });
  it('pads the seconds', () => {
    expect(fmtPace(25, 5)).toBe('5:00 min/km');
    expect(fmtPace(61, 12)).toBe('5:05 min/km');
  });
  it('rounds up into the next minute instead of showing 60 seconds', () => {
    // 29,99 min / 5 km = 359,88 s
    expect(fmtPace(29.99, 5)).toBe('6:00 min/km');
  });
  it('handles a slow pace', () => {
    expect(fmtPace(30, 0.1)).toBe('300:00 min/km');
  });
});

describe('isSessionDistanceList', () => {
  it('accepts sessions without a distance', () => {
    expect(isSessionDistanceList([])).toBe(true);
    expect(isSessionDistanceList([{ id: 'a' }, { id: 'b', distanceKm: undefined }])).toBe(true);
  });
  it('accepts valid distances', () => {
    expect(isSessionDistanceList([{ distanceKm: 5.2 }, { distanceKm: 0.1 }, { distanceKm: 200 }])).toBe(true);
  });
  it('rejects invalid distances', () => {
    expect(isSessionDistanceList([{ distanceKm: 500 }])).toBe(false);
    expect(isSessionDistanceList([{ distanceKm: 'abc' }])).toBe(false);
    expect(isSessionDistanceList([{ distanceKm: null }])).toBe(false);
    expect(isSessionDistanceList([{ distanceKm: 0 }])).toBe(false);
  });
  it('rejects a mixed list with one invalid distance', () => {
    expect(isSessionDistanceList([{ id: 'a' }, { distanceKm: 5.2 }, { distanceKm: 500 }])).toBe(false);
    expect(isSessionDistanceList([{ id: 'a' }, { distanceKm: 5.2 }])).toBe(true);
  });
});

describe('cardioSummary with a distance', () => {
  it('lists minutes, distance, pace and note', () => {
    expect(cardioSummary({ minutes: 30, distanceKm: 5.2, note: 'Laufen' })).toBe('30 min · 5,2 km · 5:46 min/km · Laufen');
    expect(cardioSummary({ minutes: 30, distanceKm: 5.2 })).toBe('30 min · 5,2 km · 5:46 min/km');
  });
  it('shows no pace without minutes', () => {
    expect(cardioSummary({ distanceKm: 5.2, note: 'Laufen' })).toBe('5,2 km · Laufen');
    expect(cardioSummary({ distanceKm: 3 })).toBe('3 km');
    expect(cardioSummary({ minutes: 0, distanceKm: 3 })).toBe('3 km');
    expect(cardioSummary({ minutes: 'x', distanceKm: 3 })).toBe('3 km');
  });
  it('ignores an invalid distance', () => {
    expect(cardioSummary({ minutes: 30, distanceKm: 500, note: 'Laufen' })).toBe('30 min · Laufen');
    expect(cardioSummary({ minutes: 30, distanceKm: 'abc' })).toBe('30 min');
    expect(cardioSummary({ distanceKm: 0 })).toBe('Erledigt');
    expect(cardioSummary({ distanceKm: null })).toBe('Erledigt');
  });
  it('keeps the outputs without a distance', () => {
    expect(cardioSummary({ minutes: 30, note: 'Laufen' })).toBe('30 min · Laufen');
    expect(cardioSummary({})).toBe('Erledigt');
  });
});

describe('cardioSession with a distance', () => {
  const tpl = { id: 'c', name: 'Cardio' };
  const now = new Date(2026, 10, 25, 18).getTime();

  it('stores the rounded distance', () => {
    expect(cardioSession(tpl, undefined, 30, 'Laufen', now, 5.234).distanceKm).toBe(5.23);
    expect(cardioSession(tpl, '2026-11-18', null, '', now, 10).distanceKm).toBe(10);
  });
  it('stores no key for null or an invalid distance', () => {
    expect('distanceKm' in cardioSession(tpl, undefined, 30, 'Laufen', now)).toBe(false);
    expect('distanceKm' in cardioSession(tpl, undefined, 30, 'Laufen', now, null)).toBe(false);
    expect('distanceKm' in cardioSession(tpl, undefined, 30, '', now, 250)).toBe(false);
    expect('distanceKm' in cardioSession(tpl, undefined, 30, '', now, 0.05)).toBe(false);
    expect('distanceKm' in cardioSession(tpl, undefined, 30, '', now, NaN)).toBe(false);
  });
  it('leaves minutes and note as before', () => {
    const s = cardioSession(tpl, undefined, 30, ' Laufen ', now, 5.2);
    expect(s.minutes).toBe(30);
    expect(s.note).toBe('Laufen');
    expect(s.kind).toBe('cardio');
  });
});
