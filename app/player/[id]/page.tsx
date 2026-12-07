import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PlayerView } from '../../../components/PlayerView';
import { parseId } from '../../../lib/page-rules';

// The page fills this in with the player's name once it has loaded.
export const metadata: Metadata = { title: 'Player · Scrim' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) notFound();
  return <PlayerView id={id} key={id} />;
}
