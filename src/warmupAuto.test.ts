import { describe, expect, it } from 'vitest';
import { newSessionWarmup, stopWarmup, warmupDisplay, warmupElapsed } from './warmup';

describe('newSessionWarmup', () => {
  it('runs from startedAt for a training of today', () => {
    const w = newSessionWarmup(1000, false);
    expect(w).toEqual({ warmupStartedAt: 1000 });
    expect(warmupDisplay(w)).toBe('running');
    expect(warmupElapsed(w, 61000)).toBe(60);
  });
  it('sets no warm-up field for another day', () => {
    expect(newSessionWarmup(1000, true)).toEqual({});
  });
});

describe('warmupDisplay', () => {
  it('is idle without warm-up fields', () => {
    expect(warmupDisplay({})).toBe('idle');
  });
  it('is running while warmupStartedAt is set, also after „Weiter“', () => {
    expect(warmupDisplay({ warmupStartedAt: 1000 })).toBe('running');
    expect(warmupDisplay({ warmupSec: 30, warmupStartedAt: 1000 })).toBe('running');
  });
  it('is stopped with stored seconds', () => {
    expect(warmupDisplay({ warmupSec: 380 })).toBe('stopped');
  });
  it('is stopped when stopped at 0:00', () => {
    const s = stopWarmup(newSessionWarmup(1000, false), 1000);
    expect(s.warmupSec).toBe(0);
    expect(warmupDisplay(s)).toBe('stopped');
  });
});
