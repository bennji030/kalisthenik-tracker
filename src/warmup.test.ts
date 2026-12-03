import { describe, expect, it } from 'vitest';
import type { Session } from './db';
import { fmtWarmupClock, isWarmupRunning, startWarmup, stopWarmup, warmupElapsed, warmupMinutes } from './warmup';

type W = Pick<Session, 'warmupSec' | 'warmupStartedAt'>;
const w = (o: W & { id?: string } = {}) => o;

describe('warmup', () => {
  it('empty session gives 0 and is not running', () => {
    expect(warmupElapsed({}, 5000)).toBe(0);
    expect(isWarmupRunning({})).toBe(false);
  });
  it('start, stop, elapsed', () => {
    const r = startWarmup(w({ id: 'a' }), 1000);
    expect(isWarmupRunning(r)).toBe(true);
    expect(warmupElapsed(r, 61000)).toBe(60);
    const s = stopWarmup(r, 61000);
    expect(s.warmupSec).toBe(60);
    expect('warmupStartedAt' in s).toBe(false);
    expect(s.id).toBe('a');
    expect(warmupElapsed(s, 999999)).toBe(60);
  });
  it('restart continues counting', () => {
    const s = stopWarmup(startWarmup(w(), 0), 60000);
    const again = startWarmup(s, 100000);
    expect(warmupElapsed(again, 130000)).toBe(90);
    expect(stopWarmup(again, 130000).warmupSec).toBe(90);
  });
  it('no-ops', () => {
    const stopped = { warmupSec: 30 };
    expect(stopWarmup(stopped, 1)).toBe(stopped);
    const running = { warmupStartedAt: 5 };
    expect(startWarmup(running, 99)).toBe(running);
  });
  it('negative clock skew adds 0', () => {
    expect(warmupElapsed({ warmupSec: 10, warmupStartedAt: 5000 }, 1000)).toBe(10);
    expect(stopWarmup(w({ warmupStartedAt: 5000 }), 1000).warmupSec).toBe(0);
  });
  it('formats the clock', () => {
    expect(fmtWarmupClock(5)).toBe('0:05');
    expect(fmtWarmupClock(402)).toBe('6:42');
    expect(fmtWarmupClock(4503)).toBe('75:03');
    expect(fmtWarmupClock(5.9)).toBe('0:05');
  });
  it('rounds minutes, at least 1', () => {
    expect(warmupMinutes(20)).toBe(1);
    expect(warmupMinutes(402)).toBe(7);
    expect(warmupMinutes(90)).toBe(2);
    expect(warmupMinutes(0)).toBe(0);
  });
});
