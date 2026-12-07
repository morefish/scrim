// GET /api/match/<number>/more
// What the match page shows around the match: lineups, the other matches of the stage, and earlier meetings.
// These change slowly. The page asks for them once, and again every ten minutes until the match is over.
// Only the match number is taken from the visitor. The stage and the teams are read from the match itself.

import { getMatchMore, matchFailure } from '../../../../../lib/match';
import { parseMatchId } from '../../../../../lib/match-page';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseMatchId((await params).id);
  if (!id) return Response.json({ error: 'A match is asked for by its number.' }, { status: 400 });
  try {
    const now = new Date();
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), ...(await getMatchMore(id, now)) });
  } catch (err) {
    return matchFailure(err);
  }
}
