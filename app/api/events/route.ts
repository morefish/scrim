// GET /api/events                Events that are under way, of every tier: the page shows the bigger ones and the ones a visitor follows.
// GET /api/events?when=upcoming  The biggest events starting in the next two weeks (2026-12-16).
// GET /api/events?when=finished  The bigger events that ended in the last three days (2026-12-16).
// Only games the site shows, in our own shape. The rules for the two tabs are in lib/home.ts.

import { getEvents, getFinishedEvents, getUpcomingEvents } from '../../../lib/events';
import { finishedEvents, shownGame, upcomingEvents } from '../../../lib/home';

export async function GET(request: Request) {
  const when = new URL(request.url).searchParams.get('when');
  if (when !== null && when !== 'upcoming' && when !== 'finished') {
    return Response.json({ error: 'Give "when" as "upcoming" or "finished", or leave it out.' }, { status: 400 });
  }
  try {
    const now = new Date();
    const all =
      when === 'upcoming' ? upcomingEvents(await getUpcomingEvents(now), now)
        : when === 'finished' ? finishedEvents(await getFinishedEvents(), now)
        : await getEvents(now);
    const events = all.filter((e) => shownGame(e.game.name));
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), count: events.length, events });
  } catch (err) {
    console.error('[api/events]', err instanceof Error ? err.message : err);
    return Response.json({ error: 'Events are unavailable right now.' }, { status: 502 });
  }
}
