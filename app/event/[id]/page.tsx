import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EventView } from '../../../components/EventView';
import { parseId } from '../../../lib/page-rules';

// The page fills this in with the event's name once it has loaded.
export const metadata: Metadata = { title: 'Event · Scrim' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) notFound();
  return <EventView id={id} key={id} />;
}
