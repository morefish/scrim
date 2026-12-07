import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TeamView } from '../../../components/TeamView';
import { parseId } from '../../../lib/page-rules';

// The page fills this in with the team's name once it has loaded.
export const metadata: Metadata = { title: 'Team · Scrim' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) notFound();
  return <TeamView id={id} key={id} />;
}
