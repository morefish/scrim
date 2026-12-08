// GET /api/live
// Every match being played right now in a game the site shows, in our own shape.

import { shownGame } from '../../../lib/home';
import { getLive } from '../../../lib/matches';

export async function GET() {
  try {
    const now = new Date();
    const matches = (await getLive(now)).filter((m) => shownGame(m.game.name));
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), count: matches.length, matches });
  } catch (err) {
    console.error('[api/live]', err instanceof Error ? err.message : err);
    return Response.json({ error: 'Scores are unavailable right now.' }, { status: 502 });
  }
}
