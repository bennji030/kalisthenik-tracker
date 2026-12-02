import { describe, expect, it } from 'vitest';
import { handle } from './handler';
import { kvStore, type KVNamespace } from './store';
import { parseDayValues } from './validate';

const TOKEN = 'test-token-not-real';
const BASE = 'https://server.example';

/** In-memory KV, small enough that list() never pages. */
function fakeKv(): KVNamespace {
  const data = new Map<string, string>();
  return {
    async get(key) {
      return data.get(key) ?? null;
    },
    async put(key, value) {
      data.set(key, value);
    },
    async delete(key) {
      data.delete(key);
    },
    async list(options) {
      const names = [...data.keys()].filter((k) => k.startsWith(options?.prefix ?? '')).sort();
      return { keys: names.map((name) => ({ name })), list_complete: true };
    },
  };
}

describe('parseDayValues with carbs and fat', () => {
  it('accepts them, alone or with the other fields', () => {
    expect(parseDayValues('{"carbsG":250.5,"fatG":70}')).toEqual({ carbsG: 250.5, fatG: 70 });
    expect(parseDayValues('{"steps":8123,"kcal":2010.5,"proteinG":150,"carbsG":0,"fatG":1000}'))
      .toEqual({ steps: 8123, kcal: 2010.5, proteinG: 150, carbsG: 0, fatG: 1000 });
  });
  it('still accepts bodies without them', () => {
    expect(parseDayValues('{"steps":8123,"kcal":2010.5,"proteinG":150}')).toEqual({ steps: 8123, kcal: 2010.5, proteinG: 150 });
  });
  it('checks the range 0 to 1000', () => {
    expect(parseDayValues('{"carbsG":1001}')).toBeNull();
    expect(parseDayValues('{"carbsG":-1}')).toBeNull();
    expect(parseDayValues('{"fatG":-1}')).toBeNull();
    expect(parseDayValues('{"fatG":1000.1}')).toBeNull();
    expect(parseDayValues('{"fatG":"70"}')).toBeNull();
  });
  it('still rejects other keys', () => {
    expect(parseDayValues('{"carbsG":250,"sugarG":30}')).toBeNull();
  });
});

describe('PUT and GET with carbs and fat', () => {
  const kv = fakeKv();
  const send = (method: string, path: string, body?: string) =>
    handle(new Request(BASE + path, { method, headers: { Authorization: `Bearer ${TOKEN}` }, body }), { token: TOKEN, store: kvStore(kv) });

  it('returns them after proteinG', async () => {
    const put = await send('PUT', '/v1/days/2026-11-20', JSON.stringify({ fatG: 70, carbsG: 250.5, proteinG: 150, kcal: 2010.5, steps: 8123 }));
    expect(put.status).toBe(204);
    const res = await send('GET', '/v1/days?since=2026-11-20');
    expect(res.status).toBe(200);
    const { days } = (await res.json()) as { days: Record<string, unknown>[] };
    expect(days).toEqual([{ date: '2026-11-20', steps: 8123, kcal: 2010.5, proteinG: 150, carbsG: 250.5, fatG: 70 }]);
    expect(Object.keys(days[0])).toEqual(['date', 'steps', 'kcal', 'proteinG', 'carbsG', 'fatG']);
  });
  it('leaves them out when they were not sent', async () => {
    expect((await send('PUT', '/v1/days/2026-11-21', '{"steps":9000}')).status).toBe(204);
    const res = await send('GET', '/v1/days?since=2026-11-21');
    const { days } = (await res.json()) as { days: Record<string, unknown>[] };
    expect(Object.keys(days[0])).toEqual(['date', 'steps']);
  });
});
