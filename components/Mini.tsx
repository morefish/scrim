'use client';

// One row of a short list of matches: a word or a date, then the two sides and the score. The whole row opens the match.

import { dayKey, fmtTime, shortDate } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { lost, shortName } from '../lib/home';
import type { Match } from '../lib/types';
import { Logo } from './Logo';
import { MatchLink } from './MatchLink';
import { Score } from './Motion';

/** `lead` is the word or the date at the row's left edge. */
export function Mini({ x, lead }: { x: Match; lead: string }) {
  const [a, b] = [x.sides[0], x.sides[1]];
  // With "Hide scores" on, a match that was played reads like one that was not: "vs", and nobody dimmed.
  const hide = useHideScores();
  const played = !hide && (x.status === 'live' || x.status === 'finished');
  const dim = (i: 0 | 1) => (!hide && lost(x, i) ? ' lose' : '');
  return (
    <div className="mini" data-match={x.id}>
      <MatchLink m={x} note={lead} />
      <span className={`mlead${x.status === 'live' ? ' lv' : ''}`}>{lead}</span>
      <span className={`mt m0${dim(0)}`}><span>{shortName(a?.competitor)}</span><Logo of={a?.competitor} /></span>
      <span className="msc num">{played ? <><Score value={a?.score ?? 0} of={`${x.id}-0`} /> – <Score value={b?.score ?? 0} of={`${x.id}-1`} /></> : <i>vs</i>}</span>
      <span className={`mt m1${dim(1)}`}><Logo of={b?.competitor} /><span>{shortName(b?.competitor)}</span></span>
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
