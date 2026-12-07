// GET /api/player/<number>
// One player for their page: who they are, their teammates, the matches they played in, and what comes next.

import { parseId } from '../../../../lib/page-rules';
import { getPlayerPage, pageFailure } from '../../../../lib/pages';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return Response.json({ error: 'A player is asked for by their number.' }, { status: 400 });
  try {
    const now = new Date();
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), ...(await getPlayerPage(id, now)) });
  } catch (err) {
    return pageFailure(err, 'player');
  }
}
