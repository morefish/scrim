import { afterEach, describe, expect, it, vi } from 'vitest';
import { ASK_EARLY, takeEarly } from './early';
import { dayKey, dayRange } from './format';

const run = (pathname: string, fetch: (url: string) => Promise<unknown>) => {
  const window: { __early?: Record<string, unknown> } = {};
  new Function('window', 'location', 'fetch', ASK_EARLY)(window, { pathname }, fetch);
  vi.stubGlobal('window', window);
  return window;
};

describe('the early requests of the home page', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('asks for the addresses the home page asks for, on any day of the year', () => {
    vi.useFakeTimers();
    for (const t of [new Date(2026, 11, 27, 9), new Date(2026, 11, 31, 23, 59), new Date(2027, 2, 14, 0, 1), new Date(2027, 10, 7, 12)]) {
      vi.setSystemTime(t);
      const asked: string[] = [];
      run('/', (u) => { asked.push(u); return Promise.resolve(null); });
      const { from, to } = dayRange(dayKey(t));
      expect(asked).toEqual(['/api/live', `/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`]);
    }
  });

  it('asks for nothing on another page', () => {
    const asked: string[] = [];
    run('/match/1', (u) => { asked.push(u); return Promise.resolve(null); });
    expect(asked).toEqual([]);
    expect(takeEarly('/api/live')).toBeNull();
  });

  it('gives an answer once, and not when it is old', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 27, 9));
    run('/', (u) => Promise.resolve(u));
    await expect(takeEarly('/api/live')).resolves.toBe('/api/live');
    expect(takeEarly('/api/live')).toBeNull();
    run('/', (u) => Promise.resolve(u));
    vi.setSystemTime(new Date(2026, 11, 27, 9, 1));
    expect(takeEarly('/api/live')).toBeNull();
  });

  it('forgets a request that failed', async () => {
    run('/', () => Promise.reject(new Error('offline')));
    await expect(takeEarly('/api/live')).resolves.toBeNull();
  });
});
