import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { remember } from './cache';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('remember', () => {
  it('loads once when six callers arrive together', async () => {
    const load = vi.fn(async () => 'scores');
    const answers = await Promise.all(Array.from({ length: 6 }, () => remember('together', 30, load)));
    expect(answers).toEqual(Array(6).fill('scores'));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('keeps an answer until it expires, then loads a fresh one', async () => {
    let n = 0;
    const load = vi.fn(async () => ++n);
    expect(await remember('expiry', 30, load)).toBe(1);
    vi.advanceTimersByTime(29_000);
    expect(await remember('expiry', 30, load)).toBe(1);
    vi.advanceTimersByTime(2_000);
    expect(await remember('expiry', 30, load)).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('never hands out an expired answer', async () => {
    let n = 0;
    const load = async () => ++n;
    await remember('fresh', 30, load);
    vi.advanceTimersByTime(3_600_000);
    expect(await remember('fresh', 30, load)).toBe(2);
  });

  it('retries a failed load after 10 seconds, not before', async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error('down')).mockResolvedValue('back');
    await expect(remember('failure', 300, load)).rejects.toThrow('down');
    vi.advanceTimersByTime(5_000);
    await expect(remember('failure', 300, load)).rejects.toThrow('down');
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(6_000);
    expect(await remember('failure', 300, load)).toBe('back');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keeps a failure that is an answer ("no such thing") as long as a good answer', async () => {
    const missing = Object.assign(new Error('not found'), { status: 404 });
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(missing).mockResolvedValue('found');
    const settled = (err: unknown) => (err as { status?: number }).status === 404;
    await expect(remember('settled', 300, load, settled)).rejects.toThrow('not found');
    vi.advanceTimersByTime(60_000);
    await expect(remember('settled', 300, load, settled)).rejects.toThrow('not found');
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(241_000);
    expect(await remember('settled', 300, load, settled)).toBe('found');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keeps an answer as long as the answer itself says, when asked to', async () => {
    let n = 0;
    const load = vi.fn(async () => ({ n: ++n, done: n > 1 }));
    const keepFor = (v: { done: boolean }) => (v.done ? 3600 : 60);
    // The first answer is not done: kept 60 seconds, not 3,600.
    expect((await remember('by-answer', 3600, load, undefined, keepFor)).n).toBe(1);
    vi.advanceTimersByTime(61_000);
    // The second is done: kept an hour.
    expect((await remember('by-answer', 3600, load, undefined, keepFor)).n).toBe(2);
    vi.advanceTimersByTime(3_000_000);
    expect((await remember('by-answer', 3600, load, undefined, keepFor)).n).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('keeps different keys apart', async () => {
    expect(await remember('key-a', 30, async () => 'a')).toBe('a');
    expect(await remember('key-b', 30, async () => 'b')).toBe('b');
  });
});
