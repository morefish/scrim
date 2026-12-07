import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseTeamIds, rangeAllowed, refreshSeconds, selectMatches, utcDays } from './matches';
import { toMatch } from './pandascore/normalize';
import type { RawMatch } from './pandascore/raw';

const load = (name: string): RawMatch[] => JSON.parse(readFileSync(new URL(`../fixtures/pandascore/${name}`, import.meta.url), 'utf8')) as RawMatch[];

const CAPTURED = new Date('2026-12-06T00:33:00Z');
const running = load('matches-running.json').map(toMatch);
const upcoming = load('matches-upcoming.json').map(toMatch);
const past = load('matches-past.json').map(toMatch);

describe('utcDays', () => {
  it('gives one day for a UTC-aligned day', () => {
    expect(utcDays(new Date('2026-12-06T00:00:00Z'), new Date('2026-12-07T00:00:00Z'))).toEqual(['2026-12-06']);
  });

  it('gives two days for a local day that straddles UTC midnight', () => {
    // Saturday 5 December in US Pacific time.
    expect(utcDays(new Date('2026-12-05T08:00:00Z'), new Date('2026-12-06T08:00:00Z'))).toEqual(['2026-12-05', '2026-12-06']);
  });
});

describe('rangeAllowed', () => {
  const now = new Date('2026-12-06T19:00:00Z');
  const hours = (n: number) => new Date(now.getTime() + n * 3_600_000);

  it('accepts every day the day buttons can ask for', () => {
    expect(rangeAllowed(hours(-19), hours(5), now)).toBe(true); // today
    expect(rangeAllowed(hours(-48), hours(-24), now)).toBe(true); // yesterday, asked late in the evening
    expect(rangeAllowed(hours(73), hours(98), now)).toBe(true); // three days ahead, on a 25-hour day
    expect(rangeAllowed(hours(0), hours(23), now)).toBe(true); // a 23-hour day
  });

  it('refuses ranges that are too long, too far away, backwards, or not dates', () => {
    expect(rangeAllowed(hours(0), hours(27), now)).toBe(false);
    expect(rangeAllowed(hours(-24 * 30), hours(-24 * 29), now)).toBe(false);
    expect(rangeAllowed(hours(24 * 30), hours(24 * 31), now)).toBe(false);
    expect(rangeAllowed(hours(5), hours(0), now)).toBe(false);
    expect(rangeAllowed(new Date('nonsense'), hours(5), now)).toBe(false);
    expect(rangeAllowed(hours(0), new Date('nonsense'), now)).toBe(false);
  });
});

describe('parseTeamIds', () => {
  it('reads a list of team numbers, sorted and without repeats', () => {
    expect(parseTeamIds('3216,1669,3216')).toEqual([1669, 3216]);
    expect(parseTeamIds('7')).toEqual([7]);
  });

  it('refuses anything else', () => {
    expect(parseTeamIds(null)).toBeNull();
    expect(parseTeamIds('')).toBeNull();
    expect(parseTeamIds('1,,2')).toBeNull();
    expect(parseTeamIds('1,abc')).toBeNull();
    expect(parseTeamIds('1&filter[status]=running')).toBeNull();
    expect(parseTeamIds(Array.from({ length: 31 }, (_, i) => i + 1).join(','))).toBeNull();
    expect(parseTeamIds(Array.from({ length: 30 }, (_, i) => i + 1).join(','))).toHaveLength(30);
  });
});

describe('refreshSeconds', () => {
  it('refreshes days near now every minute and far days every five minutes', () => {
    expect(refreshSeconds('2026-12-06', CAPTURED)).toBe(60);
    expect(refreshSeconds('2026-12-05', CAPTURED)).toBe(60);
    expect(refreshSeconds('2026-12-07', CAPTURED)).toBe(60);
    expect(refreshSeconds('2026-12-12', CAPTURED)).toBe(300);
    expect(refreshSeconds('2026-11-28', CAPTURED)).toBe(300);
  });
});

describe('selectMatches', () => {
  const from = new Date('2026-12-05T08:00:00Z');
  const to = new Date('2026-12-06T08:00:00Z');

  it('keeps only matches that start inside the range, in start order, with no stale rows', () => {
    const picked = selectMatches([past, upcoming, running], from, to, CAPTURED);
    expect(picked.length).toBeGreaterThan(50);
    for (const m of picked) {
      const t = Date.parse(m.startsAt as string);
      expect(t).toBeGreaterThanOrEqual(from.getTime());
      expect(t).toBeLessThan(to.getTime());
    }
    expect(picked.map((m) => m.startsAt)).toEqual([...picked.map((m) => m.startsAt)].sort());
    expect(new Set(picked.map((m) => m.id)).size).toBe(picked.length);
    expect(picked.some((m) => m.status === 'live')).toBe(true);
  });

  it('lets the later list win when a match is in both', () => {
    const live = running.find((m) => m.id === 1834890);
    expect(live).toBeDefined();
    if (!live) return;
    const older = { ...live, status: 'upcoming' as const, sides: live.sides.map((s) => ({ ...s, score: 0 })) };
    const picked = selectMatches([[older], [live]], from, to, CAPTURED);
    expect(picked).toHaveLength(1);
    expect(picked[0].status).toBe('live');
    expect(picked[0].sides.map((s) => s.score)).toEqual([1, 2]);
  });
});
