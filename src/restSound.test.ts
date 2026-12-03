import { describe, expect, it } from 'vitest';
import { createNative, native, type Bridge } from './native';
import { beepWav, successWav } from './lockScreen';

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

describe('playSound', () => {
  it('calls the RestSound plugin and returns true', () => {
    const b = fakeBridge((n) => n === 'RestSound');
    const n = createNative(b);
    expect(n.playSound('rest')).toBe(true);
    expect(n.playSound('success')).toBe(true);
    expect(b.calls).toEqual([
      ['RestSound', 'play', { file: 'rest' }],
      ['RestSound', 'play', { file: 'success' }],
    ]);
  });

  it('returns false and calls nothing without the plugin', () => {
    const none = fakeBridge();
    const other = fakeBridge((n) => n === 'RestActivity');
    expect(createNative(null).playSound('rest')).toBe(false);
    expect(createNative(none).playSound('rest')).toBe(false);
    expect(createNative(other).playSound('success')).toBe(false);
    expect(none.calls).toEqual([]);
    expect(other.calls).toEqual([]);
    expect(native.playSound('rest')).toBe(false);
  });

  it('swallows a rejecting play', async () => {
    const b = fakeBridge((n) => n === 'RestSound', true);
    expect(createNative(b).playSound('rest')).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(b.calls).toHaveLength(1);
  });
});

describe('successWav', () => {
  it('is a valid mono 16-bit WAV of about 0.75 s, not silent, unlike beepWav', () => {
    const w = successWav();
    const v = new DataView(w.buffer);
    const tag = (o: number) => String.fromCharCode(...w.slice(o, o + 4));
    expect(tag(0)).toBe('RIFF');
    expect(tag(8)).toBe('WAVE');
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint16(34, true)).toBe(16);
    const dataLen = v.getUint32(40, true);
    expect(w.length).toBe(44 + dataLen);
    expect(v.getUint32(4, true)).toBe(36 + dataLen);
    const rate = v.getUint32(24, true);
    expect(dataLen / 2 / rate).toBeCloseTo(0.75, 2);
    let peak = 0;
    for (let i = 44; i < w.length; i += 2) peak = Math.max(peak, Math.abs(v.getInt16(i, true)));
    expect(peak).toBeGreaterThan(1000);
    expect(Array.from(w)).not.toEqual(Array.from(beepWav()));
  });
});
