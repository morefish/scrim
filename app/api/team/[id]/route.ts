// GET /api/team/<number>
// One team for its page: the roster, the coming matches, and the latest results.

import { parseId } from '../../../../lib/page-rules';
import { getTeamPage, pageFailure } from '../../../../lib/pages';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return Response.json({ error: 'A team is asked for by its number.' }, { status: 400 });
  try {
    const now = new Date();
    return Response.json({ source: 'PandaScore', generatedAt: now.toISOString(), ...(await getTeamPage(id, now)) });
  } catch (err) {
    return pageFailure(err, 'team');
  }
}
