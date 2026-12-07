import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MatchView } from '../../../components/MatchView';
import { parseMatchId } from '../../../lib/match-page';

// The page fills this in with the two team names once the match has loaded.
export const metadata: Metadata = { title: 'Match · Scrim' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = parseMatchId((await params).id);
  if (!id) notFound();
  return <MatchView id={id} key={id} />;
}
