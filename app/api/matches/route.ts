// GET /api/matches?from=<ISO time>&to=<ISO time>
// Matches that start inside the range, in our own shape. With no range it returns the current UTC day.
// The browser sends its own local day as the range, so "today" is right in every time zone.

import { shownGame } from '../../../lib/home';
import { getMatches, rangeAllowed } from '../../../lib/matches';
import { shared } from '../../../lib/share';

const DAY = 86_400_000;

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const now = new Date();
  const from = q.get('from') ? new Date(q.get('from') as string) : new Date(Math.floor(now.getTime() / DAY) * DAY);
  const to = q.get('to') ? new Date(q.get('to') as string) : new Date(from.getTime() + DAY);

  if (!rangeAllowed(from, to, now)) {
    return Response.json({ error: 'Give "from" and "to" as ISO times, one day apart, between 3 days ago and 4 days ahead.' }, { status: 400 });
  }

  try {
    // Only the games the site shows (lib/home.ts, GAMES).
    const matches = (await getMatches(from, to, now)).filter((m) => shownGame(m.game.name));
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), from: from.toISOString(), to: to.toISOString(), count: matches.length, matches }, shared(10));
  } catch (err) {
    console.error('[api/matches]', err instanceof Error ? err.message : err);
    return Response.json({ error: 'Scores are unavailable right now.' }, { status: 502 });
  }
}
