'use client';

// The match page: the score, the stream, each game of the series, the lineups,
// the other matches of the stage, and earlier meetings of the two teams.

import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { useView } from '../app/providers';
import { LIVE, LoadError, getJson, loadMatch } from '../lib/fetch-json';
import { starred, type Following } from '../lib/following';
import { dayOrDate, fmtTime, shortDate, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, hostName, languageName, liveGame, lost, overlay, seriesLength, shortName } from '../lib/home';
import { aroundMatch, detailsRefreshMs, gameRows, gamesNotNeeded, mayHaveDetails, playerAddress, playsHere, refreshMs, streamLanguages, streamNames, type GameRow } from '../lib/match-page';
import { countryName, flagOf, pageOf } from '../lib/page-rules';
import type { Lineup, Match, MatchDetails, MatchMore, Player, Side, Stream } from '../lib/types';
import { keepIfOver, useEnded } from '../lib/use-ended';
import { useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { useTitle } from '../lib/use-title';
import { cn } from '../lib/utils';
import { FollowChip, toggleSide } from './Follow';
import { Flag } from './Flag';
import { GameDetail } from './GameDetail';
import { GameIcon } from './GameMark';
import { GameTabs } from './GameTabs';
import { growInto, leave, pressedMatch } from './grow';
import { MapDetail } from './MapDetail';
import { BigPlayIcon, OutIcon, SiteIcon, hasSiteIcon } from './icons';
import { Logo, useTeamColors } from './Logo';
import { Clock, LiveDot } from './MatchRow';
import { Mini, leadOf } from './Mini';
import { Glide, Main, Score, arrivalOf, goingBack, lean, useArrive, useGlide } from './Motion';
import { Back } from './PageParts';

const OUT = { target: '_blank', rel: 'noopener noreferrer' } as const;
const missing = (err: unknown): boolean => err instanceof LoadError && (err.status === 404 || err.status === 400);
const sideName = (s: Side | undefined): string => s?.competitor.name ?? 'To be decided';

/** A copy of the match from a list the visitor has already loaded: the live list, a day of the schedule, or their teams' matches. */
function listed(client: QueryClient, id: number): Match | undefined {
  for (const key of ['live', 'matches', 'following']) {
    for (const [, data] of client.getQueriesData<{ matches?: Match[] }>({ queryKey: [key] })) {
      const hit = data?.matches?.find((m) => m.id === id);
      if (hit) return hit;
    }
  }
  return undefined;
}

/** "today", "tomorrow", "Friday", or "Jan 15", for the middle of a sentence. */
function dayInSentence(t: string, now: Date): string {
  const day = dayOrDate(t, now);
  return ['Today', 'Tomorrow', 'Yesterday'].includes(day) ? day.toLowerCase() : day;
}

/* ---------- the header: two halves in the teams' colours, and the score across the middle ---------- */

function HeadSide({ s, i, m, following, grew }: { s: Side | undefined; i: 0 | 1; m: Match; following: Following; grew: boolean }) {
  const c = s?.competitor;
  return (
    <div className={`who ${i ? 'wb' : 'wa'}`}>
      <Logo of={c} full under={grew} />
      <h2 data-long={c?.name.split(/\s+/).some((w) => w.length > 6) ? '' : undefined}>{c ? <Link href={pageOf(c)} prefetch={false}>{c.name}</Link> : sideName(s)}</h2>
      {c ? <FollowChip on={starred(following, c)} name={c.name} onToggle={() => toggleSide(c, m.game.name)} /> : null}
    </div>
  );
}

const sentence = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/**
 * How things stand, at the header's right: "Live, game 2 of 3", "Final, today", "Starts in 5h 20m".
 * With "Hide scores" on: not which game a live series is in, and not that a match ended by forfeit.
 */
function standing(m: Match, now: Date, hide: boolean): string {
  if (m.status === 'live') return hide ? 'Live' : `Live, game ${liveGame(m)} of ${seriesLength(m)}`;
  if (m.status === 'finished') {
    const at = m.endedAt ?? m.startsAt;
    return `${m.forfeit && !hide ? 'Forfeit' : 'Final'}${at ? `, ${dayInSentence(at, now)}` : ''}`;
  }
  if (m.status !== 'upcoming' || !m.startsAt) return formatLabel(m);
  const wait = until(m.startsAt, now);
  return `${aroundMatch(m, now) === 'pre' ? 'Pre-show, starts' : 'Starts'} ${wait}`.replace(/starts Starting soon/i, (s) => (s.startsWith('S') ? 'Starting soon' : 'starting soon'));
}

function Head({ m, now, following, arrival, box }: { m: Match; now: Date; following: Following; arrival: 'grow' | 'open' | null; box: RefObject<HTMLElement | null> }) {
  const [a, b] = [m.sides[0], m.sides[1]];
  const hide = useHideScores();
  const style = useTeamColors(a?.competitor, b?.competitor);
  const [opens] = useState(arrival === 'open');
  // Before the first picture of this page: the row or card that was pressed grows into this header.
  useLayoutEffect(() => { if (arrival === 'grow' && box.current) growInto(box.current); }, []);

  const played = m.status === 'live' || m.status === 'finished';
  const digit = (i: 0 | 1) => <b className={!hide && lost(m, i) ? 'lose' : undefined}><Score value={m.sides[i]?.score ?? 0} of={`${m.id}-${i}`} /></b>;
  const middle = played
    ? (hide ? <div className="big vs">vs</div> : <div className="big">{digit(0)}<i className="dash" aria-hidden="true" />{digit(1)}</div>)
    : m.status === 'upcoming' && m.startsAt ? <div className="big time"><Clock at={m.startsAt} /></div>
    : <div className="big word">{m.status === 'canceled' ? 'Canceled' : m.status === 'postponed' ? 'Postponed' : 'Time to be set'}</div>;
  const foot = played ? (hide ? `Score hidden, ${formatLabel(m).toLowerCase()}` : null)
    : m.status === 'upcoming' && m.startsAt ? `${dayOrDate(m.startsAt, now)}, ${formatLabel(m).toLowerCase()}` : null;
  return (
    // The home page's featured card, as wide as the page. A finished match keeps the winner's colour only.
    <article ref={box} className={cn('hero mhead', !played && 'up', opens && 'open')} style={style} data-lost={!hide && lost(m, 0) ? 'a' : !hide && lost(m, 1) ? 'b' : undefined} {...lean}>
      <span className="halves" aria-hidden="true"><i /><i /></span>
      <h1 className="vh">{sideName(a)} vs {sideName(b)}</h1>
      <header className="h-top late">
        <span className="ev">
          <GameIcon game={m.game.name} />
          <span className="ev-n"><Link href={`/event/${m.event.id}`} prefetch={false}>{m.event.name}</Link>{' '}<span className="ev-s">{m.stage.name}</span></span>
        </span>
        <span className="h-end">{m.status === 'live' ? <LiveDot /> : null}{standing(m, now, hide)}</span>
      </header>
      <div className="score fig">
        <HeadSide s={a} i={0} m={m} following={following} grew={arrival === 'grow'} />
        {middle}
        <HeadSide s={b} i={1} m={m} following={following} grew={arrival === 'grow'} />
      </div>
      {foot ? <p className="h-foot late">{foot}</p> : null}
    </article>
  );
}

/* ---------- the stream ---------- */

/** The play button leans a little toward the mouse. */
const follow = {
  onPointerMove: (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    const b = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--px', `${((e.clientX - b.left - b.width / 2) * 0.1).toFixed(1)}px`);
    e.currentTarget.style.setProperty('--py', `${((e.clientY - b.top - b.height / 2) * 0.1).toFixed(1)}px`);
  },
  onPointerLeave: (e: PointerEvent<HTMLElement>) => { e.currentTarget.style.removeProperty('--px'); e.currentTarget.style.removeProperty('--py'); },
};

/**
 * The stream: a big screen with a play button while it can be watched, and one slim line when it cannot (a match that is over, or
 * not on yet). Nothing is loaded from a stream site until the visitor presses play.
 */
function Watch({ m, now }: { m: Match; now: Date }) {
  // The stream being played. It keeps playing when the match ends, until the visitor leaves the page.
  const [playing, setPlaying] = useState<Stream | null>(null);
  const view = useView();
  const frame = useRef<HTMLIFrameElement>(null);

  const here = m.streams.filter((s) => playsHere(m, s, now));
  const first = m.streams[0] ?? null;
  const best = here[0] ?? null;
  const over = m.status === 'finished';
  // The stream is on around the match (Collin, 2026-12-09): from 15 minutes before the start, and for 10 minutes after the end.
  const on = aroundMatch(m, now);
  const names = streamNames(m.streams);
  const languages = streamLanguages(m.streams);
  const name = (s: Stream) => names[m.streams.findIndex((x) => x.url === s.url)] ?? `${hostName(s.host)} · ${languageName(s.language)}`;

  // "Watch live" on the home page leaves a note of the match it was pressed for. The visitor has already asked to watch,
  // so the stream starts as the page opens. The note is read once, here, and cleared.
  // It is not in the page address. A link that was copied or typed can never start a stream by itself.
  useEffect(() => {
    if (best && view.watch.current === m.id) setPlaying(best);
    view.watch.current = null;
  }, []);

  // The play button is gone once the stream starts. Keyboard focus would be left nowhere, so it moves to the player.
  useEffect(() => {
    if (playing && document.activeElement === document.body) frame.current?.focus({ preventScroll: true });
  }, [playing]);

  // Nothing is loaded from a stream site until the visitor presses play.
  const src = playing ? playerAddress(playing, window.location.hostname) : null;
  const place = (s: Stream) => `${hostName(s.host)}, in ${languageName(s.language)}`;
  const big = !!src || ((m.status === 'live' || !!on) && !!best);
  const say = (title: string, more?: string) => <p><b>{title}</b>{more ? <small>{more}</small> : null}</p>;
  let screen: ReactNode;
  if (playing && src) {
    screen = (
      <iframe
        ref={frame}
        key={src}
        src={src}
        title={`Stream: ${name(playing)}`}
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
      />
    );
  } else if (m.status === 'canceled') screen = say('This match was called off', 'It will not be played.');
  else if (m.status === 'postponed') screen = say('This match was postponed', 'A new time has not been set yet.');
  else if (!first) screen = say('No stream listed', over ? 'None was listed for this match.' : 'This event has not listed one yet.');
  else if (m.status === 'live' || on) {
    screen = best ? (
      <button className="playbtn" type="button" aria-label={`Play the stream: ${name(best)}`} onClick={() => setPlaying(best)} {...follow}>
        <span className="play"><BigPlayIcon /></span>
        <b>{on === 'pre' ? 'Watch the pre-show' : on === 'post' ? 'Watch the post-show' : `Watch the ${best.official ? 'official ' : ''}stream`}</b>
        <small>{place(best)}</small>
      </button>
    ) : say(`This stream plays on ${hostName(first.host)}`, 'It cannot be shown inside this page. The link opens it.');
  } else if (over) {
    screen = best ? (
      <button className="playbtn" type="button" aria-label={`Play the replay: ${name(best)}`} onClick={() => setPlaying(best)}>
        <span className="play"><BigPlayIcon /></span>
        <span><b>Watch the replay</b><small>The {hostName(best.host)} recording of the broadcast. It can start before this match does.</small></span>
      </button>
    ) : say('This match has ended', `${hostName(first.host)} shows the channel, not a replay of this match.`);
  } else {
    screen = playerAddress(first, 'localhost')
      ? say(`The ${first.official ? 'official ' : ''}stream plays here once the match is live`, place(first))
      : say(`The stream is on ${hostName(first.host)}`, 'It cannot be shown inside this page.');
  }

  return (
    // One tree whichever it is, so a stream that is playing goes on when the match ends.
    <div className={cn('watchbox', !big && 'slim')}>
      <section className={cn('player', src ? 'on' : !big && 'idle')} aria-label="Stream">{screen}</section>
      {m.streams.length ? (
        <div className="pl-bar">
          {m.streams.map((s, i) => {
            // The language beside the site's icon (Collin, 2026-12-17); a site with no icon is named. The spoken name and the
            // tooltip keep the site.
            const text = hasSiteIcon(s.host) ? languages[i] : name(s);
            return playsHere(m, s, now) ? (
              <button className="chan" type="button" aria-pressed={playing?.url === s.url} aria-label={name(s)} title={name(s)} onClick={() => setPlaying(s)} key={`${s.url} ${i}`}>
                <SiteIcon host={s.host} /><span className="ct">{text}</span>
              </button>
            ) : (
              // The key goes before the spread. After it, the compiler falls back to createElement, and React then asks for keys on the link's own children.
              <a key={`${s.url} ${i}`} className="chan" href={s.url} aria-label={name(s)} title={name(s)} {...OUT}>
                <SiteIcon host={s.host} /><span className="ct">{text}</span><OutIcon />
              </a>
            );
          })}
          {m.status === 'live' ? <span className="note">Scores can run a few minutes behind the stream.</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- the games of the series ---------- */

/** A map's rounds, the winner's first: "13-10". */
const Rounds = ({ a, b }: { a: number; b: number }) => <span className="len fig rounds">{a}<i className="dash" aria-hidden="true" />{b}</span>;

/**
 * The games as blocks under the header, each in its winner's colour (Phase 12). A game with details is a button: it opens them
 * under the blocks, at the page's full width. One game is open at a time.
 * `first`: the game that stands open when the page arrives (a finished match's first), until the visitor picks.
 */
function Games({ m, details, first, waits }: { m: Match; details: MatchDetails | undefined; first: number | null; waits: boolean }) {
  const hide = useHideScores();
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  const style = useTeamColors(m.sides[0]?.competitor, m.sides[1]?.competitor);
  const row = useRef<HTMLDivElement>(null);
  const rows = hide ? [] : gameRows(m);
  const spare = hide ? [] : gamesNotNeeded(m);
  const n = rows.length + spare.length;
  const detailOf = (k: number | null) => details?.games.find((g) => g.number === k);
  const mapOf = (k: number | null) => details?.maps?.find((g) => g.number === k);
  const open = picked === undefined ? first : picked;
  const [d, md] = [detailOf(open), mapOf(open)];
  const glide = useGlide(row, `${m.id}|${open}|${n}|${!!d || !!md}`, '.gp-at:has([aria-expanded="true"])');
  if (m.status !== 'live' && m.status !== 'finished') return null;
  // Even a list of games with no winners says how long the series ran.
  if (hide) return <section aria-label="Games" data-part="games"><p className="quiet">The result of each game is hidden while Hide scores is on.</p></section>;
  if (!rows.length) return <section aria-label="Games" data-part="games"><p className="quiet">{m.forfeit ? 'This match was decided by forfeit. No games were played.' : 'The result of each game is not listed for this match.'}</p></section>;

  // Each block stands in a place of its own, which slides in as the page opens. The block itself turns from plain to pressable when
  // its details arrive, and must not slide in again for that.
  const place = (i: number, key: number | null, block: ReactNode) => <div className="gp-at" style={{ '--i': Math.abs(i - (n - 1) / 2) } as CSSProperties} key={key}>{block}</div>;
  const block = (r: GameRow) => {
    if (r.state !== 'finished') {
      return (
        <div className={cn('gp', r.state === 'live' ? 'now' : 'idle')}>
          <span className="g-t"><small><span>Game </span>{r.number}</small>{r.state === 'live' ? 'On now' : r.state === 'next' ? 'To come' : 'If needed'}</span>
          {r.state === 'live' ? <LiveDot /> : null}
        </div>
      );
    }
    const winner = r.winner === null ? undefined : m.sides[r.winner]?.competitor;
    const map = mapOf(r.number);
    const has = !!map || !!detailOf(r.number);
    const inside = (
      <>
        <span className="g-t">
          <small><span>Game </span>{r.number}{map ? <em>, {map.name}</em> : null}</small>
          {winner ? <><Logo of={winner} /><b>{shortName(winner)}</b></> : <b className="none">Played</b>}
        </span>
        {map && r.winner !== null ? <Rounds a={map.rounds[r.winner]} b={map.rounds[r.winner === 0 ? 1 : 0]} />
          : r.minutes ? <span className="len fig">{r.minutes}<small>min</small></span> : null}
      </>
    );
    const block = {
      className: 'gp won', style: { background: r.winner === null ? undefined : `var(--c${r.winner + 1})` },
      // Pointing at a game points at the team that won it, in the header.
      onPointerEnter: (e: PointerEvent<HTMLElement>) => {
        const head = e.pointerType === 'touch' || r.winner === null ? null : document.querySelector<HTMLElement>('.mhead');
        if (head) head.dataset.lean = r.winner ? 'b' : 'a';
      },
      onPointerLeave: () => { const head = document.querySelector<HTMLElement>('.mhead'); if (head) delete head.dataset.lean; },
    };
    if (!has) return <div {...block}>{inside}</div>;
    const said = `Game ${r.number}${map ? `, ${map.name}` : ''}${winner ? `, won by ${winner.name}` : ''}`;
    return (
      <button type="button" {...block} aria-expanded={open === r.number} aria-controls={open === r.number ? `gd-${m.id}` : undefined}
        aria-label={`${said}: ${map ? 'rounds and players' : 'draft and heroes'}`} onClick={() => setPicked(open === r.number ? null : r.number)}>
        {inside}
      </button>
    );
  };
  return (
    <section aria-label="Games" data-part="games">
      <div ref={row} className={cn('strip', n > 3 && 'tight', n > 5 && 'many')} style={{ ...style, '--n': n } as CSSProperties}>
        {rows.map((r, i) => place(i, r.number, block(r)))}
        {spare.map((k, i) => place(rows.length + i, k, <div className="gp idle"><span className="g-t"><small><span>Game </span>{k}</small>Not needed</span></div>))}
        <Glide at={glide} below={7} />
      </div>
      {/* `key`: another game is another panel, so it opens afresh. */}
      {md ? <MapDetail key={open} m={m} d={md} veto={details?.veto ?? []} id={`gd-${m.id}`} />
        : d ? <GameDetail key={open} m={m} d={d} id={`gd-${m.id}`} />
        : waits ? <div className="gd-wait" aria-busy="true" key="wait"><i className="dash" /></div> : null}
    </section>
  );
}

/* ---------- the lineups, and the two lists at the side ---------- */

interface PartProps {
  m: Match;
  /** Undefined while it is loading. */
  more: MatchMore | undefined;
  failed: boolean;
  now: Date;
  /** The page opens or grows: its lists part as they are scrolled to. */
  moves: boolean;
}

/** A player's photo on the team's colour. With none, or one that cannot be loaded, the first letter of the name (as drawn, Phase 12). */
function Portrait({ p }: { p: Player }) {
  const [gone, setGone] = useState(false);
  return (
    <span className="face" aria-hidden="true">
      {p.photo && !gone ? <img src={p.photo} alt="" loading="lazy" onError={() => setGone(true)} /> : <i>{p.handle.charAt(0).toUpperCase()}</i>}
    </span>
  );
}

/** One team's players. On a wide page the two teams face each other across the middle, their photos meeting there. */
function LineupList({ side, lineup, i }: { side: Side; lineup: Lineup | null; i: number }) {
  return (
    <div className="lu" style={{ '--team': `var(--c${i + 1})` } as CSSProperties}>
      <h3 className="vh">{side.competitor.name}</h3>
      {lineup ? (
        <ul>
          {lineup.players.map((p, n) => (
            <li key={p.id} style={{ '--i': n } as CSSProperties}>
              <Link className="pn" href={`/player/${p.id}`} prefetch={false}>
                <Portrait p={p} />
                <span className="pt"><b>{p.handle}</b><small><Flag code={p.country} /><span>{[[p.firstName, p.lastName].filter(Boolean).join(' '), flagOf(p.country) ? null : countryName(p.country)].filter(Boolean).join(', ')}</span></small></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="quiet">{shortName(side.competitor)}: not listed.</p>}
    </div>
  );
}

function Lineups({ m, more, failed, moves }: PartProps) {
  const box = useRef<HTMLElement>(null);
  const part = useArrive(box, moves);
  const style = useTeamColors(m.sides[0]?.competitor, m.sides[1]?.competitor);
  // A one-on-one game has no lineups.
  if (m.sides.length > 0 && m.sides.every((s) => s.competitor.kind === 'player')) return null;
  const lineups = more?.lineups;
  return (
    <section ref={box} className={cn('lineups', part)} data-part="lineups" aria-busy={!more && !failed} style={style}>
      <h2 className="ttl">Lineups</h2>
      {!more && !failed ? <div className="lu-wait" />
        : !lineups ? <p className="quiet">Lineups are unavailable right now.</p>
        : lineups.some(Boolean) ? <div className="lus">{m.sides.map((s, i) => <LineupList side={s} lineup={lineups[i] ?? null} i={i} key={s.competitor.id} />)}</div>
        : <p className="quiet">This event has not listed its lineups yet.</p>}
    </section>
  );
}

/** `fresh` holds newer copies of some matches: the live list, and the ones that have just ended. They replace the stage's own copies. */
function StageMatches({ m, more, failed, now, moves, fresh }: PartProps & { fresh: Match[] }) {
  const box = useRef<HTMLElement>(null);
  const part = useArrive(box, moves);
  const stage = more?.stage;
  if (stage && !stage.total) return null;
  return (
    <section ref={box} className={part || undefined} data-part="stage" aria-busy={!more && !failed}>
      <h2 className="ttl">Also in {m.stage.name}</h2>
      {!more && !failed ? null
        : !stage ? <p className="quiet">The other matches are unavailable right now.</p>
        : <div className="mns">{overlay(stage.matches, fresh).map((x, i) => <Mini x={x} lead={leadOf(x, now)} i={i} key={x.id} />)}</div>}
    </section>
  );
}

function Meetings({ m, more, failed, now, moves }: PartProps) {
  const box = useRef<HTMLElement>(null);
  const part = useArrive(box, moves);
  const [a, b] = [m.sides[0], m.sides[1]];
  // Earlier meetings are looked up by the two sides' numbers, so there is no list while a side is undecided.
  if (!a || !b || a.competitor.kind !== b.competitor.kind) return null;
  const list = more?.meetings;
  return (
    // While the stage's list is loading, this one waits unseen: it would jump down the page when that arrives.
    <section ref={box} className={part || undefined} data-part="meetings" aria-busy={!more && !failed}>
      <h2 className="ttl">Earlier meetings</h2>
      {!more && !failed ? null
        : !list ? <p className="quiet">Earlier meetings are unavailable right now.</p>
        : list.length ? <div className="mns">{list.map((x, i) => <Mini x={x} lead={shortDate(x.endedAt ?? x.startsAt ?? now, now)} i={i} key={x.id} />)}</div>
        : <p className="quiet">These two have not played each other recently.</p>}
    </section>
  );
}

/* ---------- the page ---------- */

export function MatchView({ id }: { id: number }) {
  const clock = useNow();
  const client = useQueryClient();
  const router = useRouter();
  const view = useView();
  const following = useFollowing();
  // How this page arrives. Read once: a refresh must not play it again.
  const [arrival] = useState(() => arrivalOf(id));
  const head = useRef<HTMLElement>(null);

  const liveQ = useQuery(LIVE);
  const matchQ = useQuery({
    queryKey: ['match', id],
    queryFn: ({ signal }) => loadMatch(id, signal),
    // Coming from the home page, the row that was tapped (from any page) is shown at once while the fresh copy loads.
    placeholderData: () => listed(client, id) ?? pressedMatch(id),
    // With no match yet, the page tries again every minute, unless the answer was that there is no such match.
    refetchInterval: (q) => (q.state.data ? refreshMs(q.state.data) : missing(q.state.error) ? false : 60_000),
    // A match that is over is not asked for again, not even when the tab comes back into view. Nor is one that does not exist.
    staleTime: (q) => Math.max(keepIfOver(q), 15_000),
    refetchOnWindowFocus: (q) => !missing(q.state.error),
    retry: (count, err) => count < 1 && !missing(err),
  });
  const m = matchQ.data;
  const settled = m?.status === 'finished' || m?.status === 'canceled';
  const moreQ = useQuery({
    queryKey: ['match-more', id],
    queryFn: ({ signal }) => getJson<MatchMore>(`/api/match/${id}/more`, signal),
    // Asked again every 10 minutes while the match can still change. Never for a match that is over, or one that does not exist.
    refetchInterval: m && !settled ? 600_000 : false,
    staleTime: settled ? Infinity : 60_000,
    refetchOnWindowFocus: (q) => !missing(q.state.error),
    retry: (count, err) => count < 1 && !missing(err),
  });

  // The draft, heroes, and kills of each finished Dota 2 game, from OpenDota. Asked for once the match has a finished game,
  // and never while Hide scores is on: they would give results away, and the Games card is hidden then anyway.
  const hide = useHideScores();
  const detailsQ = useQuery({
    queryKey: ['match-details', id],
    queryFn: ({ signal }) => getJson<MatchDetails>(`/api/match/${id}/details`, signal),
    enabled: !!m && !hide && mayHaveDetails(m),
    refetchInterval: (q) => (m ? detailsRefreshMs(m, q.state.data, new Date()) : false),
    staleTime: (q) => (m && q.state.data && detailsRefreshMs(m, q.state.data, new Date()) === false ? Infinity : 60_000),
    refetchOnWindowFocus: false,
    retry: (count, err) => count < 1 && !missing(err),
  });

  // A finished match opens with its first game's details showing, right under the games. Until it is known whether it has any, what
  // comes below waits unseen, so nothing moves when they arrive (or do not). A match that ends while it is being watched opens none.
  const [opensDetails, setOpensDetails] = useState<boolean | null>(null);
  if (opensDetails === null && m) setOpensDetails(m.status === 'finished' && !hide && mayHaveDetails(m));
  // Four seconds at most: after that the page goes on without them, and they open with a press once they are in.
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!opensDetails) return;
    const t = setTimeout(() => setLate(true), 4000);
    return () => clearTimeout(t);
  }, [opensDetails]);
  const waits = !!opensDetails && detailsQ.isPending && !late;
  const [firstGame, setFirstGame] = useState<number | null | undefined>(undefined);
  if (firstGame === undefined && opensDetails !== null && !waits) {
    const known = opensDetails ? [...(detailsQ.data?.games ?? []), ...(detailsQ.data?.maps ?? [])].map((g) => g.number) : [];
    setFirstGame(known.length ? Math.min(...known) : null);
  }

  // The other matches of the stage are loaded rarely. Their live scores come from the live list, which this page already has.
  // One that has just ended is asked for by its number, so it turns to Final instead of staying "Live".
  const live = liveQ.data?.matches;
  const ended = useEnded(live, moreQ.data?.stage?.matches ?? []);

  // The live list says when this match starts and when it ends, and reading it costs nothing.
  // So a match that has not started is asked for only every 10 minutes, and once more the moment it enters or leaves the live list.
  const inLive = liveQ.data ? liveQ.data.matches.some((x) => x.id === id) : null;
  const wasInLive = useRef<boolean | null>(null);
  useEffect(() => {
    if (inLive === null) return;
    if (wasInLive.current !== null && wasInLive.current !== inLive) void client.invalidateQueries({ queryKey: ['match', id] });
    wasInLive.current = inLive;
  }, [inLive, client, id]);

  // The tab's title: the two names.
  useTitle(m ? `${sideName(m.sides[0])} vs ${sideName(m.sides[1])}` : null);

  const tabs = <GameTabs game={view.game} onGame={(game) => { view.setGame(game); goingBack(); router.push('/'); }} live={liveQ.data?.matches ?? []} />;

  const page = (children: ReactNode, on?: Match) => (
    <>
      {tabs}
      <Main>
        <div className={cn('wrap mp match', arrival && 'moves')} data-match={on?.id} data-status={on?.status}>
          <Back onLeave={() => { if (listed(client, id)) leave(id, head.current); }} />
          {children}
        </div>
      </Main>
    </>
  );

  if (!m) {
    const paused = matchQ.error instanceof LoadError && matchQ.error.status === 503;
    return page(
      !matchQ.isError ? <div className="skel mskel" aria-busy="true" key="wait" />
        : missing(matchQ.error) ? <div className="empty"><b>There is no match with that number</b>It may have been taken off the schedule. The home page has what is on now.</div>
        : <div className="empty"><b>This match is unavailable right now</b>{paused ? 'Match pages are paused for up to an hour. Live scores are not affected.' : 'The page tries again every minute.'}</div>,
    );
  }

  // A match is only ever drawn in the browser, after it has loaded, so the visitor's own clock can be read here.
  const now = clock ?? new Date();
  const part = { m, more: moreQ.data, failed: moreQ.isError, now, moves: !!arrival };
  return page(
    <>
      <Head m={m} now={now} following={following} arrival={arrival} box={head} />
      <Games m={m} details={detailsQ.data} first={firstGame ?? null} waits={waits} />
      <div className="mgrid" data-wait={waits ? '' : undefined}>
        <div className="mcol">
          <Watch m={m} now={now} key={m.id} />
          {/* Who is playing is read in the main column, where every name has room. */}
          <Lineups {...part} />
        </div>
        <aside className="mrail">
          <StageMatches {...part} fresh={[...ended, ...(live ?? [])]} />
          <Meetings {...part} />
        </aside>
      </div>
    </>,
    m,
  );
}
