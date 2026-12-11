// GET /api/match/<number>/details
// The draft, heroes, sides, and kill score of each finished Dota 2 game of the match, from OpenDota.
// For a finished top-tier CS2 match: each map's score, halves, and players, and the map veto, from Cito.
// Only the match number is taken from the visitor. The game, the teams, and the start times are read from the match itself.
// A match of another game answers with no games, and causes no call to either source.

import { detailsFailure, getMatchDetails } from '../../../../../lib/details';
import { parseMatchId } from '../../../../../lib/match-page';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseMatchId((await params).id);
  if (!id) return Response.json({ error: 'A match is asked for by its number.' }, { status: 400 });
  try {
    const details = await getMatchDetails(id);
    return Response.json({ source: details.maps ? 'Cito' : 'OpenDota', generatedAt: new Date().toISOString(), ...details });
  } catch (err) {
    return detailsFailure(err);
  }
}
