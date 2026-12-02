import { describe, expect, it } from 'vitest';
import { TOP_SLACK, edgeEntered, verticalEdge } from './calendarGesture';
import { RUBBER_EDGE, RUBBER_FRACTION, rubberAtEdge, rubberBand } from './tabSwipe';
import { dropEdge } from './planEdit';
import { parseHaptics } from './lockScreen';
import { createNative, type Bridge } from './native';

function fake() {
  const calls: unknown[][] = [];
  const bridge: Bridge = { nativePromise: (p, m, o) => { calls.push([p, m, o]); return Promise.resolve({}); } };
  return { bridge, calls };
}

describe('edgeEntered', () => {
  it('is true only when the limit is newly reached', () => {
    expect(edgeEntered(false, true)).toBe(true);
    expect(edgeEntered(true, true)).toBe(false);
    expect(edgeEntered(false, false)).toBe(false);
    expect(edgeEntered(true, false)).toBe(false);
  });
});

describe('verticalEdge', () => {
  it('flags the blocked direction while the calendar is visible', () => {
    expect(verticalEdge(true, 10, 0)).toBe(true);
    expect(verticalEdge(true, -10, 0)).toBe(false);
    expect(verticalEdge(false, -10, 0)).toBe(true);
    expect(verticalEdge(false, 10, 0)).toBe(false);
  });
  it('is false without movement', () => {
    expect(verticalEdge(true, 0, 0)).toBe(false);
    expect(verticalEdge(false, 0, 0)).toBe(false);
  });
  it('is false when the calendar is scrolled away', () => {
    expect(verticalEdge(true, 10, -TOP_SLACK - 1)).toBe(false);
    expect(verticalEdge(false, -10, -TOP_SLACK - 1)).toBe(false);
    expect(verticalEdge(false, -10, -TOP_SLACK)).toBe(true);
  });
});

describe('rubberAtEdge', () => {
  it('ignores small offsets and fires for large ones, both signs', () => {
    expect(rubberAtEdge(10, 390)).toBe(false);
    expect(rubberAtEdge(-10, 390)).toBe(false);
    expect(rubberAtEdge(300, 390)).toBe(true);
    expect(rubberAtEdge(-300, 390)).toBe(true);
  });
  it('is monotonic around the threshold', () => {
    const size = 390;
    const limit = -RUBBER_FRACTION * size * Math.log(1 - RUBBER_EDGE);
    expect(rubberAtEdge(limit - 2, size)).toBe(false);
    expect(rubberAtEdge(limit + 2, size)).toBe(true);
    expect(rubberBand(limit + 2, size)).toBeGreaterThan(rubberBand(limit - 2, size));
  });
  it('is false for a size of 0', () => {
    expect(rubberAtEdge(500, 0)).toBe(false);
  });
});

describe('dropEdge', () => {
  it('is true for the first and last position only', () => {
    expect(dropEdge(0, 4)).toBe(true);
    expect(dropEdge(3, 4)).toBe(true);
    expect(dropEdge(1, 4)).toBe(false);
    expect(dropEdge(2, 4)).toBe(false);
  });
  it('is false for a single exercise', () => {
    expect(dropEdge(0, 1)).toBe(false);
  });
});

describe('parseHaptics', () => {
  it('defaults to on', () => {
    expect(parseHaptics(undefined)).toBe(true);
    expect(parseHaptics('x')).toBe(true);
    expect(parseHaptics([false])).toBe(true);
    expect(parseHaptics({ restSound: false })).toBe(true);
    expect(parseHaptics({ haptics: 'no' })).toBe(true);
  });
  it('reads the boolean', () => {
    expect(parseHaptics({ haptics: false })).toBe(false);
    expect(parseHaptics({ haptics: true })).toBe(true);
  });
});

describe('native.edge', () => {
  it('sends a light impact and respects setEdgeHaptics', async () => {
    const { bridge, calls } = fake();
    const n = createNative(bridge);
    await n.edge();
    expect(calls).toEqual([['Haptics', 'impact', { style: 'LIGHT' }]]);
    n.setEdgeHaptics(false);
    await n.edge();
    expect(calls).toHaveLength(1);
    n.setEdgeHaptics(true);
    await n.edge();
    expect(calls).toHaveLength(2);
  });
  it('is a no-op without a bridge', async () => {
    await expect(createNative(null).edge()).resolves.toBeUndefined();
  });
});
