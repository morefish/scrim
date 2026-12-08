'use client';

// The pieces the team, player, and event pages share: the frame around a page, what it shows while loading
// or when it failed, the link out to Liquipedia, and the rows of a list of coming matches or results.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { useView } from '../app/providers';
import { LIVE, LoadError } from '../lib/fetch-json';
import { dayKey, dayOrDate, fmtTime, shortDate } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, liveGame } from '../lib/home';
import { facing, liquipedia, pageOf, type Who } from '../lib/page-rules';
import type { Match } from '../lib/types';
import { GameTabs } from './GameTabs';
import { BackIcon, OutIcon } from './icons';
import { Logo } from './Logo';
import { MatchLink } from './MatchLink';
import { Mini } from './Mini';
import { Main, goingBack } from './Motion';

/** True when the answer was that there is no such thing. Asking again will not help. */
export const missing = (err: unknown): boolean => err instanceof LoadError && (err.status === 404 || err.status === 400);

/**
 * How a page asks for its own data: again every 10 minutes, since live scores are laid on top from the live list.
 * After a failure it tries again every minute, unless the answer was that there is no such thing.
 */
export const PAGE_QUERY = {
  refetchInterval: (q: { state: { data?: unknown; error: unknown } }) => (q.state.data ? 600_000 : missing(q.state.error) ? false : 60_000),
  staleTime: 60_000,
  refetchOnWindowFocus: (q: { state: { error: unknown } }) => !missing(q.state.error),
  retry: (count: number, err: unknown) => count < 1 && !missing(err),
} as const;

/** The game tabs and the page body. A tab leads back to the scores, with that game chosen. */
export function PageFrame({ children }: { children: ReactNode }) {
  const view = useView();
  const router = useRouter();
  const liveQ = useQuery(LIVE);
  return (
    <>
      <GameTabs game={view.game} onGame={(game) => { view.setGame(game); goingBack(); router.push('/'); }} live={liveQ.data?.matches ?? []} />
      <Main>{children}</Main>
    </>
  );
}

export const Back = () => <Link className="back" href="/" onClick={goingBack}><BackIcon />Scores</Link>;

/** What a page shows before its data has arrived, and when it could not be had. `what` is "team", "player", or "event". */
export function Waiting({ error, what }: { error: unknown; what: 'team' | 'player' | 'event' }) {
  const paused = error instanceof LoadError && error.status === 503;
  return (
    <div className="wrap mp">
      <nav className="crumbs" aria-label="Breadcrumb"><Back /></nav>
      {!error ? (
        <div aria-busy="true">
          <div className="skel" style={{ height: 197, borderRadius: 28 }} />
          <div className="mgrid"><div className="skel" style={{ height: 420 }} /><div className="skel" style={{ height: 420 }} /></div>
        </div>
      ) : missing(error) ? (
        <div className="empty"><b>There is no {what} with that number</b>The address may be mistyped. Search at the top of the page finds teams, players, and events.</div>
      ) : (
        <div className="empty">
          <b>This {what} is unavailable right now</b>
          {paused ? 'Team, player, and event pages are paused for up to an hour. Live scores are not affected.' : 'The page tries again every minute.'}
        </div>
      )}
    </div>
  );
}

/** The one link that leaves the site for more. It opens Liquipedia's search for the name, in that game's wiki. */
export function Liquipedia({ game, name }: { game: string | null | undefined; name: string }) {
  const href = liquipedia(game, name);
  if (!href) return null;
  return <a className="chip out" href={href} target="_blank" rel="noopener noreferrer">Full history on Liquipedia<OutIcon /></a>;
}

/** "Live", a time today, or a day and a time: "Tomorrow 3:00 PM", "Dec 12 3:00 PM". */
export function whenText(m: Match, now: Date): string {
  if (m.status === 'live') return 'Live';
  if (!m.startsAt) return 'Time to be set';
  return dayKey(m.startsAt) === dayKey(now) ? fmtTime(m.startsAt) : `${dayOrDate(m.startsAt, now)} ${fmtTime(m.startsAt)}`;
}

/**
 * One row of a list of results or coming matches, seen from one team or player: "W · logo Opponent · 2 – 0 · event · date".
 * A match they are not a side of (a player's match for an earlier team) is shown plainly, both sides, with no win or loss.
 */
export function SideRow({ m, who, now }: { m: Match; who: Who | null; now: Date }) {
  // With "Hide scores" on, a result keeps its opponent, event, and date. The win or loss, the score, and the game number go.
  const hide = useHideScores();
  const f = who ? facing(m, who) : null;
  const over = m.status === 'finished';
  const date = over ? shortDate(m.endedAt ?? m.startsAt ?? now, now) : whenText(m, now);
  if (!f) return <Mini x={m} lead={date} />;
  const live = m.status === 'live';
  const won = hide ? null : f.won;
  const mark = live ? <span className="lv"><i className="pulse s" />Live</span> : over ? (won === null ? '' : won ? 'W' : 'L') : date;
  return (
    <div className={`srow ${live ? 'live' : over ? 'fin' : 'up'}${over && won === false ? ' lost' : ''}`} data-match={m.id}>
      <MatchLink m={m} note={date} />
      <span className={`smark${over && won !== null ? ' wl' : ''}`}>{mark}</span>
      <span className="sopp"><i>vs</i><Logo of={f.opponent} /><span className="nm">{f.opponent?.name ?? 'To be decided'}</span></span>
      <span className={`ssc num${hide && (over || live) ? ' plain' : ''}`}>{(over || live) && !hide ? `${f.own} – ${f.their}` : formatLabel(m)}</span>
      {/* The event is named above the row, once for a run of its matches (MatchList). */}
      <span className="sev">{m.stage.name}</span>
      <span className="sdate num">{live ? (hide ? '' : `Game ${liveGame(m)}`) : over ? date : ''}</span>
    </div>
  );
}

/** A name that opens a team's or a player's page, from inside a list. */
export const NameLink = ({ to, children }: { to: Who; children: ReactNode }) => (
  <Link className="nlink" href={pageOf(to)} prefetch={false}>{children}</Link>
);
