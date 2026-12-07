// One match, and what its page shows around it. Server-side: this is what the /api/match routes call.

import { lineupsFor, meetingsOf, nearNow } from './match-page';
import { fetchMatch, fetchPastOf, fetchRunning, fetchStage, fetchStageMatches, PandaScoreError } from './pandascore/client';
import { isStale, toLineups, toMatch } from './pandascore/normalize';
import type { RawMatch } from './pandascore/raw';
import type { Match, MatchMore } from './types';

/** The running list, or nothing when it cannot be had. A match page must not fail because that list did. */
const running = (): Promise<RawMatch[]> => fetchRunning().catch(() => []);

/**
 * One match by its number.
 * A live match is taken from the running list, which every visitor already shares.
 * So a live match costs no call of its own, is as fresh as the home page, and is never held back.
 */
export async function getMatch(id: number): Promise<Match> {
  const live = (await running()).find((m) => m.id === id);
  return toMatch(live ?? (await fetchMatch(id)));
}

/**
 * Lineups, the other matches of the stage, and earlier meetings of the two teams.
 * Each part loads on its own. One that fails comes back as null and is logged.
 */
export async function getMatchMore(id: number, now: Date = new Date()): Promise<MatchMore> {
  const match = await getMatch(id);
  const part = <T>(what: string, load: Promise<T>): Promise<T | null> =>
    load.catch((err: unknown) => { console.error(`[match ${id}] ${what}:`, err instanceof Error ? err.message : err); return null; });
  const [a, b] = match.sides.map((s) => s.competitor);
  // Two teams, or two solo players. PandaScore looks matches up by either kind of number.
  const pair = !!a && !!b && a.kind === b.kind;

  const [live, stage, siblings, past] = await Promise.all([
    running(),
    part('lineups', fetchStage(match.stage.id)),
    part('stage matches', fetchStageMatches(match.stage.id)),
    pair ? part('past meetings', fetchPastOf(a.id, b.id)) : Promise.resolve<RawMatch[]>([]),
  ]);

  // A live score in the stage's list comes from the running list, which is fresher.
  const fresh = new Map(live.map((m) => [m.id, m]));
  const others = siblings
    ?.filter((m) => m.id !== id)
    .map((m) => toMatch(fresh.get(m.id) ?? m))
    .filter((m) => m.status !== 'canceled' && m.status !== 'postponed' && !isStale(m, now));

  return {
    lineups: stage ? lineupsFor(match, toLineups(stage)) : null,
    stage: others ? { matches: nearNow(others, now), total: others.length } : null,
    meetings: past ? meetingsOf(match, past.map(toMatch)) : null,
  };
}

/** The answer a match route gives when loading failed, in words a visitor can be shown. */
export function matchFailure(err: unknown): Response {
  console.error('[api/match]', err instanceof Error ? err.message : err);
  const status = err instanceof PandaScoreError ? err.status : 0;
  if (status === 404) return Response.json({ error: 'There is no match with that number.' }, { status: 404 });
  // 429 means match pages, search, and followed teams have used their share of the hour's allowance from PandaScore.
  if (status === 429) return Response.json({ error: 'Match pages are paused for up to an hour. Live scores are not affected.' }, { status: 503 });
  return Response.json({ error: 'This match is unavailable right now.' }, { status: 502 });
}
