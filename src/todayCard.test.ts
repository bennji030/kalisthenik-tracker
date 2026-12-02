import { describe, expect, it } from 'vitest';
import { greeting, muscleNames } from './today';

const at = (h: number, m: number) => new Date(2026, 10, 23, h, m).getTime();

describe('greeting', () => {
  it('Guten Abend bis 04:59', () => {
    expect(greeting(at(4, 59))).toBe('Guten Abend');
    expect(greeting(at(0, 0))).toBe('Guten Abend');
  });
  it('Guten Morgen von 05:00 bis 10:59', () => {
    expect(greeting(at(5, 0))).toBe('Guten Morgen');
    expect(greeting(at(10, 59))).toBe('Guten Morgen');
  });
  it('Guten Tag von 11:00 bis 17:59', () => {
    expect(greeting(at(11, 0))).toBe('Guten Tag');
    expect(greeting(at(17, 59))).toBe('Guten Tag');
  });
  it('Guten Abend ab 18:00', () => {
    expect(greeting(at(18, 0))).toBe('Guten Abend');
    expect(greeting(at(23, 59))).toBe('Guten Abend');
  });
  it('hängt den Namen an', () => {
    expect(greeting(at(8, 0), 'Benni')).toBe('Guten Morgen, Benni');
    expect(greeting(at(12, 0), 'Benni')).toBe('Guten Tag, Benni');
    expect(greeting(at(20, 0), ' Benni ')).toBe('Guten Abend, Benni');
  });
  it('ohne oder mit leerem Namen nur die Begrüßung', () => {
    expect(greeting(at(8, 0), undefined)).toBe('Guten Morgen');
    expect(greeting(at(8, 0), '')).toBe('Guten Morgen');
    expect(greeting(at(8, 0), '   ')).toBe('Guten Morgen');
  });
});

describe('muscleNames', () => {
  it('sortiert nach Last, stärkste zuerst', () => {
    expect(muscleNames({ biceps: 0.5, lats: 1, forearms: 0.25 })).toEqual(['Oberer Rücken/Lat', 'Bizeps', 'Unterarme']);
  });
  it('gleiche Last: Reihenfolge von MUSCLES', () => {
    expect(muscleNames({ triceps: 1, chest: 1, frontDelts: 1 })).toEqual(['Brust', 'Schulter vorne', 'Trizeps']);
    expect(muscleNames({ abs: 0.5, lats: 1, chest: 0.5 })).toEqual(['Oberer Rücken/Lat', 'Brust', 'Bauch']);
  });
  it('leere Last ergibt keine Namen', () => {
    expect(muscleNames({})).toEqual([]);
    expect(muscleNames({ chest: 0 })).toEqual([]);
  });
});
