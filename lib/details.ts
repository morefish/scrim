// The in-game details of a match's finished games. Server-side: this is what /api/match/[id]/details calls.
// Dota 2 games come from OpenDota. The maps of the biggest finished CS2 matches come from Cito (since 2026-12-11).
// Everything here is extra. A match of another game, a game the source does not list, or a game that does not pair surely,
// is simply left out. Only a failure to read the source's list at all is an error.

import { remember } from './cache';
import { citoReady, CitoError, fetchDays, fetchMaps } from './cito/client';
import { pairMatch, toMaps, toVeto, WINDOW_MS } from './cito/normalize';
import { getMatch, matchFailure } from './match';
import { isCs2Detailed, mayHaveDetails } from './match-page';
import { fetchGame, fetchHeroes, fetchItems, fetchProMatches, fetchTeamMatches, fetchTeams, OpenDotaError } from './opendota/client';
import { type Candidate, findTeam, fromProMatch, fromTeamMatch, pairGame, toGameDetails, winnerOf } from './opendota/normalize';
import type { RawHero, RawItem } from './opendota/raw';
import { PandaScoreError } from './pandascore/client';
import type { Competitor, GameDetails, Match, MatchDetails } from './types';

const NOTHING: MatchDetails = { games: [] };

/**
 * The match, as the details need it. The page asks for the details again every 5 minutes while a game is missing,
 * and a finished match would cost a PandaScore call each time. Its sides, game start times, and winners do not change,
 * so a finished match is kept here for 6 hours. Any other is kept 30 seconds (a live match costs no call anyway).
 */
const matchFor = (id: number): Promise<Match> =>
  remember(`details-match:${id}`, 30, () => getMatch(id), undefined, (m) => (m.status === 'finished' ? 21_600 : 30));

/**
 * OpenDota games that could be this match's: the latest pro games (about three days), and, when a game is older than those,
 * the own lists of the two teams. Each team's list is one call, kept an hour.
 */
async function candidatesFor(match: Match, sides: [Competitor, Competitor], label: string): Promise<Candidate[]> {
  const pro = await fetchProMatches();
  const found = pro.map(fromProMatch);
  const reach = Math.min(...pro.map((r) => r.start_time));
  const older = match.games.some((g) => g.status === 'finished' && g.startedAt && Date.parse(g.startedAt) / 1000 < reach + 600);
  if (!older) return found;
  try {
    const teams = await fetchTeams();
    for (const side of sides) {
      const team = findTeam(side, teams);
      if (team) found.push(...(await fetchTeamMatches(team.team_id)).map((r) => fromTeamMatch(r, team.name)));
    }
  } catch (err) {
    console.error(`[details ${label}] older games:`, err instanceof Error ? err.message : err);
  }
  return found;
}

const utcDay = (t: number): string => new Date(t).toISOString().slice(0, 10);

/**
 * The maps and veto of a finished top-tier CS2 match, from Cito: its day's list (or two days', near midnight) to find the match,
 * then the match's maps. The maps must give PandaScore's series score, and each map PandaScore's winner of that game.
 * Without a key, nothing is asked.
 */
async function cs2Details(match: Match, label: string): Promise<MatchDetails> {
  const start = Date.parse(match.startsAt ?? '');
  if (!citoReady() || !Number.isFinite(start)) return NOTHING;
  const from = utcDay(start - WINDOW_MS);
  const to = utcDay(start + WINDOW_MS);
  // The days are over, with 3 hours to spare for Cito's last changes: their list will not change any more.
  const past = Date.now() > Date.parse(`${to}T00:00:00Z`) + 86_400_000 + 3 * 3_600_000;
  const pair = pairMatch(match, await fetchDays(from, to, past));
  if (!pair) {
    console.error(`[details ${label}] no Cito match pairs surely`);
    return NOTHING;
  }
  const ended = Date.parse(match.endedAt ?? '');
  const final = Number.isFinite(ended) && Date.now() - ended > 6 * 3_600_000;
  try {
    const maps = toMaps(match, pair, await fetchMaps(pair.row.id, final));
    if (!maps) {
      console.error(`[details ${label}] Cito ${pair.row.id}: its maps give another series score, left out`);
      return NOTHING;
    }
    return { games: [], maps, veto: toVeto(pair) };
  } catch (err) {
    console.error(`[details ${label}] Cito ${pair.row.id} maps:`, err instanceof Error ? err.message : err);
    return NOTHING;
  }
}

/** The details of every finished game of a match that its source has and that pairs surely, in game order. */
export async function getMatchDetails(id: number): Promise<MatchDetails> {
  const match = await matchFor(id);
  if (!mayHaveDetails(match)) return NOTHING;
  if (isCs2Detailed(match)) return cs2Details(match, String(id));
  const sides = [match.sides[0].competitor, match.sides[1].competitor] as [Competitor, Competitor];
  const [candidates, heroes, items] = await Promise.all([
    candidatesFor(match, sides, String(id)),
    // Without the list of heroes, a hero is named by its number and has no picture. The draft still shows.
    fetchHeroes().catch((err: unknown): Record<string, RawHero> => { console.error(`[details ${id}] heroes:`, err instanceof Error ? err.message : err); return {}; }),
    // The same for items.
    fetchItems().catch((err: unknown): Record<string, RawItem> => { console.error(`[details ${id}] items:`, err instanceof Error ? err.message : err); return {}; }),
  ]);

  const done = match.games.filter((g) => g.status === 'finished' && g.startedAt && g.winner !== null);
  const pairs = done.map((g) => ({ g, pair: pairGame(sides, g.startedAt!, candidates) }));
  // One OpenDota game can be only one game of the series. If two games paired with the same one, neither is sure.
  const uses = new Map<number, number>();
  for (const { pair } of pairs) if (pair) uses.set(pair.id, (uses.get(pair.id) ?? 0) + 1);

  const games = await Promise.all(pairs.map(async ({ g, pair }): Promise<GameDetails | null> => {
    if (!pair) return null;
    if (uses.get(pair.id)! > 1) {
      console.error(`[details ${id}] game ${g.number}: OpenDota ${pair.id} paired with two games, left out`);
      return null;
    }
    try {
      const raw = await fetchGame(pair.id);
      // A last check: the two sources must agree on who won. A wrong draft is worse than none.
      if (winnerOf(raw, pair.radiant) !== g.winner) {
        console.error(`[details ${id}] game ${g.number}: OpenDota ${pair.id} has the other winner, left out`);
        return null;
      }
      return toGameDetails(g.number, raw, pair.radiant, heroes, items);
    } catch (err) {
      console.error(`[details ${id}] game ${g.number}:`, err instanceof Error ? err.message : err);
      return null;
    }
  }));
  return { games: games.filter((g): g is GameDetails => g !== null) };
}

/** The answer the details route gives when loading failed. The match itself failing is answered as the match routes answer it. */
export function detailsFailure(err: unknown): Response {
  if (err instanceof PandaScoreError) return matchFailure(err);
  console.error('[api/match/details]', err instanceof Error ? err.message : err);
  // 429 means our own guard held the call back: OpenDota's daily allowance and Cito's monthly one are shared by every visitor.
  if ((err instanceof OpenDotaError || err instanceof CitoError) && err.status === 429) return Response.json({ error: 'Game details are paused for a while.' }, { status: 503 });
  return Response.json({ error: 'Game details are unavailable right now.' }, { status: 502 });
}
