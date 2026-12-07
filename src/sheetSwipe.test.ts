import { describe, expect, it } from 'vitest';
import { SHEET_COMMIT_FRACTION, SHEET_COMMIT_VELOCITY, SHEET_MIN_FLING, sheetDismiss, sheetDragStart, sheetOffset } from './sheetSwipe';

const H = 400;

describe('sheetDismiss', () => {
  it('short slow drag springs back', () => {
    expect(sheetDismiss(40, 0.05, H)).toBe(false);
  });
  it('drag past the distance threshold closes', () => {
    expect(sheetDismiss(H * SHEET_COMMIT_FRACTION, 0, H)).toBe(true);
    expect(sheetDismiss(H * SHEET_COMMIT_FRACTION - 1, 0, H)).toBe(false);
  });
  it('short fast downward fling closes', () => {
    expect(sheetDismiss(SHEET_MIN_FLING, SHEET_COMMIT_VELOCITY, H)).toBe(true);
  });
  it('tiny fast movement is not a fling', () => {
    expect(sheetDismiss(SHEET_MIN_FLING - 1, 2, H)).toBe(false);
  });
  it('fast upward fling springs back', () => {
    expect(sheetDismiss(-80, -2, H)).toBe(false);
    expect(sheetDismiss(60, -2, H)).toBe(false);
  });
});

describe('sheetOffset', () => {
  it('clamps upward drag to 0', () => {
    expect(sheetOffset(-30)).toBe(0);
    expect(sheetOffset(0)).toBe(0);
  });
  it('follows downward drag', () => {
    expect(sheetOffset(55)).toBe(55);
  });
});

describe('sheetDragStart', () => {
  it('header starts regardless of scroll', () => {
    expect(sheetDragStart(true, 300, 0, 20)).toBe(true);
  });
  it('content starts only at scroll top', () => {
    expect(sheetDragStart(false, 0, 0, 20)).toBe(true);
    expect(sheetDragStart(false, 1, 0, 20)).toBe(false);
  });
  it('needs downward, mostly vertical movement', () => {
    expect(sheetDragStart(true, 0, 0, -20)).toBe(false);
    expect(sheetDragStart(true, 0, 25, 12)).toBe(false);
    expect(sheetDragStart(true, 0, 0, 1)).toBe(false);
  });
});
