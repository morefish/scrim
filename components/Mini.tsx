'use client';

// One row of a short list of matches: a word or a date, then the two sides and the score. The whole row opens the match.
// Under the mouse it fills with the two teams' colours from the middle, as the home page's rows do.

import type { CSSProperties } from 'react';
import { dayKey, fmtTime, shortDate } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { lost, shortName } from '../lib/home';
import type { Match } from '../lib/types';
import { cn } from '../lib/utils';
import { Logo, useTeamColors } from './Logo';
import { MatchLink } from './MatchLink';
import { LiveDot } from './MatchRow';
import { Score } from './Motion';

/** `lead` says when: at the row's left edge for a match that has begun, and in the middle, where the score will be, for one to come. */
/** `bare`: under a heading that says the day already, so nothing stands at the left edge. */
export function Mini({ x, lead, i = 0, bare = false }: { x: Match; lead: string; i?: number; bare?: boolean }) {
  const [a, b] = [x.sides[0], x.sides[1]];
  const colors = useTeamColors(a?.competitor, b?.competitor);
  // With "Hide scores" on, a match that was played reads like one that was not: "vs", and nobody dimmed.
  const hide = useHideScores();
  const begun = x.status === 'live' || x.status === 'finished';
  const dim = (k: 0 | 1) => ((!hide && lost(x, k)) || !x.sides[k] ? 'lose' : '');
  return (
    <div className={cn('mn', x.status === 'live' && 'live', bare && 'bare')} style={{ ...colors, '--i': i } as CSSProperties} data-match={x.id}>
      <span className="ro" aria-hidden="true"><b /><b /></span>
      <MatchLink m={x} note={lead} />
      {bare ? null : <span className="mlead">{begun ? <>{x.status === 'live' ? <LiveDot still /> : null}{lead}</> : null}</span>}
      <span className={cn('na', dim(0))}><span>{shortName(a?.competitor)}</span></span>
      <span className="la"><Logo of={a?.competitor} /></span>
      {begun && !hide ? (
        <span className="msc fig"><span className="sa"><Score value={a?.score ?? 0} of={`${x.id}-0`} /></span><i className="dash d" aria-hidden="true" /><span className="sb"><Score value={b?.score ?? 0} of={`${x.id}-1`} /></span></span>
      ) : <span className="msc time">{begun ? 'vs' : lead}</span>}
      <span className="lb"><Logo of={b?.competitor} /></span>
      <span className={cn('nb', dim(1))}><span>{shortName(b?.competitor)}</span></span>
    </div>
  );
}

/** When a match in a list around now is: Live, Final, a time today, or a date. */
export function leadOf(x: Match, now: Date): string {
  if (x.status === 'live') return 'Live';
  const done = x.status === 'finished';
  const at = done ? x.endedAt ?? x.startsAt : x.startsAt;
  if (!at) return done ? 'Final' : 'To be set';
  if (dayKey(at) !== dayKey(now)) return shortDate(at, now);
  return done ? 'Final' : fmtTime(at);
}
