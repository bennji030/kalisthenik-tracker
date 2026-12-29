import { describe, expect, it } from 'vitest';
import { heldSec, holdDuration, holdState } from './holdTimer';
import { COUNTDOWN_MS } from './interval';

const at = (holdMs: number) => COUNTDOWN_MS + holdMs;

describe('holdDuration', () => {
  it('takes the target time first', () => {
    expect(holdDuration({ targetSec: 30, sec: 20 })).toBe(30);
  });
  it('takes the seconds of the set without a target', () => {
    expect(holdDuration({ targetSec: null, sec: 20 })).toBe(20);
    expect(holdDuration({ targetSec: 0, sec: 20 })).toBe(20);
  });
  it('has none for null or 0', () => {
    expect(holdDuration({ targetSec: null, sec: null })).toBeNull();
    expect(holdDuration({ targetSec: null, sec: 0 })).toBeNull();
    expect(holdDuration({ targetSec: 0, sec: 0 })).toBeNull();
  });
});

describe('holdState', () => {
  it('counts 3-2-1 before the hold', () => {
    expect(holdState(5, 0)).toEqual({ phase: 'countdown', shownSec: 3 });
    expect(holdState(5, 1000)).toEqual({ phase: 'countdown', shownSec: 2 });
    expect(holdState(5, COUNTDOWN_MS - 1)).toEqual({ phase: 'countdown', shownSec: 1 });
    expect(holdState(5, at(0))).toEqual({ phase: 'hold', shownSec: 5 });
  });
  it('counts down from the duration', () => {
    expect(holdState(5, at(1000))).toEqual({ phase: 'hold', shownSec: 4 });
    expect(holdState(5, at(4999))).toEqual({ phase: 'hold', shownSec: 1 });
  });
  it('counts up without a duration and never ends', () => {
    expect(holdState(null, at(0))).toEqual({ phase: 'hold', shownSec: 0 });
    expect(holdState(null, at(2500))).toEqual({ phase: 'hold', shownSec: 2 });
    expect(holdState(null, at(3_600_000))).toEqual({ phase: 'hold', shownSec: 3600 });
  });
  it('is done exactly at the end and long after it', () => {
    expect(holdState(5, at(5000))).toEqual({ phase: 'done', shownSec: 0 });
    expect(holdState(5, at(600_000))).toEqual({ phase: 'done', shownSec: 0 });
  });
});

describe('heldSec', () => {
  it('is null during the countdown and below 1 s', () => {
    expect(heldSec(5, 0)).toBeNull();
    expect(heldSec(5, COUNTDOWN_MS - 1)).toBeNull();
    expect(heldSec(5, at(999))).toBeNull();
    expect(heldSec(null, at(999))).toBeNull();
  });
  it('rounds down', () => {
    expect(heldSec(5, at(1000))).toBe(1);
    expect(heldSec(5, at(2999))).toBe(2);
    expect(heldSec(null, at(75_500))).toBe(75);
  });
  it('never exceeds the duration', () => {
    expect(heldSec(5, at(5000))).toBe(5);
    expect(heldSec(5, at(60_000))).toBe(5);
  });
});
