import { describe, expect, it } from 'vitest';
import { TOP_SLACK, blockScroll } from './calendarGesture';

const AXES = ['x', 'y', 'none', null] as const;

describe('blockScroll', () => {
  it('blocks while a gesture owns the touch, wherever the calendar is', () => {
    for (const expanded of [true, false]) {
      for (const calTop of [0, -TOP_SLACK, -TOP_SLACK - 1, -500]) {
        for (const dy of [-30, 0, 30]) {
          expect(blockScroll(expanded, calTop, dy, 'x')).toBe(true);
          expect(blockScroll(expanded, calTop, dy, 'y')).toBe(true);
        }
      }
    }
  });

  it('lets the page scroll when the calendar is out of view and no gesture runs', () => {
    for (const expanded of [true, false]) {
      for (const dy of [-30, 0, 30]) {
        expect(blockScroll(expanded, -TOP_SLACK - 1, dy, null)).toBe(false);
        expect(blockScroll(expanded, -TOP_SLACK - 1, dy, 'none')).toBe(false);
        expect(blockScroll(expanded, -500, dy, null)).toBe(false);
      }
    }
  });

  it('blocks from the first move on the visible expanded month, in every direction', () => {
    for (const calTop of [72, 0, -20, -TOP_SLACK]) {
      for (const dy of [-30, -1, 0, 1, 30]) {
        expect(blockScroll(true, calTop, dy, null)).toBe(true);
        expect(blockScroll(true, calTop, dy, 'none')).toBe(true);
      }
    }
  });

  it('blocks only a pull down on the visible collapsed week before the axis is decided', () => {
    for (const calTop of [72, 0, -TOP_SLACK]) {
      expect(blockScroll(false, calTop, 1, null)).toBe(true);
      expect(blockScroll(false, calTop, 30, null)).toBe(true);
      expect(blockScroll(false, calTop, 0, null)).toBe(false);
      expect(blockScroll(false, calTop, -1, null)).toBe(false);
      expect(blockScroll(false, calTop, -30, null)).toBe(false);
    }
  });

  it('lets a swipe up or a diagonal on the collapsed week scroll the page', () => {
    for (const calTop of [72, 0, -TOP_SLACK]) {
      for (const dy of [-30, 0, 30]) expect(blockScroll(false, calTop, dy, 'none')).toBe(false);
    }
  });

  it('treats the top exactly at the slack as visible and one pixel further as not', () => {
    expect(TOP_SLACK).toBe(40);
    expect(blockScroll(true, -40, -10, null)).toBe(true);
    expect(blockScroll(true, -41, -10, null)).toBe(false);
    expect(blockScroll(false, -40, 10, null)).toBe(true);
    expect(blockScroll(false, -41, 10, null)).toBe(false);
  });

  it('covers every axis value', () => {
    expect(AXES.map((a) => blockScroll(false, 0, -10, a))).toEqual([true, true, false, false]);
  });
});
