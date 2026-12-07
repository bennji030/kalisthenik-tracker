import { describe, expect, it } from 'vitest';
import { createNative, type Bridge } from './native';

type Call = [string, string, unknown];

function fakeBridge(fail = false): Bridge & { calls: Call[] } {
  const calls: Call[] = [];
  return {
    calls,
    nativePromise(plugin, method, options) {
      calls.push([plugin, method, options]);
      return fail ? Promise.reject(new Error('nope')) : Promise.resolve({});
    },
  };
}

const removal: Call = ['LocalNotifications', 'removeDeliveredNotifications', { notifications: [{ id: '1' }] }];

describe('clearRestNotices', () => {
  it('removes the delivered notification with the string id', async () => {
    const b = fakeBridge();
    await createNative(b).clearRestNotices();
    expect(b.calls).toEqual([removal]);
  });

  it('is a no-op without a bridge', async () => {
    await expect(createNative(null).clearRestNotices()).resolves.toBeUndefined();
  });

  it('swallows errors', async () => {
    await expect(createNative(fakeBridge(true)).clearRestNotices()).resolves.toBeUndefined();
  });

  it('runs after cancelRest', async () => {
    const b = fakeBridge();
    const n = createNative(b);
    void n.cancelRest();
    await n.clearRestNotices();
    expect(b.calls.map((c) => c[1])).toEqual(['cancel', 'removeDeliveredNotifications']);
  });

  it('runs before scheduleRest', async () => {
    const b = fakeBridge();
    const n = createNative(b);
    void n.clearRestNotices();
    await n.scheduleRest(5000, 'Klimmzüge', true, 0);
    expect(b.calls.map((c) => c[1])).toEqual(['removeDeliveredNotifications', 'schedule']);
  });

  it('cancelRest alone only cancels', async () => {
    const b = fakeBridge();
    await createNative(b).cancelRest();
    expect(b.calls.map((c) => c[1])).toEqual(['cancel']);
  });
});
