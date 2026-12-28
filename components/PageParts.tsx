'use client';

// The pieces the team, player and event pages share (Phase 12): the frame, the header with the match that matters now beside it,
// the rows of a list of matches, players and events, and what a page shows while it loads or when it could not be had.
// The look is in app/globals.css, "Phase 12: the event, team and player pages"; the drawings in docs/design-review/phase-12.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { useView } from '../app/providers';
import { useCutout } from '../lib/cutout';
import { LIVE, LoadError } from '../lib/fetch-json';
import { dayKey, dayOrDate, fmtTime, shortDate } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, liveGame, lost, shortName } from '../lib/home';
import { countryName, eventsOf, facing, flagOf, form, headSize, liquipedia, roleName, type Who } from '../lib/page-rules';
import type { Competitor, Match, Player } from '../lib/types';
import { useGrow } from '../lib/use-grow';
import { cn } from '../lib/utils';
import { Flag } from './Flag';
import { GameIcon } from './GameMark';
import { GameTabs } from './GameTabs';
import { growPage, type PageStub } from './grow';
import { BackIcon } from './icons';
import { Logo, Portrait, Silhouette, useTeamColor, useTeamColors } from './Logo';
import { MatchLink } from './MatchLink';
import { Clock, LiveDot } from './MatchRow';
import { Main, Score, goingBack, pageArrival, useArrive } from './Motion';
import { PageLink, eventStub, playerStub } from './PageLink';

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

/** The way back to the scores. `onLeave` is the match and event pages': the header shrinks back into its row (./grow.ts). */
export const Back = ({ onLeave }: { onLeave?: () => void }) => (
  <Link className="back" href="/" scroll={!onLeave} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; goingBack(); onLeave?.(); }}>
    <BackIcon />All matches
  </Link>
);

/* ---------- the header ---------- */

export type PageKind = 'team' | 'player' | 'event';

interface HeadProps {
  kind: PageKind;
  href: string;
  name: string;
  /** The page's colour. Left out for an event, whose header stays grey: the colours beside it are the two teams'. */
  color?: string;
  /** The big logo or photo: an element with the class `em`. */
  mark: ReactNode;
  facts?: ReactNode;
  foot?: ReactNode;
  /** The match that matters now (`HeadMatch`). Undefined while it is not known; null when there is none. */
  match?: ReactNode;
  box: RefObject<HTMLElement | null>;
}

/**
 * The header of a team, player or event page: the subject on its colour, and beside it the match that matters now. The seam between
 * them stands on the page's column gutter. It opens from that seam, or grows out of the row that was pressed (./grow.ts).
 */
export function PageHead({ kind, href, name, color, mark, facts, foot, match, box }: HeadProps) {
  // How the page arrives. Read once: a refresh must not play it again.
  const [arrival] = useState(() => pageArrival(href));
  useLayoutEffect(() => { if (arrival === 'grow' && box.current) growPage(box.current); }, [arrival, box]);
  const wide = headSize(name, kind === 'event' ? [64, 54, 44, 36, 30] : [76, 60, 44, 36, 30], 500, 152);
  const small = headSize(name, kind === 'event' ? [30, 26, 22, 18] : [43, 38, 34, 30, 26, 22, 18], kind === 'player' ? 190 : 205, 88);
  return (
    <article
      ref={box} className={cn('phead', `k-${kind}`, arrival === 'open' && 'open', arrival && 'comes', match === null && 'solo')}
      style={{ '--own': color, '--team': color, '--fw': `${wide}px`, '--fs': small } as CSSProperties}
    >
      <span className="own" aria-hidden="true" />
      <div className="hl">
        <div className="hl-t">
          <h1>{name}</h1>
          <div className="ph-facts late">{facts}</div>
        </div>
        <div className="ph-acts late">{foot}</div>
        {mark}
      </div>
      {match === undefined ? <i className="hd-wait" aria-hidden="true" /> : match}
      <i className="hd-dash" aria-hidden="true" />
    </article>
  );
}

/**
 * The right side of the header: the match being played, else the next one, else the last. `mine`: on a team's or a player's page
 * it is told from their side, on the other team's colour. On an event's page both teams stand on their own. The whole of it opens the match.
 */
export function HeadMatch({ m, mine, now }: { m: Match; mine: Competitor | null; now: Date }) {
  const hide = useHideScores();
  const f = mine ? facing(m, mine) : null;
  const other = f ? m.sides.findIndex((s) => s.competitor === f.opponent) : -1;
  const [a, b] = [m.sides[0]?.competitor, m.sides[1]?.competitor];
  const pairOf = useTeamColors(mine ?? a, mine ? f?.opponent : b) as Record<string, string>;
  const colors = mine ? { '--c1': pairOf['--c2'], '--c2': pairOf['--c2'] } : pairOf;
  const [live, over] = [m.status === 'live', m.status === 'finished'];
  const dash = <i className="dash d" aria-hidden="true" />;
  const words = live ? <><LiveDot />{hide ? 'Live now' : `Live now, game ${liveGame(m)}`}</> : over ? 'Last result' : 'Next match';
  const when = live || !(m.startsAt ?? m.endedAt) ? '' : over ? shortDate(m.endedAt ?? m.startsAt ?? now, now) : dayOrDate(m.startsAt as string, now);
  const scored = (live || over) && !hide;
  const scores = mine && f ? [f.own, f.their] : [m.sides[0]?.score ?? 0, m.sides[1]?.score ?? 0];
  const middle = scored
    ? <><span className="sa"><Score value={scores[0]} of={`${m.id}-head-0`} /></span>{dash}<span className="sb"><Score value={scores[1]} of={`${m.id}-head-1`} /></span></>
    : live || over ? <span className="word">{live ? 'Playing now' : 'Played'}</span>
    : m.startsAt ? <span className="time"><Clock at={m.startsAt} /></span>
    : <span className="word">Time to be set</span>;
  // The classes that name a match's parts let it grow into its page (./grow.ts). Seen from one side, only the other team is shown.
  const k = other === 1 ? 'b' : 'a';
  return (
    <section className={cn('next hr', mine ? 'one' : 'two')} style={colors as CSSProperties} data-part="next" data-match={m.id} data-live={live ? '' : undefined}>
      <span className="halves" aria-hidden="true"><i /><i /></span>
      <MatchLink m={m} />
      <h2 className="tp"><span>{words}</span><span>{when}</span></h2>
      {mine ? (
        <>
          <div className="md fig">{middle}</div>
          <div className="bt2">
            <span className={`l${k}`}><Logo of={f?.opponent} full under /></span>
            <p className={`n${k}`}><span><b>{f?.opponent?.name ?? 'To be decided'}</b><small>{[m.stage.name, formatLabel(m).toLowerCase()].filter(Boolean).join(', ')}</small></span></p>
          </div>
        </>
      ) : (
        <>
          <div className="md fig"><span className="la"><Logo of={a} full under /></span>{scored ? middle : <span className="mid">{middle}</span>}<span className="lb"><Logo of={b} full under /></span></div>
          <p className="vs2"><span className="na"><span>{shortName(a)}</span></span><span className="nb"><span>{shortName(b)}</span></span></p>
        </>
      )}
    </section>
  );
}

/** A team's or an event's logo, big in the header. */
export const HeadLogo = ({ of }: { of: Parameters<typeof Logo>[0]['of'] }) => <span className="em"><Logo of={of} full under /></span>;

/** A player in the header. A cut-out photo stands on the card and out above it; any other sits in a frame; with none, the blank profile picture. */
export function HeadPhoto({ photo }: { photo: string | null }) {
  const kind = useCutout(photo);
  if (photo && kind === null) return <span className="em" />;
  if (photo && kind === 'cut') return <span className="em cut"><img src={photo} alt="" /></span>;
  return <span className="em tile">{photo && kind === 'framed' ? <img src={photo} alt="" /> : <Silhouette />}</span>;
}

/** The last few results as small squares, latest first. */
export function Form({ results, who, now }: { results: Match[]; who: Who; now: Date }) {
  const hide = useHideScores();
  const marks = form(results, who, now);
  if (hide || !marks.length) return null;
  const said = marks.map((x) => (x === 'W' ? 'won' : 'lost')).join(', ');
  return (
    <div className="form" role="img" aria-label={`Last ${marks.length} results, latest first: ${said}`}>
      <span>Last {marks.length}</span>
      {marks.map((x, i) => <i className={cn('wl', x === 'W' ? 'w' : 'l')} key={i}>{x}</i>)}
    </div>
  );
}

/** The one link that leaves the site for more. It opens Liquipedia's search for the name, in that game's wiki. */
export function Liquipedia({ game, name }: { game: string | null | undefined; name: string }) {
  const href = liquipedia(game, name);
  if (!href) return null;
  return <a className="out" href={href} target="_blank" rel="noopener noreferrer">Full history on Liquipedia</a>;
}

/* ---------- before the page is in, and when it could not be had ---------- */

/** What stands in the page's place: the header's placeholder, as tall as the header, or why there is no page. */
export function Waiting({ error, what }: { error: unknown; what: PageKind }) {
  const paused = error instanceof LoadError && error.status === 503;
  if (!error) return <div className={cn('skel mskel pg', `k-${what}`)} aria-busy="true" key="wait" />;
  return missing(error) ? (
    <div className="empty"><b>There is no {what} with that number</b>The address may be mistyped. Search at the top of the page finds teams, players, and events.</div>
  ) : (
    <div className="empty">
      <b>This {what} is unavailable right now</b>
      {paused ? 'Team, player, and event pages are paused for up to an hour. Live scores are not affected.' : 'The page tries again every minute.'}
    </div>
  );
}

/** What was pressed to come here, or null: its header can be drawn before the page's own data is in. Read once. */
export { pagePressed } from './grow';
export type { PageStub };

/* ---------- lists ---------- */

/** "Live", a time today, or a day and a time: "Tomorrow 3:00 PM", "Dec 12 3:00 PM". */
export function whenText(m: Match, now: Date): string {
  if (m.status === 'live') return 'Live';
  if (!m.startsAt) return 'Time to be set';
  return dayKey(m.startsAt) === dayKey(now) ? fmtTime(m.startsAt) : `${dayOrDate(m.startsAt, now)} ${fmtTime(m.startsAt)}`;
}

export const Quiet = ({ children }: { children: ReactNode }) => <p className="quiet">{children}</p>;

/** A section with its wide title. Its rows open as it scrolls into view (`useArrive`); `moves` is off on a page come back to. */
export function Part({ name, title, moves, busy, children }: { name: string; title: string; moves: boolean; busy?: boolean; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const part = useArrive(box, moves);
  return <section ref={box} className={part || undefined} data-part={name} aria-busy={busy}><h2 className="ttl">{title}</h2>{children}</section>;
}

/**
 * One row of a list of results or coming matches, seen from one team or player: won or lost, the opponent, the event and the stage
 * under them, the score or the time, and the day. A match they are not a side of (a player's match for an earlier team) names both
 * sides, with no win or loss. Under the mouse the row fills with the two teams' colours.
 */
export function SideRow({ m, who, now, i = 0 }: { m: Match; who: Competitor | null; now: Date; i?: number }) {
  // With "Hide scores" on, a result keeps its opponent, event, and date. The win or loss, the score, and the game number go.
  const hide = useHideScores();
  const f = who ? facing(m, who) : null;
  const [over, live] = [m.status === 'finished', m.status === 'live'];
  const [a, b] = m.sides;
  const colors = useTeamColors(f ? who : a?.competitor, f ? f.opponent : b?.competitor);
  const won = hide || !f || !over ? null : f.won;
  const date = over ? shortDate(m.endedAt ?? m.startsAt ?? now, now) : live ? (hide ? 'Live' : `Game ${liveGame(m)}`) : m.startsAt ? dayOrDate(m.startsAt, now) : '';
  const score = f ? [f.own, f.their] : [a?.score ?? 0, b?.score ?? 0];
  const quiet = (k: 0 | 1) => (!hide && lost(m, k) ? 'nm lose' : 'nm');
  return (
    <div className={cn('srow', over ? 'fin' : live ? 'live' : 'up', won === false && 'lost', !f && 'both')} style={{ ...colors, '--i': i } as CSSProperties} data-match={m.id}>
      <span className="ro" aria-hidden="true"><b /><b /></span>
      <MatchLink m={m} note={over ? date : whenText(m, now)} />
      <span className="smark">{live ? <LiveDot /> : won === null ? null : <i className={cn('wl', won ? 'w' : 'l')}>{won ? 'W' : 'L'}</i>}</span>
      {f ? <Logo of={f.opponent} /> : null}
      <span className="sinfo">
        <span className="sopp">
          {f ? <span className="nm">{f.opponent?.name ?? 'To be decided'}</span> : (
            <><Logo of={a?.competitor} /><span className={quiet(0)}>{shortName(a?.competitor)}</span><i>vs</i><Logo of={b?.competitor} /><span className={quiet(1)}>{shortName(b?.competitor)}</span></>
          )}
        </span>
        <span className="sev"><PageLink to={eventStub(m.event)}>{m.event.name}</PageLink>{m.stage.name ? `, ${m.stage.name}` : ''}</span>
      </span>
      {(over || live) && !hide ? <span className="ssc fig">{score[0]}<i className="dash" aria-hidden="true" /><span className="vh"> – </span>{score[1]}</span>
        : over || live ? <span className="ssc plain" />
        : m.startsAt ? <span className="ssc fig"><Clock at={m.startsAt} /></span> : <span className="ssc plain">Time to be set</span>}
      <span className="sdate">{date}</span>
    </div>
  );
}

/** A list of coming matches or results. Null means it could not be loaded. */
function MatchList({ title, matches, who, now, part, none, moves }: {
  title: string; matches: Match[] | null; who: Competitor | null; now: Date; part: string; none?: string; moves: boolean;
}) {
  return (
    <Part name={part} title={title} moves={moves}>
      {!matches ? <Quiet>These matches are unavailable right now.</Quiet>
        : !matches.length ? <Quiet>{none}</Quiet>
        : <div className="srows">{matches.map((m, i) => <SideRow m={m} who={who} now={now} i={i} key={m.id} />)}</div>}
    </Part>
  );
}

/**
 * A team's or a player's matches: those to come, then `results`. The two grow as one list (`useGrow`), so the results wait
 * until every coming match is drawn, and are never pushed down the screen. `id` is the page's address.
 */
export function MatchLists({ id, later, results, title, none, ...rest }: {
  id: string; later: Match[]; results: Match[] | null; title: string; none: string; who: Competitor; now: Date; moves: boolean;
}) {
  const total = later.length + (results?.length ?? 0);
  const [count, end] = useGrow(total, id);
  const left = count - later.length;
  return (
    <>
      {later.length ? <MatchList title="Upcoming" matches={later.slice(0, count)} part="upcoming" {...rest} /> : null}
      {left > 0 || (left === 0 && !results?.length) ? <MatchList title={title} matches={results && results.slice(0, left)} part="results" none={none} {...rest} /> : null}
      {count < total ? <div ref={end} aria-hidden="true" /> : null}
    </>
  );
}

/**
 * Players in a list, each opening their own page. Role first for games that number their positions.
 * A team's roster leaves out players who are no longer active; an event's lineup (`all`) is everyone the team entered with.
 */
export function Roster({ players, team, all = false }: { players: Player[]; team: Competitor; all?: boolean }) {
  const color = useTeamColor(team);
  const order = (p: Player) => (p.role && /^\d$/.test(p.role) ? Number(p.role) : 9);
  const list = [...players].filter((p) => all || p.active).sort((a, b) => order(a) - order(b) || a.handle.localeCompare(b.handle));
  return (
    <ul className="roster" style={{ '--team': color } as CSSProperties}>
      {list.map((p, i) => (
        <li key={p.id} style={{ '--i': i } as CSSProperties}>
          <PageLink className="pn" to={playerStub(p, team)}>
            <Portrait of={p} />
            <span className="pt"><b data-g="name">{p.handle}</b><small><Flag code={p.country} /><span>{[[p.firstName, p.lastName].filter(Boolean).join(' '), flagOf(p.country) ? null : countryName(p.country)].filter(Boolean).join(', ')}</span></small></span>
            {p.role ? <span className="prole">{roleName(p.role)}</span> : null}
          </PageLink>
        </li>
      ))}
    </ul>
  );
}

/** The events a list of matches belongs to, each opening its page: the home page's rows. */
export function EventList({ matches, moves }: { matches: Match[]; moves: boolean }) {
  const events = eventsOf(matches);
  if (!events.length) return null;
  return (
    <Part name="events" title="Events" moves={moves}>
      <div className="s-events">
        {events.map((e, i) => (
          <div className="erow" key={e.event.id} data-event={e.event.id} data-grow style={{ '--i': i } as CSSProperties}>
            <PageLink className="mlink" to={eventStub(e.event)} label={`Open ${e.event.name}`} />
            <GameIcon game={e.game} />
            <div className="et"><p><Logo of={{ name: e.event.league, logo: e.event.logo }} mini /><b data-g="name">{e.event.name}</b></p><p className="eline">{e.stage}</p></div>
          </div>
        ))}
      </div>
    </Part>
  );
}
