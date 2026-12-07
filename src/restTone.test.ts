import { describe, expect, it } from 'vitest';
import { createNative, native, type Bridge } from './native';
import { REST_TONE_GRACE_MS, restToneDue } from './restTone';

type Call = [string, string, unknown];

function fakeBridge(available?: (name: string) => boolean, fail = false): Bridge & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    nativePromise(plugin, method, options) {
      calls.push([plugin, method, options]);
      return fail ? Promise.reject(new Error('nope')) : Promise.resolve({});
    },
    ...(available ? { isPluginAvailable: available } : {}),
  };
}
const rest = (n: string) => n === 'RestSound';

describe('restToneDue', () => {
  it('is true from the end up to 2 s late only', () => {
    expect(REST_TONE_GRACE_MS).toBe(2000);
    expect(restToneDue(5000, 5000)).toBe(true);
    expect(restToneDue(5000, 7000)).toBe(true);
    expect(restToneDue(5000, 7001)).toBe(false);
    expect(restToneDue(5000, 4999)).toBe(false);
    expect(restToneDue(5000, 35000)).toBe(false);
  });
});

describe('scheduleTone / cancelTone', () => {
  it('schedules with the plugin', () => {
    const b = fakeBridge(rest);
    expect(createNative(b).scheduleTone(10_000, 1000)).toBe(true);
    expect(b.calls).toEqual([['RestSound', 'schedule', { endsAt: 10_000 }]]);
  });

  it('cancels when the end has passed', () => {
    const b = fakeBridge(rest);
    expect(createNative(b).scheduleTone(1000, 1000)).toBe(false);
    expect(b.calls).toHaveLength(1);
    expect(b.calls[0].slice(0, 2)).toEqual(['RestSound', 'cancel']);
  });

  it('does nothing without plugin or bridge', () => {
    const none = fakeBridge();
    const other = fakeBridge((n) => n === 'RestActivity');
    for (const n of [createNative(none), createNative(other), createNative(null), native]) {
      expect(n.scheduleTone(10_000, 1000)).toBe(false);
      n.cancelTone();
    }
    expect(none.calls).toEqual([]);
    expect(other.calls).toEqual([]);
  });

  it('cancelTone calls RestSound.cancel once', () => {
    const b = fakeBridge(rest);
    createNative(b).cancelTone();
    expect(b.calls).toHaveLength(1);
    expect(b.calls[0].slice(0, 2)).toEqual(['RestSound', 'cancel']);
  });

  it('swallows rejections', async () => {
    const b = fakeBridge(rest, true);
    const n = createNative(b);
    expect(n.scheduleTone(10_000, 1000)).toBe(true);
    n.cancelTone();
    await new Promise((r) => setTimeout(r, 0));
    expect(b.calls).toHaveLength(2);
  });
});
