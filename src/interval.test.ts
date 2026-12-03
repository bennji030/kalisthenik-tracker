import { describe, expect, it } from 'vitest';
import {
  COUNTDOWN_MS, DEFAULT_INTERVAL, clampInterval, elapsedMs, intervalNote, intervalState, parseIntervalConfig,
  pauseClock, resumeClock, runMinutes, startClock, totalMs,
} from './interval';

const C = { rounds: 2, workSec: 10, restSec: 5 };
const at = (c: typeof C, s: number) => intervalState(c, COUNTDOWN_MS + s * 1000);

describe('parseIntervalConfig', () => {
  it('uses the default for missing or invalid values', () => {
    expect(parseIntervalConfig(undefined)).toEqual(DEFAULT_INTERVAL);
    expect(parseIntervalConfig(null)).toEqual(DEFAULT_INTERVAL);
    expect(parseIntervalConfig({ rounds: '3', workSec: '20' })).toEqual(DEFAULT_INTERVAL);
    expect(parseIntervalConfig([])).toEqual(DEFAULT_INTERVAL);
  });
  it('clamps and rounds', () => {
    expect(parseIntervalConfig({ rounds: 0, workSec: 7, restSec: 1000 })).toEqual({ rounds: 1, workSec: 5, restSec: 600 });
    expect(parseIntervalConfig({ rounds: 100, workSec: 3, restSec: -5 })).toEqual({ rounds: 99, workSec: 5, restSec: 0 });
    expect(parseIntervalConfig({ rounds: 3, workSec: 30, restSec: 10 })).toEqual({ rounds: 3, workSec: 30, restSec: 10 });
  });
  it('clampInterval keeps the buttons in range', () => {
    expect(clampInterval({ rounds: 100, workSec: 0, restSec: -5 })).toEqual({ rounds: 99, workSec: 5, restSec: 0 });
  });
});

describe('clock', () => {
  it('does not count paused time', () => {
    let c = startClock(1000);
    expect(elapsedMs(c, 3000)).toBe(2000);
    c = pauseClock(c, 3000);
    expect(elapsedMs(c, 9000)).toBe(2000);
    c = resumeClock(c, 9000);
    expect(elapsedMs(c, 10000)).toBe(3000);
  });
  it('pausing twice changes nothing and elapsed is never negative', () => {
    const c = pauseClock(startClock(0), 100);
    expect(pauseClock(c, 500)).toBe(c);
    expect(resumeClock(startClock(0), 50).pausedMs).toBe(0);
    expect(elapsedMs(startClock(1000), 500)).toBe(0);
  });
});

describe('intervalState', () => {
  it('counts down 3, 2, 1', () => {
    expect(intervalState(C, 0)).toMatchObject({ phase: 'countdown', leftSec: 3, progress: 0 });
    expect(intervalState(C, 1000).leftSec).toBe(2);
    expect(intervalState(C, 2999).leftSec).toBe(1);
  });
  it('runs work, rest, work and then is done without a last rest', () => {
    expect(at(C, 0)).toMatchObject({ phase: 'work', round: 1, leftSec: 10, phaseSec: 10 });
    expect(at(C, 4)).toMatchObject({ phase: 'work', round: 1, leftSec: 6 });
    expect(at(C, 10)).toMatchObject({ phase: 'rest', round: 1, leftSec: 5, phaseSec: 5 });
    expect(at(C, 15)).toMatchObject({ phase: 'work', round: 2, leftSec: 10 });
    expect(at(C, 24.5)).toMatchObject({ phase: 'work', round: 2, leftSec: 1 });
    expect(at(C, 25)).toMatchObject({ phase: 'done', round: 2, leftSec: 0, progress: 1 });
    expect(at(C, 100).phase).toBe('done');
  });
  it('has no rest phase with restSec 0', () => {
    const c = { rounds: 2, workSec: 10, restSec: 0 };
    expect(at(c, 10)).toMatchObject({ phase: 'work', round: 2 });
    expect(at(c, 20).phase).toBe('done');
  });
  it('progress runs 0 to 1 within a phase', () => {
    expect(at(C, 5).progress).toBeCloseTo(0.5);
  });
});

describe('totalMs and runMinutes', () => {
  it('totals without countdown', () => {
    expect(totalMs(C)).toBe(25000);
    expect(totalMs(DEFAULT_INTERVAL)).toBe((8 * 40 + 7 * 20) * 1000);
  });
  it('rounds minutes of the run time without countdown', () => {
    const c = DEFAULT_INTERVAL; // 460 s
    expect(runMinutes(c, 0)).toBe(0);
    expect(runMinutes(c, COUNTDOWN_MS + 29000)).toBe(0);
    expect(runMinutes(c, COUNTDOWN_MS + 30000)).toBe(1);
    expect(runMinutes(c, 60000)).toBe(1);
    expect(runMinutes(c, COUNTDOWN_MS + 460000)).toBe(8);
    expect(runMinutes(c, 10_000_000)).toBe(8);
  });
});

describe('intervalNote', () => {
  it('formats the config', () => {
    expect(intervalNote(DEFAULT_INTERVAL)).toBe('Intervall 8 × 40/20 s');
  });
});
