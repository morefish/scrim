'use client';

// One row of a short list of matches: a word or a date, then the two sides and the score. The whole row opens the match.

import { dayKey, fmtTime, shortDate } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { lost, shortName } from '../lib/home';
import type { Match } from '../lib/types';
import { Logo } from './Logo';
import { MatchLink } from './MatchLink';
import { Score } from './Motion';
import { cn } from '../lib/utils';

/** `lead` is the word or the date at the row's left edge. */
export function Mini({ x, lead }: { x: Match; lead: string }) {
  const [a, b] = [x.sides[0], x.sides[1]];
  // With "Hide scores" on, a match that was played reads like one that was not: "vs", and nobody dimmed.
  const hide = useHideScores();
  const played = !hide && (x.status === 'live' || x.status === 'finished');
  const dim = (i: 0 | 1) => (!hide && lost(x, i) ? ' lose' : '');
  return (
    // Phase 11: the home page's row. The old divider (a background) gives way to a border between two rows.
    <div className="mini grid min-h-12 grid-cols-[64px_minmax(0,1fr)_56px_minmax(0,1fr)] items-center gap-2 bg-none px-5 text-sm font-medium max-md:px-4 [:is(.mini,.srow)+&]:border-t [:is(.mini,.srow)+&]:border-border/60" data-match={x.id}>
      <MatchLink m={x} note={lead} />
      <span className={cn('mlead text-xs', x.status === 'live' ? 'lv gap-1.5 font-semibold' : 'font-normal text-muted-foreground')}>{lead}</span>
      <span className={cn(`mt m0${dim(0)}`, 'gap-2 [&_.lg]:[--s:24px]', dim(0) && 'font-normal text-muted-foreground')}><span>{shortName(a?.competitor)}</span><Logo of={a?.competitor} /></span>
      <span className="msc num font-display text-lg font-bold">{played ? <><Score value={a?.score ?? 0} of={`${x.id}-0`} /> <span className="text-muted-foreground/50">–</span> <Score value={b?.score ?? 0} of={`${x.id}-1`} /></> : <i>vs</i>}</span>
      <span className={cn(`mt m1${dim(1)}`, 'gap-2 [&_.lg]:[--s:24px]', dim(1) && 'font-normal text-muted-foreground')}><Logo of={b?.competitor} /><span>{shortName(b?.competitor)}</span></span>
    </div>
  );
}

/** What stands at the left of a row in a list of matches around now: Live, Final, a time today, or a date. */
export function leadOf(x: Match, now: Date): string {
  if (x.status === 'live') return 'Live';
  const done = x.status === 'finished';
  const at = done ? x.endedAt ?? x.startsAt : x.startsAt;
  if (!at) return done ? 'Final' : 'To be set';
  if (dayKey(at) !== dayKey(now)) return shortDate(at, now);
  return done ? 'Final' : fmtTime(at);
}
