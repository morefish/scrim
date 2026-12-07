// Matches for a time range, in our own shape. This is what pages and API routes call.

import { fetchDay, fetchRunning, fetchTeamsMatches } from './pandascore/client';
import { isStale, toMatch } from './pandascore/normalize';
import type { Match } from './types';

const DAY = 86_400_000;

/** The UTC days ("2026-12-06") that a time range touches. One local day touches at most two. */
export function utcDays(from: Date, to: Date): string[] {
  const days: string[] = [];
  for (let t = Math.floor(from.getTime() / DAY) * DAY; t < to.getTime(); t += DAY) days.push(new Date(t).toISOString().slice(0, 10));
  return days;
}

/**
 * The range the home page can ask for: one local day (23 to 25 hours long), from yesterday to three days ahead.
 * Anything wider is refused. Otherwise one visitor could make the server walk through months of days
 * and use up the hourly allowance from PandaScore.
 */
export function rangeAllowed(from: Date, to: Date, now: Date): boolean {
  const span = to.getTime() - from.getTime();
  const ahead = from.getTime() - now.getTime();
  return span > 0 && span <= 26 * 3_600_000 && ahead >= -3 * DAY && ahead <= 4 * DAY;
}

/** Days close to now change often, so they refresh every minute. Other days refresh every five minutes. */
export function refreshSeconds(day: string, now: Date): number {
  const start = Date.parse(`${day}T00:00:00Z`);
  return now.getTime() > start - DAY && now.getTime() < start + 2 * DAY ? 60 : 300;
}

/**
 * Merges lists of matches. When a match is in more than one list, the later list wins,
 * so the fresher "live" list goes last. Drops stale rows, keeps matches that start inside the range, sorts by start.
 */
export function selectMatches(lists: Match[][], from: Date, to: Date, now: Date): Match[] {
  const byId = new Map<number, Match>();
  for (const list of lists) for (const m of list) byId.set(m.id, m);
  return [...byId.values()]
    .filter((m) => m.startsAt !== null && !isStale(m, now))
    .filter((m) => { const t = Date.parse(m.startsAt as string); return t >= from.getTime() && t < to.getTime(); })
    .sort((a, b) => (a.startsAt as string).localeCompare(b.startsAt as string) || a.id - b.id);
}

/** Every match being played right now, whenever it started. */
export async function getLive(now: Date = new Date()): Promise<Match[]> {
  return (await fetchRunning())
    .map(toMatch)
    .filter((m) => m.status === 'live' && !isStale(m, now))
    .sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? '') || a.id - b.id);
}

/** Team ids from a query string such as "1669,3216". Null unless it is 1 to 30 whole numbers. Sorted, without repeats. */
export function parseTeamIds(text: string | null): number[] | null {
  if (!text || !/^\d{1,9}(,\d{1,9}){0,29}$/.test(text)) return null;
  return [...new Set(text.split(',').map(Number))].sort((a, b) => a - b);
}

/** The coming matches and latest results of a set of teams. This is what "Your teams" uses for teams that do not play today. */
export async function getTeamMatches(ids: number[], now: Date = new Date()): Promise<Match[]> {
  const { next, last } = await fetchTeamsMatches(ids);
  return [...next, ...last].map(toMatch).filter((m) => !isStale(m, now));
}

export async function getMatches(from: Date, to: Date, now: Date = new Date()): Promise<Match[]> {
  const [running, ...days] = await Promise.all([fetchRunning(), ...utcDays(from, to).map((d) => fetchDay(d, refreshSeconds(d, now)))]);
  return selectMatches([...days.map((d) => d.map(toMatch)), running.map(toMatch)], from, to, now);
}
