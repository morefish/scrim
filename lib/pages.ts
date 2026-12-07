// What the team, player, and event pages load. Server-side: this is what their /api routes call.

import { splitMatches } from './page-rules';
import { fetchBracket, fetchEventStages, fetchMatchesOf, fetchPlayer, fetchRunning, fetchStageMatches, fetchStandings, fetchTeam, PandaScoreError } from './pandascore/client';
import { isStale, toBracket, toEvents, toMatch, toPlayer, toPlayerProfile, toStandings, toTeam } from './pandascore/normalize';
import type { RawMatch } from './pandascore/raw';
import type { Event, Match, PlayerPage, StagePage, TeamPage } from './types';

/** The running list, or nothing when it cannot be had. A page must not fail because that list did. */
const running = (): Promise<RawMatch[]> => fetchRunning().catch(() => []);

/** Loads one part of a page. A part that fails comes back as null and is logged, and the rest of the page still shows. */
const part = <T>(what: string, load: Promise<T>): Promise<T | null> =>
  load.catch((err: unknown) => { console.error(`[page] ${what}:`, err instanceof Error ? err.message : err); return null; });

/** A list of matches in our own shape, with live scores laid on top from the running list, which is fresher. */
function withLive(rows: RawMatch[], live: RawMatch[]): Match[] {
  const fresh = new Map(live.map((m) => [m.id, m]));
  return rows.map((m) => toMatch(fresh.get(m.id) ?? m));
}

const plays = (m: RawMatch, kind: 'Team' | 'Player', id: number): boolean => m.opponents.some((o) => o.type === kind && o.opponent.id === id);

/** A team, its coming matches, and its latest results. */
export async function getTeamPage(id: number, now: Date = new Date()): Promise<TeamPage> {
  // The team is asked for first. A number no team has then costs one call, not two.
  const team = await fetchTeam(id);
  const [live, rows] = await Promise.all([running(), part(`matches of team ${id}`, fetchMatchesOf('teams', id))]);
  // A match that is live now is added even when the team's own list, up to 15 minutes old, does not have it yet.
  const split = rows && splitMatches(withLive([...live.filter((m) => plays(m, 'Team', id)), ...rows], live), now);
  return { team: toTeam(team), upcoming: split?.upcoming ?? null, results: split?.results ?? null };
}

/**
 * A player, their teammates, the matches they played in, and what comes next.
 * For a player on a team, "next" is the team's next match: the data source lists a player's matches only once they are played.
 * A player with no team (one-on-one games) has their own coming matches.
 */
export async function getPlayerPage(id: number, now: Date = new Date()): Promise<PlayerPage> {
  const raw = await fetchPlayer(id);
  const teamId = raw.current_team?.id ?? null;
  const [live, own, team, theirs] = await Promise.all([
    running(),
    part(`matches of player ${id}`, fetchMatchesOf('players', id)),
    teamId ? part(`team of player ${id}`, fetchTeam(teamId)) : Promise.resolve(null),
    teamId ? part(`matches of the team of player ${id}`, fetchMatchesOf('teams', teamId)) : Promise.resolve(null),
  ]);
  const mine = own && splitMatches(withLive([...live.filter((m) => plays(m, 'Player', id)), ...own], live), now);
  const teams = teamId && theirs ? splitMatches(withLive([...live.filter((m) => plays(m, 'Team', teamId)), ...theirs], live), now) : null;
  return {
    player: toPlayerProfile(raw),
    teammates: teamId ? (team ? (team.players ?? []).filter((p) => p.id !== id).map(toPlayer) : null) : [],
    upcoming: teamId ? teams?.upcoming ?? null : mine?.upcoming ?? null,
    results: mine?.results ?? null,
  };
}

/** One event with all of its stages, finished ones included. Throws a 404 when no stage belongs to that number. */
export async function getEvent(id: number, now: Date = new Date()): Promise<Event> {
  const stages = await fetchEventStages(id);
  const [event] = toEvents(stages, now, true);
  if (!event) throw new PandaScoreError(`No event has the number ${id}`, 404);
  return event;
}

/**
 * What an event page shows for one stage: a bracket for a bracket stage, a standings table and the matches for any other.
 * The stage must belong to the event. So a visitor can only ask for stages the event page itself lists.
 */
export async function getStagePage(eventId: number, stageId: number, now: Date = new Date()): Promise<StagePage> {
  const stage = (await fetchEventStages(eventId)).find((s) => s.id === stageId);
  if (!stage) throw new PandaScoreError(`Event ${eventId} has no stage ${stageId}`, 404);
  const byStart = (a: Match, b: Match) => (a.startsAt ?? '9').localeCompare(b.startsAt ?? '9') || a.id - b.id;

  if (stage.has_bracket) {
    const [live, rows] = await Promise.all([running(), part(`bracket of stage ${stageId}`, fetchBracket(stageId))]);
    const fresh = new Map(live.map((m) => [m.id, m]));
    // A bracket match that is live takes its score from the running list, which is fresher.
    const bracket = rows && toBracket(rows, stage).map((b) => { const newer = fresh.get(b.match.id); return newer ? { ...b, match: toMatch(newer) } : b; });
    return { standings: null, bracket, matches: bracket && bracket.map((b) => b.match).sort(byStart) };
  }

  const [live, table, rows] = await Promise.all([
    running(),
    // A stage with no table yet answers 404. That is an empty table, not a failure.
    part(`standings of stage ${stageId}`, fetchStandings(stageId).catch((err: unknown) => { if (err instanceof PandaScoreError && err.status === 404) return []; throw err; })),
    part(`matches of stage ${stageId}`, fetchStageMatches(stageId)),
  ]);
  return {
    standings: table && toStandings(table),
    bracket: null,
    matches: rows && withLive(rows, live).filter((m) => m.status !== 'canceled' && m.status !== 'postponed' && !isStale(m, now)).sort(byStart),
  };
}

/** The answer a page's route gives when loading failed, in words a visitor can be shown. */
export function pageFailure(err: unknown, what: 'team' | 'player' | 'event' | 'stage'): Response {
  console.error(`[api/${what}]`, err instanceof Error ? err.message : err);
  const status = err instanceof PandaScoreError ? err.status : 0;
  if (status === 404) return Response.json({ error: `There is no ${what} with that number.` }, { status: 404 });
  // 429 means search, followed teams, and these pages have used their share of the hour's allowance from PandaScore.
  if (status === 429) return Response.json({ error: 'Team, player, and event pages are paused for up to an hour. Live scores are not affected.' }, { status: 503 });
  return Response.json({ error: `This ${what} is unavailable right now.` }, { status: 502 });
}
