// GET /api/following?teams=<id>,<id>,...
// The coming matches and latest results of up to 30 teams, for "Your teams".
// Live scores do not come from here. The page lays the live list on top.

import { getTeamMatches, parseTeamIds } from '../../../lib/matches';
import { PandaScoreError } from '../../../lib/pandascore/client';

export async function GET(request: Request) {
  const ids = parseTeamIds(new URL(request.url).searchParams.get('teams'));
  if (!ids) return Response.json({ error: 'Give "teams" as 1 to 30 team numbers, separated by commas.' }, { status: 400 });
  try {
    const now = new Date();
    const matches = await getTeamMatches(ids, now);
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), count: matches.length, matches });
  } catch (err) {
    console.error('[api/following]', err instanceof Error ? err.message : err);
    const paused = err instanceof PandaScoreError && err.status === 429;
    return Response.json({ error: 'Your teams are unavailable right now.' }, { status: paused ? 503 : 502 });
  }
}
