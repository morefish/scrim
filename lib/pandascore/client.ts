// The only file that talks to PandaScore. Server-side only: it reads the secret token.
// Answers are kept in memory for a set number of seconds and shared by every visitor,
// so the number of people using the site does not multiply the number of API calls.

import { remember } from '../cache';
import type { RawBracketMatch, RawMatch, RawPlayer, RawSerieFull, RawStanding, RawTeam, RawTournament } from './raw';

const BASE = 'https://api.pandascore.co';
const DAY = 86_400_000;

export class PandaScoreError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'PandaScoreError';
  }
}

interface Page<T> {
  data: T;
  total: number | null;
}

// How much of the hourly allowance (1,000 calls) PandaScore last said was used, and when it said so.
let used = 0;
let usedAt = 0;
/** Optional calls stop here, so that scores always keep a share of the allowance. */
const SPARE_LIMIT = 800;
/**
 * Past this, only the live list still calls PandaScore (Phase 8 security review). A stranger asking for every day the
 * schedule allows, as fast as the cache lets them, could otherwise reach 1,000, and PandaScore would then refuse the
 * live list too. The live list needs at most 120 calls an hour, so this leaves it a full hour.
 */
const LIVE_ONLY_LIMIT = 880;
const LIVE_LIST = '/matches/running';
/** Optional calls also have a share of their own: this many in any 60 minutes. A burst of searches cannot use up what scores need later. */
const OPTIONAL_PER_HOUR = 300;
/** When each optional call of the last 60 minutes was made. */
let optionalAt: number[] = [];

/**
 * `optional` marks calls the site can live without for a while: search, the matches of followed teams,
 * and the match, team, player, and event pages.
 * They are refused once most of the hour's allowance is gone, or once they have used their own share.
 * Scores are never refused.
 */
async function request<T>(path: string, optional = false): Promise<Page<T>> {
  const token = process.env.PANDASCORE_TOKEN;
  if (!token) throw new PandaScoreError('PANDASCORE_TOKEN is not set. See .env.example.', 500);
  if (!path.startsWith(LIVE_LIST) && used >= LIVE_ONLY_LIMIT && Date.now() - usedAt < 3_600_000) {
    throw new PandaScoreError(`Held back ${path.split('?')[0]}: ${used} of 1000 calls used this hour, the rest is kept for live scores`, 429);
  }
  if (optional) {
    const now = Date.now();
    optionalAt = optionalAt.filter((t) => now - t < 3_600_000);
    if (used >= SPARE_LIMIT && now - usedAt < 3_600_000) {
      throw new PandaScoreError(`Held back ${path.split('?')[0]}: ${used} of 1000 calls used this hour`, 429);
    }
    if (optionalAt.length >= OPTIONAL_PER_HOUR) {
      throw new PandaScoreError(`Held back ${path.split('?')[0]}: search, followed teams, and pages have used their ${OPTIONAL_PER_HOUR} calls for this hour`, 429);
    }
    optionalAt.push(now);
  }

  const res = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  const count = Number(res.headers.get('x-rate-limit-used'));
  if (Number.isFinite(count) && res.headers.has('x-rate-limit-used')) { used = count; usedAt = Date.now(); }
  // One line per real call, with how much of the hourly allowance is used. The token is in a header, never in the path.
  console.log(`[pandascore] GET ${path} -> ${res.status} | ${res.headers.get('x-rate-limit-used') ?? '?'} of 1000 used this hour`);
  if (!res.ok) throw new PandaScoreError(`PandaScore answered ${res.status} for ${path.split('?')[0]}`, res.status);

  const total = res.headers.get('x-total');
  return { data: (await res.json()) as T, total: total ? Number(total) : null };
}

/** "There is no such team" will still be true in a minute. It is remembered as long as a good answer. */
const notFound = (err: unknown): boolean => err instanceof PandaScoreError && err.status === 404;

/** Asks PandaScore at most once per `seconds` for the same path, however many visitors ask. */
const get = <T>(path: string, seconds: number, optional = false) => remember(path, seconds, () => request<T>(path, optional), notFound);

/** Every match being played right now. Refreshed every 30 seconds. */
export async function fetchRunning(): Promise<RawMatch[]> {
  return (await get<RawMatch[]>('/matches/running?per_page=100', 30)).data;
}

/** Every event that is under way, with all of its stages. Refreshed every 15 minutes. */
export async function fetchRunningSeries(): Promise<RawSerieFull[]> {
  return (await get<RawSerieFull[]>('/series/running?per_page=100', 900)).data;
}

/** Events that have not started yet, soonest first. Refreshed every hour. */
export async function fetchUpcomingSeries(): Promise<RawSerieFull[]> {
  return (await get<RawSerieFull[]>('/series/upcoming?sort=begin_at&per_page=100', 3600)).data;
}

/**
 * Events that have ended, the most recently ended first (the Events card's Finished tab, 2026-12-16). Refreshed every hour.
 * 100 rows reached back 31 days when checked (scripts/verify-events.mjs); the tab needs 3.
 */
export async function fetchPastSeries(): Promise<RawSerieFull[]> {
  return (await get<RawSerieFull[]>('/series/past?sort=-end_at&per_page=100', 3600)).data;
}

/**
 * The coming matches and the latest results of a set of teams, in two calls. Refreshed every 15 minutes.
 * `ids` must already be sorted, so the same set of teams always shares one cached answer.
 */
export async function fetchTeamsMatches(ids: number[]): Promise<{ next: RawMatch[]; last: RawMatch[] }> {
  const list = ids.join(',');
  const [next, last] = await Promise.all([
    get<RawMatch[]>(`/matches/upcoming?filter[opponent_id]=${list}&sort=begin_at&per_page=50`, 900, true),
    get<RawMatch[]>(`/matches/past?filter[opponent_id]=${list}&filter[status]=finished&sort=-end_at&per_page=50`, 900, true),
  ]);
  return { next: next.data, last: last.data };
}

/**
 * Teams and players whose name contains the text. Not cached here: lib/search.ts keeps the trimmed result.
 * The most recently changed records come first, which puts active teams ahead of long-dead ones.
 * A short single word is also tried as a team's short name ("navi" finds Natus Vincere only that way).
 * `teamText` is what to look for in team names, when it differs from what was typed ("team spirit" looks for "spirit").
 */
export async function fetchSearch(text: string, teamText: string = text): Promise<{ teams: RawTeam[]; players: RawPlayer[] }> {
  const asShortName = !teamText.includes(' ') && teamText.length <= 8;
  const [byName, byShort, players] = await Promise.all([
    fetchTeamsNamed(teamText),
    asShortName ? request<RawTeam[]>(`/teams?search[acronym]=${encodeURIComponent(teamText)}&sort=-modified_at&per_page=50`, true) : null,
    request<RawPlayer[]>(`/players?search[name]=${encodeURIComponent(text)}&sort=-modified_at&per_page=50`, true),
  ]);
  const teams = new Map<number, RawTeam>();
  for (const t of [...byName, ...(byShort?.data ?? [])]) teams.set(t.id, t);
  return { teams: [...teams.values()], players: players.data };
}

/** Teams whose name contains the text, most recently changed first. Not cached here. */
export async function fetchTeamsNamed(text: string): Promise<RawTeam[]> {
  return (await request<RawTeam[]>(`/teams?search[name]=${encodeURIComponent(text)}&sort=-modified_at&per_page=50`, true)).data;
}

// The four calls behind a match page. All are optional calls: a match page can wait, scores cannot.
// A live match never needs the first one, because it is already in the running list.

/** One match by its number. Refreshed every minute. */
export async function fetchMatch(id: number): Promise<RawMatch> {
  return (await get<RawMatch>(`/matches/${id}`, 60, true)).data;
}

/** One stage, with the lineups its teams entered. Refreshed every hour. */
export async function fetchStage(id: number): Promise<RawTournament> {
  return (await get<RawTournament>(`/tournaments/${id}`, 3600, true)).data;
}

/**
 * The matches of one stage, in start order. Refreshed every ten minutes. Live scores in it are laid on top from the running list.
 * A league season can run past 100 matches, so up to three pages are read: the first 300 matches.
 * A longer stage than that is cut off at 300.
 */
export async function fetchStageMatches(id: number): Promise<RawMatch[]> {
  const rows: RawMatch[] = [];
  for (let page = 1; page <= 3; page++) {
    const { data, total } = await get<RawMatch[]>(`/matches?filter[tournament_id]=${id}&sort=begin_at&per_page=100&page=${page}`, 600, true);
    rows.push(...data);
    if (data.length < 100 || (total !== null && rows.length >= total)) break;
  }
  return rows;
}

/**
 * The finished matches two teams played against each other, latest first. Refreshed every hour.
 * It works the same for two solo players, by their own numbers.
 * PandaScore has no "both of these teams" filter. So this asks for the latest 100 finished matches of either team
 * and keeps the ones with both. An older meeting than that is not found.
 * Only the kept matches are remembered: the whole answer is about half a megabyte, and it would be held for an hour.
 */
export function fetchPastOf(a: number, b: number): Promise<RawMatch[]> {
  const pair = [a, b].sort((x, y) => x - y);
  const path = `/matches/past?filter[opponent_id]=${pair.join(',')}&filter[status]=finished&sort=-end_at&per_page=100`;
  return remember(path, 3600, async () =>
    (await request<RawMatch[]>(path, true)).data.filter((m) => pair.every((id) => m.opponents.some((o) => o.opponent.id === id))));
}

// The calls behind the team, player, and event pages. All are optional calls, like the match page's.

/** One team with its roster. Refreshed every hour. */
export async function fetchTeam(id: number): Promise<RawTeam> {
  return (await get<RawTeam>(`/teams/${id}`, 3600, true)).data;
}

/** One player, with their team and their game. Refreshed every hour. */
export async function fetchPlayer(id: number): Promise<RawPlayer> {
  return (await get<RawPlayer>(`/players/${id}`, 3600, true)).data;
}

/**
 * The coming, live, and finished matches of one team or one player, in one call. Refreshed every 15 minutes.
 * Canceled and postponed matches are left out by the filter.
 * For a player on a team, PandaScore lists only the matches they played in, so nothing that is still to come.
 * The order is by start time, latest first, but a match with no start time comes before all others. Sort again after.
 */
export async function fetchMatchesOf(kind: 'teams' | 'players', id: number): Promise<RawMatch[]> {
  return (await get<RawMatch[]>(`/${kind}/${id}/matches?filter[status]=not_started,running,finished&sort=-begin_at&per_page=40`, 900, true)).data;
}

/** Every stage of one event, each with its teams and the lineups they entered. Empty when there is no such event. Refreshed every 15 minutes. */
export async function fetchEventStages(id: number): Promise<RawTournament[]> {
  return (await get<RawTournament[]>(`/tournaments?filter[serie_id]=${id}&sort=begin_at&per_page=100`, 900, true)).data;
}

/** The standings table of one stage. A stage that has none answers 404. Refreshed every five minutes. */
export async function fetchStandings(id: number): Promise<RawStanding[]> {
  return (await get<RawStanding[]>(`/tournaments/${id}/standings?per_page=100`, 300, true)).data;
}

/** The matches of one stage's bracket, each with the matches that feed it. Refreshed every five minutes. */
export async function fetchBracket(id: number): Promise<RawBracketMatch[]> {
  return (await get<RawBracketMatch[]>(`/tournaments/${id}/brackets?per_page=100`, 300, true)).data;
}

/** Every match that starts on one UTC day ("2026-12-06"). A busy day can take more than one page. */
export async function fetchDay(day: string, seconds: number): Promise<RawMatch[]> {
  const next = new Date(Date.parse(`${day}T00:00:00Z`) + DAY).toISOString().slice(0, 10);
  const rows: RawMatch[] = [];
  for (let page = 1; page <= 5; page++) {
    const { data, total } = await get<RawMatch[]>(
      `/matches?range[begin_at]=${day}T00:00:00Z,${next}T00:00:00Z&sort=begin_at&per_page=100&page=${page}`,
      seconds,
    );
    rows.push(...data);
    if (data.length < 100 || (total !== null && rows.length >= total)) break;
  }
  return rows;
}
