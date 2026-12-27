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
import { formatLabel, liveGame, shortName } from '../lib/home';
import { facing, liquipedia, pageOf, type Who } from '../lib/page-rules';
import type { Match } from '../lib/types';
import { GameTabs } from './GameTabs';
import { BackIcon, OutIcon } from './icons';
import { Logo } from './Logo';
import { MatchLink } from './MatchLink';
import { Main, goingBack } from './Motion';
import { cn } from '../lib/utils';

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

/* ---------- Phase 11: the home page's look, shared by the match, team, player and event pages ---------- */

// The page's spacing, and its 360px side column (one column at 1120px and under, as before). The side column can be empty
// (no stage list, no meetings) or missing (a player with no team): the main column then takes the whole width.
export const PAGE = 'wrap mp pb-16 pt-6 max-md:pb-10 max-md:pt-4';
export const CRUMBS = 'crumbs mb-5 flex min-w-0 items-center gap-4 text-sm max-md:mb-4 max-md:gap-3';
export const GRID = 'mgrid mt-6 grid grid-cols-[minmax(0,1fr)_360px] items-start gap-8 max-[1120px]:grid-cols-[minmax(0,1fr)] max-md:mt-4 max-md:gap-4 [&:has(>.mcol:only-child)]:grid-cols-[minmax(0,1fr)] [&:has(>.mrail:empty)]:grid-cols-[minmax(0,1fr)]';
export const COL = 'grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 max-md:gap-4';
// What a page says when there is nothing to show: the home page's empty card.
export const EMPTY = 'empty rounded-xl px-7 py-8 text-sm text-muted-foreground max-md:px-5 max-md:py-6 [&>b]:mb-1.5 [&>b]:block [&>b]:font-display [&>b]:text-2xl [&>b]:font-bold [&>b]:text-foreground';
/** The home page's outline button, for a link or a choice: a stream, Liquipedia, a player's team. A long name is cut short
 *  with "…" rather than widening the page (the browser check gives a stream a very long name). */
export const CHIP = 'chip inline-flex h-8 items-center min-w-0 max-w-full shrink gap-2 rounded-md border border-border bg-card/60 px-3 text-sm font-medium text-foreground/80 shadow-sm transition-colors hover:bg-accent/40 hover:text-foreground [&>svg]:shrink-0 [&_.lg]:[--s:18px]';

// The home page's card (shadcn's Card: a thin edge, a light shadow, 12px corners), its title, and its quiet line.
export const CARD = 'gap-0 py-0 shadow-sm ring-border';
export const CardHead = ({ title, note }: { title: string; note?: ReactNode }) => (
  <header className="card-h flex items-baseline justify-between gap-3 px-5 pb-3 pt-5 max-md:px-4 max-md:pt-4">
    <h2 className="font-display text-2xl font-bold leading-none">{title}</h2>
    {note ? <span className="text-right text-sm text-muted-foreground">{note}</span> : null}
  </header>
);
export const Quiet = ({ children }: { children: ReactNode }) => <p className="quiet px-5 pb-4 pt-1 text-sm text-muted-foreground max-md:px-4">{children}</p>;
/** "Show more": the last line of a card, adding to its list (the event's Matches). No list says "Show all" (Collin, 2026-12-17). */
export const MORE = 'more block w-full border-t border-border/60 px-5 py-3.5 text-left text-sm font-medium text-muted-foreground transition-colors hover:bg-accent/30 hover:text-foreground max-md:px-4';

// The header of a team, player or event page: the featured card's light, lit rim and weave, its big logo in a halo
// (the halo is the old rule `.phead > .lg::before`, a layer of its own: never a shadow of the image).
export const PHEAD = 'phead wash flex items-center gap-7 rounded-2xl px-8 py-7 shadow-sm [--wash:24%] [&>.lg]:[--s:96px] max-md:flex-col max-md:items-start max-md:gap-3.5 max-md:px-4 max-md:py-5 max-md:[&>.lg]:[--s:64px]';
export const PH_MAIN = 'grid min-w-0 flex-1 gap-2.5';
export const PH_TITLE = 'font-display text-5xl font-bold leading-[.95] [overflow-wrap:anywhere] max-md:text-[34px]';
// A dot follows a fact, so a wrapped line never starts with one. The flag, when there is one, comes first.
export const PH_FACTS = "ph-facts flex flex-wrap items-center text-sm text-muted-foreground [&_.flag]:mr-2 [&>span:not(:last-child)]:after:mx-[.5em] [&>span:not(:last-child)]:after:text-muted-foreground/60 [&>span:not(:last-child)]:after:content-['·']";
export const PH_ACTS = 'ph-acts mt-1 flex flex-wrap gap-2';

/** The way back to the scores. `onLeave` is the match page's: its header shrinks back into the match's row (./grow.ts). */
export const Back = ({ onLeave }: { onLeave?: () => void }) => (
  <Link className="back" href="/" scroll={!onLeave} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; goingBack(); onLeave?.(); }}>
    <BackIcon />All matches
  </Link>
);

// The line beside the way back: the game's tag, the event, and on a team, player or event page what kind of page it is.
export const EV = 'ev min-w-0 gap-2.5 overflow-hidden max-md:gap-2';
export const DIM = 'dim whitespace-nowrap text-muted-foreground';

/** What a page shows before its data has arrived, and when it could not be had. `what` is "team", "player", or "event". */
export function Waiting({ error, what }: { error: unknown; what: 'team' | 'player' | 'event' }) {
  const paused = error instanceof LoadError && error.status === 503;
  return (
    <div className={PAGE}>
      <nav className={CRUMBS} aria-label="Breadcrumb"><Back /></nav>
      {!error ? (
        // As tall as a page header with a one-line name (PHEAD, measured 2026-12-17): 180px; on a phone 270px for a team or a
        // player with results (their last-five squares take a line), 170px for an event. Then the two columns under it.
        <div aria-busy="true">
          <div className={cn('skel h-[180px] rounded-2xl', what === 'event' ? 'max-md:h-[170px]' : 'max-md:h-[270px]')} />
          <div className={GRID}><div className="skel h-[420px] rounded-xl" /><div className="skel h-[420px] rounded-xl" /></div>
        </div>
      ) : missing(error) ? (
        <div className={EMPTY}><b>There is no {what} with that number</b>The address may be mistyped. Search at the top of the page finds teams, players, and events.</div>
      ) : (
        <div className={EMPTY}>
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
  return <a className={cn(CHIP, 'out')} href={href} target="_blank" rel="noopener noreferrer">Full history on Liquipedia<OutIcon /></a>;
}

/** "Live", a time today, or a day and a time: "Tomorrow 3:00 PM", "Dec 12 3:00 PM". */
export function whenText(m: Match, now: Date): string {
  if (m.status === 'live') return 'Live';
  if (!m.startsAt) return 'Time to be set';
  return dayKey(m.startsAt) === dayKey(now) ? fmtTime(m.startsAt) : `${dayOrDate(m.startsAt, now)} ${fmtTime(m.startsAt)}`;
}

// A win or a loss as a small square, green or red (Collin, 2026-12-17). The Last 5 marks are the same squares.
export const WL = (won: boolean) =>
  cn('wl grid size-7 flex-none place-items-center rounded-md text-xs font-bold not-italic ring-1 ring-inset',
    won ? 'w bg-win/15 text-win ring-win/30' : 'l bg-loss/12 text-loss ring-loss/25');

/** A row's second line: the event, which opens its page, and the stage. */
function EventLine({ m }: { m: Match }) {
  return (
    <span className="sev mt-0.5 block truncate text-xs text-muted-foreground">
      <Link className="relative z-[2] decoration-1 underline-offset-2 hover:text-foreground hover:underline" href={`/event/${m.event.id}`} prefetch={false}>{m.event.name}</Link>
      {m.stage.name ? <> · {m.stage.name}</> : null}
    </span>
  );
}

/**
 * One row of a list of results or coming matches, seen from one team or player (Collin, 2026-12-17: one tidy row everywhere).
 * Two lines in three columns. Left: the win or loss, Live, or the day and the time. Middle: the opponent, and under it the
 * event and the stage. Right: the score or the format, and under it the date (or the game being played).
 * A match they are not a side of (a player's match for an earlier team) names both sides, with no win or loss.
 */
export function SideRow({ m, who, now }: { m: Match; who: Who | null; now: Date }) {
  // With "Hide scores" on, a result keeps its opponent, event, and date. The win or loss, the score, and the game number go.
  const hide = useHideScores();
  const f = who ? facing(m, who) : null;
  const over = m.status === 'finished';
  const live = m.status === 'live';
  const date = over ? shortDate(m.endedAt ?? m.startsAt ?? now, now) : whenText(m, now);
  const won = hide || !f ? null : f.won;
  const lost = over && won === false;
  const scored = (over || live) && !hide;
  const [a, b] = m.sides;
  const mark = live ? <span className="lv gap-1.5 font-semibold"><i className="pulse s" />Live</span>
    : over ? (won === null ? '' : won ? 'W' : 'L')
    : m.startsAt ? <><span className="block font-medium text-foreground/90">{dayOrDate(m.startsAt, now)}</span><span className="block text-xs text-muted-foreground">{fmtTime(m.startsAt)}</span></>
    : 'To be set';
  // On a phone "Bo3" leaves the opponent's name more room (2026-12-18). "First to" is rare and keeps its words.
  const short = m.format.type === 'best_of' ? `Bo${m.format.games}` : formatLabel(m);
  const score = !scored ? <><span className="max-md:hidden">{formatLabel(m)}</span><span className="md:hidden">{short}</span></>
    : f ? `${f.own} – ${f.their}` : `${a?.score ?? 0} – ${b?.score ?? 0}`;
  const under = live ? (hide ? '' : `Game ${liveGame(m)}`) : over ? date : '';
  // A side that lost a match named on both sides is quieter, as on the home page.
  const quiet = (i: 0 | 1) => (!hide && over && m.winner !== null && m.winner !== i ? 'lose font-normal text-muted-foreground' : '');
  return (
    <div
      className={cn(
        'srow relative grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 px-5 py-2.5 text-sm max-md:gap-x-3 max-md:px-4',
        '[:is(.srow,.mini)+&]:border-t [:is(.srow,.mini)+&]:border-border/60',
        over ? 'fin' : live ? 'live' : 'up',
        lost && 'lost',
        !f && 'both',
      )}
      data-match={m.id}
    >
      <MatchLink m={m} note={date} />
      <span className={cn('smark whitespace-nowrap', over ? (won === null ? 'size-7' : WL(won)) : 'w-[88px] text-sm max-md:w-[76px]')}>{mark}</span>
      <span className="min-w-0">
        <span className="sopp flex min-w-0 items-center gap-2 font-semibold [&>i]:font-normal [&>i]:not-italic [&>i]:text-muted-foreground [&_.lg]:[--s:22px] [&_.nm]:truncate">
          {f ? (
            <><i>vs</i><Logo of={f.opponent} /><span className="nm">{f.opponent?.name ?? 'To be decided'}</span></>
          ) : (
            <>
              <Logo of={a?.competitor} /><span className={cn('nm', quiet(0))}><span className="max-md:hidden">{a?.competitor.name ?? 'To be decided'}</span><span className="md:hidden">{shortName(a?.competitor)}</span></span>
              <i>vs</i>
              <Logo of={b?.competitor} /><span className={cn('nm', quiet(1))}><span className="max-md:hidden">{b?.competitor.name ?? 'To be decided'}</span><span className="md:hidden">{shortName(b?.competitor)}</span></span>
            </>
          )}
        </span>
        <EventLine m={m} />
      </span>
      <span className="grid justify-items-end gap-1 whitespace-nowrap text-right">
        <span className={cn('ssc num', scored ? 'font-display text-lg font-bold leading-none' : 'text-xs text-muted-foreground',
          scored && lost && 'text-muted-foreground', hide && (over || live) && 'plain')}>{score}</span>
        {under ? <span className="sdate num text-xs text-muted-foreground">{under}</span> : null}
      </span>
    </div>
  );
}

/** A name that opens a team's or a player's page, from inside a list. */
export const NameLink = ({ to, children }: { to: Who; children: ReactNode }) => (
  <Link className="nlink" href={pageOf(to)} prefetch={false}>{children}</Link>
);
