'use client';

// One match on one row (Phase 12): the two names meet at the page's centre line, where the score or the time stands.
// Live now and the schedule both use it. On a phone each team takes its own line, its score at the right.
// Under the mouse the row fills with the two teams' colours, from the middle out (`.ro`, app/globals.css).

import type { CSSProperties, ReactNode } from 'react';
import { starred, type Following } from '../lib/following';
import { clockParts } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { lost, seriesLength } from '../lib/home';
import type { Match } from '../lib/types';
import { cn } from '../lib/utils';
import { Star } from './Follow';
import { Logo, useTeamColors } from './Logo';
import { MatchLink } from './MatchLink';
import { Score } from './Motion';

/** A clock time in the site's own numerals, "PM" small beside it. */
export function Clock({ at }: { at: string }) {
  const { time, half } = clockParts(at);
  return <>{time}{half ? <small> {half}</small> : null}</>;
}

/** Live is always this circle, and only live is (Collin, 2026-12-26). `still`: with no ring, in tight places. */
export const LiveDot = ({ still = false }: { still?: boolean }) => <i className={cn('lv-dot', still && 'still')} aria-hidden="true" />;

/** The games of a series as short dashes: white for one played, a circle for the one being played, grey for those to come. */
export function Marks({ m }: { m: Match }) {
  return (
    <span className="marks" aria-hidden="true">
      {Array.from({ length: seriesLength(m) }, (_, i) => {
        const g = m.games[i];
        return g?.status === 'live' ? <LiveDot still key={i} /> : <i key={i} style={g?.status === 'finished' && g.winner !== null ? { background: '#fff' } : undefined} />;
      })}
    </span>
  );
}

interface Props {
  m: Match;
  following: Following;
  /** What stands at the row's left edge, and at its right one. Neither fits on a phone, but for the game's mark in `lead`. */
  lead?: ReactNode;
  end?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** The stream is on around the match: "pre" or "post". */
  on?: 'pre' | 'post' | null;
}

export function MatchRow({ m, following, lead, end, className, style, on = null }: Props) {
  const hide = useHideScores();
  const [a, b] = [m.sides[0], m.sides[1]];
  const colors = useTeamColors(a?.competitor, b?.competitor);
  const live = m.status === 'live';
  const played = live || (m.status === 'finished' && on !== 'pre');
  const dim = (i: 0 | 1) => !hide && lost(m, i);
  const name = (i: 0 | 1) => {
    const c = m.sides[i]?.competitor;
    return (
      <span className={cn('nm', i ? 'nb' : 'na', dim(i) && 'lose', !c && 'none')}>
        <span>{c ? c.name : 'To be decided'}</span>{starred(following, c) ? <Star /> : null}
      </span>
    );
  };
  return (
    <div className={cn('row', live ? 'live' : played ? 'fin' : 'up', className)} style={{ ...colors, ...style }} data-match={m.id} data-live={live ? '' : undefined} data-on={on ?? undefined}>
      <span className="ro" aria-hidden="true"><b /><b /></span>
      <MatchLink m={m} />
      <span className="meta">{lead}</span>
      {name(0)}
      <span className="la"><Logo of={a?.competitor} /></span>
      {played && !hide ? (
        <>
          <span className={cn('pl sa fig', dim(0) && 'lose')}><Score value={a?.score ?? 0} of={`${m.id}-0`} /></span>
          <i className="dash d" aria-hidden="true" />
          <span className={cn('pl sb fig', dim(1) && 'lose')}><Score value={b?.score ?? 0} of={`${m.id}-1`} /></span>
        </>
      ) : played || !m.startsAt ? (
        <span className="time vs">vs</span>
      ) : (
        <span className="time fig"><Clock at={m.startsAt} /></span>
      )}
      <span className="lb"><Logo of={b?.competitor} /></span>
      {name(1)}
      <span className="end">{end}</span>
    </div>
  );
}
