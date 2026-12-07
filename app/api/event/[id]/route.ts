// GET /api/event/<number>
// One event for its page: its facts and every stage, with the teams and lineups entered for each.
// The standings, bracket, and matches of a stage are asked for one stage at a time (see ./stage).

import { parseId } from '../../../../lib/page-rules';
import { getEvent, pageFailure } from '../../../../lib/pages';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return Response.json({ error: 'An event is asked for by its number.' }, { status: 400 });
  try {
    const now = new Date();
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), event: await getEvent(id, now) });
  } catch (err) {
    return pageFailure(err, 'event');
  }
}
