// GET /api/match/<number>
// One match, in our own shape. Light: the match page asks for it again every 30 seconds while the match is live.

import { getMatch, matchFailure } from '../../../../lib/match';
import { parseMatchId } from '../../../../lib/match-page';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseMatchId((await params).id);
  if (!id) return Response.json({ error: 'A match is asked for by its number.' }, { status: 400 });
  try {
    const match = await getMatch(id);
    return Response.json({ source: 'PandaScore', generatedAt: new Date().toISOString(), match });
  } catch (err) {
    return matchFailure(err);
  }
}
