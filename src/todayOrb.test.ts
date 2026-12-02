import { describe, expect, it } from 'vitest';
import { orbContent } from './today';

const slot = (sets: number, restSec: number) => ({
  id: `s${sets}${restSec}`, exerciseId: 'e', sets, repMin: 4, repMax: 6, increment: 2.5, startWeight: 0, restSec, progression: true,
});
const pullA = { id: 'pa', name: 'Pull A', weekdays: [1], order: 0, slots: [slot(3, 120), slot(4, 180), slot(3, 120), slot(3, 90)] };
const pushA = { id: 'pu', name: 'Push A', weekdays: [2], order: 1, slots: [slot(3, 120)] };
const cardio = { id: 'c', name: 'Cardio', weekdays: [3], order: 2, slots: [], kind: 'cardio' as const };
const week = [pullA, pushA, cardio];
// 2026-11-22 ist ein Sonntag
const day = (d: number, h = 12) => new Date(2026, 10, 22 + d, h).getTime();
const session = (id: string, startedAt: number, finished: boolean, kind?: 'cardio') => ({
  id, startedAt, finishedAt: finished ? startedAt + 40 * 60000 : null, kind,
});

describe('orbContent', () => {
  it('laufendes Training: Läuft, fortsetzen', () => {
    expect(orbContent(week, [session('run', day(1, 10), false)], day(1))).toEqual({
      word: 'Läuft', chip: 'Training fortsetzen ›', action: { type: 'open', sessionId: 'run' },
    });
  });
  it('ein laufendes Training gewinnt gegen alles andere', () => {
    const sessions = [session('done', day(1, 8), true), session('run', day(0, 20), false), session('c', day(1, 9), true, 'cardio')];
    expect(orbContent(week, sessions, day(1)).action).toEqual({ type: 'open', sessionId: 'run' });
    expect(orbContent([], sessions, day(4)).word).toBe('Läuft');
  });
  it('Krafttraining heute fertig: Erledigt mit nächstem Training', () => {
    expect(orbContent(week, [session('done', day(1, 8), true)], day(1))).toEqual({
      word: 'Erledigt ✓', chip: 'Nächstes Training morgen ›', action: { type: 'training' },
    });
  });
  it('Erledigt nennt den Wochentag, wenn es nicht morgen ist', () => {
    expect(orbContent([pullA], [session('done', day(1, 8), true)], day(1)).chip).toBe('Nächstes Training Montag ›');
  });
  it('Erledigt ohne Plan: Zum Training', () => {
    expect(orbContent([], [session('done', day(1, 8), true)], day(1)).chip).toBe('Zum Training ›');
  });
  it('ein Training von gestern zählt nicht als erledigt', () => {
    expect(orbContent(week, [session('old', day(0, 8), true)], day(1)).word).toBe('Pull A');
  });
  it('geplanter Krafttag: Name, Übungen und Dauer, startet', () => {
    expect(orbContent(week, [], day(1))).toEqual({
      word: 'Pull A', chip: '4 Übungen · ca. 40 min ›', action: { type: 'start', template: pullA },
    });
  });
  it('eine Übung in der Einzahl, ohne Übungen keine Minuten', () => {
    expect(orbContent(week, [], day(2)).chip).toBe('1 Übung · ca. 10 min ›');
    const empty = { ...pullA, slots: [] };
    expect(orbContent([empty], [], day(1)).chip).toBe('0 Übungen ›');
  });
  it('mehrere Krafttage heute: der erste nach order', () => {
    const second = { ...pushA, weekdays: [1], order: 5 };
    const first = { ...pullA, order: 3 };
    expect(orbContent([second, first], [], day(1)).word).toBe('Pull A');
  });
  it('Kraft gewinnt gegen Cardio am selben Tag, auch wenn nur Cardio fertig ist', () => {
    const both = [{ ...cardio, weekdays: [1], order: 0 }, { ...pullA, order: 1 }];
    const c = orbContent(both, [session('c', day(1, 9), true, 'cardio')], day(1));
    expect(c.word).toBe('Pull A');
    expect(c.action.type).toBe('start');
  });
  it('Cardio-Tag offen: Zum Training', () => {
    expect(orbContent(week, [], day(3))).toEqual({ word: 'Cardio', chip: 'Zum Training ›', action: { type: 'training' } });
  });
  it('Cardio-Tag abgehakt: Cardio erledigt', () => {
    expect(orbContent(week, [session('c', day(3, 9), true, 'cardio')], day(3))).toEqual({
      word: 'Cardio', chip: 'Cardio erledigt ›', action: { type: 'training' },
    });
  });
  it('Ruhetag: nächstes Training', () => {
    expect(orbContent(week, [], day(0))).toEqual({ word: 'Ruhetag', chip: 'Nächstes Training morgen ›', action: { type: 'training' } });
    expect(orbContent(week, [], day(4))).toEqual({ word: 'Ruhetag', chip: 'Nächstes Training Montag ›', action: { type: 'training' } });
  });
  it('Ruhetag ohne Plan: Zum Training', () => {
    expect(orbContent([], [], day(0))).toEqual({ word: 'Ruhetag', chip: 'Zum Training ›', action: { type: 'training' } });
  });
  it('nur Cardio an einem Ruhetag fertig bleibt Ruhetag', () => {
    expect(orbContent(week, [session('c', day(0, 9), true, 'cardio')], day(0)).word).toBe('Ruhetag');
  });
});
