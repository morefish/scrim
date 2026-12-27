'use client';

import Link from 'next/link';
import type { Match } from '../lib/types';
import { press } from './grow';

/**
 * Covers a whole row or card, so a tap anywhere on it opens the match page.
 * It is an empty link laid over the row. Buttons and links inside the row sit above it and keep working.
 * `note` is added to the link's spoken name. A list of meetings between the same two teams needs it,
 * or every link in the list would be called the same.
 * `onClick` is the featured card's: the press is noted, so the match page starts the stream (`data-watch` marks it).
 * The row or card itself grows into the match page's header (./grow.ts).
 */
export function MatchLink({ m, note, onClick }: { m: Match; note?: string; onClick?: () => void }) {
  const name = (i: number) => m.sides[i]?.competitor.name ?? 'to be decided';
  // Not loaded ahead of time: a schedule can show a hundred of these at once.
  return (
    <Link
      className="mlink" href={`/match/${m.id}`} prefetch={false} aria-label={`Open the match: ${name(0)} vs ${name(1)}${note ? `, ${note}` : ''}`}
      onClick={(e) => {
        onClick?.();
        // Opened in a new tab, this page stays as it is.
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) press(m, e.currentTarget);
      }}
      data-watch={onClick ? '' : undefined}
    />
  );
}
