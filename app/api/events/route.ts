// GET /api/events
// Events that are under way, in our own shape. Every tier: the page shows the bigger ones and the ones a visitor follows.

import { getEvents } from '../../../lib/events';

export async function GET() {
  try {
    const now = new Date();
    const events = await getEvents(now);
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), count: events.length, events });
  } catch (err) {
    console.error('[api/events]', err instanceof Error ? err.message : err);
    return Response.json({ error: 'Events are unavailable right now.' }, { status: 502 });
  }
}
