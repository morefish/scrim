// The only file that talks to Cito (cs2-api.org): the maps and player stats of the biggest finished CS2 matches. Server-side only.
// Cito's free plan allows 500 calls a month, 200 a day, and 10 a minute, for every visitor together.
// So its answers are trimmed and kept in Next's shared cache (`unstable_cache`): on Vercel that cache is shared by every server
// instance and kept through new deploys, unlike the memory of lib/cache.ts. A guard stops calls well before Cito's limits.
// Everything from Cito is extra: when it is held back or fails, a page shows less, never an error.
// The key (CITO_API_KEY) is sent to Cito only, in a header. It is never logged, and it is not part of what is cached.

import { unstable_cache } from 'next/cache';
import { remember } from '../cache';
import type { RawCitoMatch, RawMap, RawMapPlayer, RawVeto } from './raw';

const BASE = 'https://api.citoapi.com/api/v1';
const PER_MINUTE = 8;
const PER_DAY = 60;
/** No call once Cito's latest answer said fewer calls than this are left this month. Checked again after an hour. */
const FLOOR = 50;
const DAY = 86_400;

export class CitoError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'CitoError';
  }
}

/** Whether a key is set. Without one the site does not ask Cito at all. */
export const citoReady = (): boolean => !!process.env.CITO_API_KEY;

/** When each call of the last 24 hours was made, on this server instance. */
let calls: number[] = [];
/** The calls left this month, as Cito's latest answer gave them, and when. */
let left: { n: number; at: number } | null = null;

async function request<T>(path: string): Promise<T> {
  const key = process.env.CITO_API_KEY;
  if (!key) throw new CitoError('CITO_API_KEY is not set', 503);
  const now = Date.now();
  const what = path.split('?')[0];
  if (left && left.n < FLOOR && now - left.at < 3_600_000) throw new CitoError(`Held back ${what}: Cito said ${left.n} calls are left this month`, 429);
  calls = calls.filter((t) => now - t < DAY * 1000);
  if (calls.length >= PER_DAY) throw new CitoError(`Held back ${what}: ${calls.length} Cito calls in the last 24 hours`, 429);
  if (calls.filter((t) => now - t < 60_000).length >= PER_MINUTE) throw new CitoError(`Held back ${what}: ${PER_MINUTE} Cito calls in the last minute`, 429);
  calls.push(now);

  const res = await fetch(BASE + path, { headers: { Accept: 'application/json', 'x-api-key': key }, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  const n = Number(res.headers.get('x-cito-credits-remaining') ?? NaN);
  if (Number.isFinite(n)) left = { n, at: now };
  // One line per real call, with what Cito says is left of the month.
  console.log(`[cito] GET ${path} -> ${res.status} | ${left ? left.n : '?'} left this month | ${calls.length} in our last 24 hours`);
  if (!res.ok) throw new CitoError(`Cito answered ${res.status} for ${what}`, res.status);
  return (await res.json()) as T;
}

/** A finished match's maps that are not all in Cito's data yet. Kept in memory for 30 minutes, never in the shared cache. */
const notYet = (err: unknown): boolean => err instanceof CitoError && err.status === 425;

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
type Obj = Record<string, unknown>;
const rows = (answer: unknown): Obj[] => {
  const data = (answer as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data.filter((r) => r && typeof r === 'object') as Obj[]) : [];
};

function trimMatch(r: Obj): RawCitoMatch | null {
  const id = str(r.id);
  if (!id) return null;
  const veto = Array.isArray(r.vetoOrder) ? (r.vetoOrder as Obj[]) : [];
  return {
    id,
    startsAt: str(r.startsAt),
    status: str(r.status) ?? '',
    team1Id: str(r.team1Id),
    team2Id: str(r.team2Id),
    team1Name: str(r.team1Name),
    team2Name: str(r.team2Name),
    team1Tag: str((r.team1 as Obj | null)?.teamTag),
    team2Tag: str((r.team2 as Obj | null)?.teamTag),
    team1Score: num(r.team1Score),
    team2Score: num(r.team2Score),
    winnerTeamId: str(r.winnerTeamId),
    veto: veto.map((v): RawVeto => ({ order: num(v.order) ?? 0, action: str(v.action) ?? '', teamId: str(v.teamId), mapName: str(v.mapName) ?? str(v.map) })),
  };
}

const halves = (v: unknown): number[] | null => (Array.isArray(v) && v.every((x) => num(x) !== null) ? (v as number[]) : null);

function trimMap(m: Obj): RawMap {
  const players = Array.isArray(m.playerStats) ? (m.playerStats as Obj[]) : [];
  return {
    mapNumber: num(m.mapNumber) ?? 0,
    mapName: str(m.mapName),
    status: str(m.status) ?? '',
    team1Score: num(m.team1Score),
    team2Score: num(m.team2Score),
    team1Halves: halves(m.team1Halves),
    team2Halves: halves(m.team2Halves),
    winnerTeamId: str(m.winnerTeamId),
    pickTeamId: str(m.pickTeamId),
    playerStats: players.map((p): RawMapPlayer => ({
      playerName: str(p.playerName), teamId: str(p.teamId), kills: num(p.kills), deaths: num(p.deaths), adr: num(p.adr), rating: num(p.rating),
    })),
  };
}

/** Every played map has its score and ten players. */
export const complete = (maps: RawMap[]): boolean => {
  const played = maps.filter((m) => m.status === 'completed');
  return played.length > 0 && played.every((m) => m.team1Score !== null && m.team2Score !== null && m.playerStats.length >= 10);
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MATCH_ID = /^cs2-match-\d+$/;

/**
 * Cito's CS2 matches from one UTC day to another (both whole days, as "2026-12-10"), trimmed. Used to find Cito's number for a match.
 * `past`: the days are over, and their list is kept 30 days (Cito's free plan reaches 30 days back). Otherwise it is kept 2 hours.
 */
export function fetchDays(from: string, to: string, past: boolean): Promise<RawCitoMatch[]> {
  if (!DATE.test(from) || !DATE.test(to)) return Promise.reject(new CitoError(`Not a day: ${from} to ${to}`, 400));
  return remember(`cito:days:${from}:${to}`, 600, () =>
    unstable_cache(
      async () => rows(await request<unknown>(`/cs2/matches?from=${from}&to=${to}&limit=200`)).flatMap((r) => trimMatch(r) ?? []),
      ['cito-days', from, to],
      { revalidate: past ? 30 * DAY : 7200 },
    )());
}

/**
 * The maps of one finished match, with each player's line, trimmed. A finished match does not change: kept 30 days.
 * Until `final`, an answer with a played map that misses its score or players is not kept anywhere but here, for 30 minutes:
 * Cito may still be reading the match. Once final (6 hours after the end), whatever Cito has is kept.
 */
export function fetchMaps(id: string, final: boolean): Promise<RawMap[]> {
  if (!MATCH_ID.test(id)) return Promise.reject(new CitoError(`Not a Cito match: ${id}`, 400));
  return remember(`cito:maps:${id}`, 1800, () =>
    unstable_cache(
      async () => {
        const maps = rows(await request<unknown>(`/cs2/matches/${id}/maps`)).map(trimMap);
        if (!final && !complete(maps)) throw new CitoError(`Cito's maps of ${id} are not complete yet`, 425);
        return maps;
      },
      ['cito-maps', id],
      { revalidate: 30 * DAY },
    )(), notYet);
}
