// GET /api/match/<number>/details
// The draft, heroes, sides, and kill score of each finished Dota 2 game of the match, from OpenDota.
// Only the match number is taken from the visitor. The game, the teams, and the start times are read from the match itself.
// A match that is not Dota 2 answers with no games, and causes no OpenDota call.

import { detailsFailure, getMatchDetails } from '../../../../../lib/details';
import { parseMatchId } from '../../../../../lib/match-page';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseMatchId((await params).id);
  if (!id) return Response.json({ error: 'A match is asked for by its number.' }, { status: 400 });
  try {
    return Response.json({ source: 'OpenDota', generatedAt: new Date().toISOString(), ...(await getMatchDetails(id)) });
  } catch (err) {
    return detailsFailure(err);
  }
}
