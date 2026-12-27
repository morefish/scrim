// GET /api/events                Events that are under way, of every tier: the page shows the bigger ones and the ones a visitor follows.
// GET /api/events?when=upcoming  The biggest events starting in the next two weeks (2026-12-16).
// Only games the site shows, in our own shape. The Upcoming rule is in lib/home.ts. (A Finished list, ?when=finished,
// went with the Events card's tabs in Phase 11: Collin, 2026-12-16, "get rid of the finished section".)

import { getEvents, getUpcomingEvents } from '../../../lib/events';
import { shownGame, upcomingEvents } from '../../../lib/home';
import { shared } from '../../../lib/share';

export async function GET(request: Request) {
  const when = new URL(request.url).searchParams.get('when');
  if (when !== null && when !== 'upcoming') {
    return Response.json({ error: 'Give "when" as "upcoming", or leave it out.' }, { status: 400 });
  }
  try {
    const now = new Date();
    const all = when === 'upcoming' ? upcomingEvents(await getUpcomingEvents(now), now) : await getEvents(now);
    const events = all.filter((e) => shownGame(e.game.name));
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), count: events.length, events }, shared(60, 600));
  } catch (err) {
    console.error('[api/events]', err instanceof Error ? err.message : err);
    return Response.json({ error: 'Events are unavailable right now.' }, { status: 502 });
  }
}
