// GET /api/search?q=<text>
// Teams, players, and events whose name matches the text.

import { shownGame } from '../../../lib/home';
import { PandaScoreError } from '../../../lib/pandascore/client';
import { search } from '../../../lib/search';

export async function GET(request: Request) {
  const text = new URL(request.url).searchParams.get('q') ?? '';
  try {
    const results = await search(text);
    if (!results) return Response.json({ error: 'Type 2 to 40 letters to search.' }, { status: 400 });
    // Only the games the site shows (lib/home.ts, GAMES).
    const shown = <T extends { game: string | null }>(list: T[]) => list.filter((x) => shownGame(x.game));
    return Response.json({ source: 'PandaScore', teams: shown(results.teams), players: shown(results.players), events: shown(results.events) });
  } catch (err) {
    console.error('[api/search]', err instanceof Error ? err.message : err);
    // 429 means search has used its share of the hour's allowance from PandaScore. What is left is kept for scores.
    const paused = err instanceof PandaScoreError && err.status === 429;
    return Response.json(
      { error: paused ? 'Search is paused for up to an hour. Scores are not affected.' : 'Search is unavailable right now.' },
      { status: paused ? 503 : 502 },
    );
  }
}
