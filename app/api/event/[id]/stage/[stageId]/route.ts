// GET /api/event/<number>/stage/<number>
// One stage of an event: its bracket, or its standings table and its matches.
// The stage must be one of the event's own. Any other number answers 404 without asking for it.

import { parseId } from '../../../../../../lib/page-rules';
import { getStagePage, pageFailure } from '../../../../../../lib/pages';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; stageId: string }> }) {
  const { id, stageId } = await params;
  const [event, stage] = [parseId(id), parseId(stageId)];
  if (!event || !stage) return Response.json({ error: 'An event and its stage are asked for by their numbers.' }, { status: 400 });
  try {
    const now = new Date();
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), ...(await getStagePage(event, stage, now)) });
  } catch (err) {
    return pageFailure(err, 'stage');
  }
}
