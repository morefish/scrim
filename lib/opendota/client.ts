// The only file that talks to OpenDota. Server-side only. OpenDota needs no key.
// OpenDota allows 60 calls a minute and 3,000 a day from one caller, and our server is one caller for every visitor.
// So answers are kept in memory and shared, a finished game is asked for once a day at most, and a guard stops calls
// well before either limit. Everything from OpenDota is extra: when it is held back or fails, a page shows less, never an error.

import { remember } from '../cache';
import type { RawGame, RawHero, RawItem, RawProMatch, RawTeam, RawTeamMatch } from './raw';

const BASE = 'https://api.opendota.com/api';
const PER_MINUTE = 50;
const PER_DAY = 2500;

export class OpenDotaError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'OpenDotaError';
  }
}

/** When each call of the last 24 hours was made. */
let calls: number[] = [];

async function request<T>(path: string): Promise<T> {
  const now = Date.now();
  calls = calls.filter((t) => now - t < 86_400_000);
  if (calls.length >= PER_DAY) throw new OpenDotaError(`Held back ${path.split('?')[0]}: ${calls.length} OpenDota calls in the last 24 hours`, 429);
  if (calls.filter((t) => now - t < 60_000).length >= PER_MINUTE) throw new OpenDotaError(`Held back ${path.split('?')[0]}: ${PER_MINUTE} OpenDota calls in the last minute`, 429);
  calls.push(now);

  const res = await fetch(BASE + path, { headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(10_000) });
  // One line per real call, with what OpenDota says is left of its daily allowance.
  console.log(`[opendota] GET ${path} -> ${res.status} | ${res.headers.get('x-rate-limit-remaining-day') ?? '?'} left today | ${calls.length} in our last 24 hours`);
  if (!res.ok) throw new OpenDotaError(`OpenDota answered ${res.status} for ${path.split('?')[0]}`, res.status);
  return (await res.json()) as T;
}

/** "There is no such game" stays true. It is remembered as long as a good answer. */
const notFound = (err: unknown): boolean => err instanceof OpenDotaError && err.status === 404;

/**
 * Asks OpenDota at most once per `seconds` for the same path. `keep` trims the answer before it is remembered.
 * `keepFor` decides from the answer how long to keep it, in place of `seconds`.
 */
const get = <R, T = R>(path: string, seconds: number, keep: (raw: R) => T = (raw) => raw as unknown as T, keepFor?: (value: T) => number): Promise<T> =>
  remember(`opendota:${path}`, seconds, async () => keep(await request<R>(path)), notFound, keepFor);

/** The latest 100 finished pro games, newest first: about three days. Refreshed every five minutes. */
export function fetchProMatches(): Promise<RawProMatch[]> {
  return get<RawProMatch[]>('/proMatches', 300, (rows) =>
    rows.map(({ match_id, start_time, radiant_name, dire_name }) => ({ match_id, start_time, radiant_name, dire_name })));
}

/** OpenDota's 1,000 best-rated teams, to find a team's OpenDota number by its name. Refreshed once a day. */
export function fetchTeams(): Promise<RawTeam[]> {
  return get<RawTeam[]>('/teams', 86_400, (rows) =>
    rows.map(({ team_id, name, tag, last_match_time }) => ({ team_id, name, tag, last_match_time })));
}

/** Every game of one team that OpenDota has, newest first. Refreshed every hour. */
export function fetchTeamMatches(teamId: number): Promise<RawTeamMatch[]> {
  return get<RawTeamMatch[]>(`/teams/${teamId}/matches`, 3600, (rows) =>
    rows.map(({ match_id, start_time, radiant, opposing_team_name }) => ({ match_id, start_time, radiant, opposing_team_name })));
}

/**
 * One finished game. It does not change, so it is asked for at most once a day.
 * An answer with no draft may have come before OpenDota had read the game: it is kept 10 minutes only.
 */
export function fetchGame(matchId: number): Promise<RawGame> {
  return get<RawGame>(`/matches/${matchId}`, 86_400, (g) => ({
    match_id: g.match_id,
    start_time: g.start_time,
    duration: g.duration,
    radiant_win: g.radiant_win,
    radiant_score: g.radiant_score,
    dire_score: g.dire_score,
    radiant_name: g.radiant_name ?? null,
    dire_name: g.dire_name ?? null,
    radiant_team: g.radiant_team ? { name: g.radiant_team.name ?? null } : null,
    dire_team: g.dire_team ? { name: g.dire_team.name ?? null } : null,
    picks_bans: g.picks_bans?.map(({ is_pick, hero_id, team, order }) => ({ is_pick, hero_id, team, order })) ?? null,
    players: (g.players ?? []).map(({ isRadiant, hero_id, kills, deaths, assists, name, item_0, item_1, item_2, item_3, item_4, item_5, item_neutral }) =>
      ({ isRadiant, hero_id, kills, deaths, assists, name: name ?? null, item_0, item_1, item_2, item_3, item_4, item_5, item_neutral })),
  }), (g) => (g.picks_bans?.length ? 86_400 : 600));
}

/** Every hero, with its name and pictures, by its number. Refreshed once a day. */
export function fetchHeroes(): Promise<Record<string, RawHero>> {
  return get<Record<string, RawHero>, Record<string, RawHero>>('/constants/heroes', 86_400, (all) =>
    Object.fromEntries(Object.values(all).map(({ id, localized_name, img, icon }) => [id, { id, localized_name, img: img ?? null, icon: icon ?? null }])));
}

/** Every item, with its name and picture, by its number (OpenDota lists them by inner name). About 350 KB, kept trimmed. Refreshed once a day. */
export function fetchItems(): Promise<Record<string, RawItem>> {
  return get<Record<string, RawItem>, Record<string, RawItem>>('/constants/items', 86_400, (all) =>
    Object.fromEntries(Object.values(all).filter((i) => typeof i.id === 'number').map(({ id, dname, img }) => [id, { id, dname: dname ?? null, img: img ?? null }])));
}
