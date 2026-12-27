'use client';

// A link to a team, a player or an event. The row it was pressed in grows into that page's header (./grow.ts), which is drawn at
// once from what the row knew.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { pageOf } from '../lib/page-rules';
import type { Competitor, EventRef } from '../lib/types';
import { pressPage, type PageStub } from './grow';

/** A team, or a solo player, who stands in the data as a side of a match does. */
export const teamStub = (c: Competitor): PageStub => (c.kind === 'team' ? { href: pageOf(c), name: c.name, team: c } : { href: pageOf(c), name: c.name, photo: c.logo, team: null });
export const playerStub = (p: { id: number; handle: string; photo: string | null }, team: Competitor | null): PageStub => ({ href: `/player/${p.id}`, name: p.handle, photo: p.photo, team });
export const eventStub = (e: EventRef): PageStub => ({ href: `/event/${e.id}`, name: e.name, league: { name: e.league, logo: e.logo } });

export function PageLink({ to, className, label, children }: { to: PageStub; className?: string; label?: string; children?: ReactNode }) {
  return (
    <Link className={className} href={to.href} prefetch={false} aria-label={label} onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) pressPage(to, e.currentTarget); }}>
      {children}
    </Link>
  );
}
