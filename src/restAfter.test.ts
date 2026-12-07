import { describe, expect, it } from 'vitest';
import { restAfterSet } from './restAfter';

const e = (done: boolean[], restSec = 90, restAfterSec?: number) => ({
  restSec,
  restAfterSec,
  sets: done.map((d) => ({ done: d })),
});

describe('restAfterSet', () => {
  it('uses restSec in the middle of an exercise', () => {
    expect(restAfterSet([e([true, false, false], 90, 30), e([false])], 0)).toBe(90);
  });
  it('uses restAfterSec for the completing set', () => {
    expect(restAfterSet([e([true, true], 90, 30), e([false])], 0)).toBe(30);
  });
  it('falls back to restSec without restAfterSec', () => {
    expect(restAfterSet([e([true, true]), e([false])], 0)).toBe(90);
  });
  it('restAfterSec 0 gives no rest', () => {
    expect(restAfterSet([e([true, true], 90, 0), e([false])], 0)).toBe(0);
  });
  it('completing out of order counts as completing', () => {
    expect(restAfterSet([e([true, true, true], 90, 30), e([false])], 0)).toBe(30);
  });
  it('no rest after the last open set of the training', () => {
    expect(restAfterSet([e([true]), e([true, true], 90, 30)], 1)).toBe(0);
  });
  it('entries without sets do not block completion', () => {
    expect(restAfterSet([e([]), e([true], 90, 30)], 1)).toBe(0);
  });
  it('negative or invalid results count as 0', () => {
    expect(restAfterSet([e([false, true], -5), e([false])], 0)).toBe(0);
    expect(restAfterSet([e([true], 90, -1), e([false])], 0)).toBe(90);
  });
});
