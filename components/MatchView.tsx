'use client';

// The match page: the score, the stream, each game of the series, the lineups,
// the other matches of the stage, and earlier meetings of the two teams.

import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useView } from '../app/providers';
import { LIVE, LoadError, getJson, loadMatch } from '../lib/fetch-json';
import { starred, type Following } from '../lib/following';
import { dayOrDate, fmtTime, shortDate, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, gameLabel, hostName, languageName, liveGame, lost, overlay, shortName } from '../lib/home';
import { aroundMatch, detailsRefreshMs, gameRows, isCs2Detailed, mayHaveDetails, playerAddress, playsHere, refreshMs, streamLanguages, streamNames } from '../lib/match-page';
import { countryName, flagOf, pageOf } from '../lib/page-rules';
import type { Lineup, Match, MatchDetails, MatchMore, Side, Stream } from '../lib/types';
import { keepIfOver, useEnded } from '../lib/use-ended';
import { useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { useTitle } from '../lib/use-title';
import { FollowChip, toggleSide } from './Follow';
import { GameTabs } from './GameTabs';
import { GameDetail } from './GameDetail';
import { GameMark } from './GameMark';
import { MapDetail } from './MapDetail';
import { BigPlayIcon, DownIcon, OutIcon, SiteIcon, hasSiteIcon } from './icons';
import { Flag } from './Flag';
import { Face, Logo, useWash } from './Logo';
import { Main, Score, goingBack } from './Motion';
import { Mini, leadOf } from './Mini';
import { Back, CARD, CHIP, COL, CRUMBS, CardHead, EMPTY, GRID, PAGE, Quiet } from './PageParts';
import { Card } from './ui/card';
import { GAME_BADGE, LIVE_BADGE, cn } from '../lib/utils';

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

/** The red tag with its pulsing dot, in the home page's look (Phase 11). */
const LiveTag = ({ text = 'Live' }: { text?: string }) => (
  <span className={`livetag ${LIVE_BADGE}`}><i className="pulse s" />{text}</span>
);

/* ---------- the header: two sides and the score ---------- */

function HeadSide({ s, game, following }: { s: Side | undefined; game: string; following: Following }) {
  const c = s?.competitor;
  return (
    <div className="side gap-3 max-md:gap-2.5">
      <Logo of={c} full />
      <h2 className="font-display text-[30px] font-bold leading-none tracking-normal max-md:text-[21px] max-md:leading-[.95] max-md:[overflow-wrap:anywhere] [&_a:hover]:underline [&_a]:decoration-1 [&_a]:underline-offset-4">{c ? <Link href={pageOf(c)} prefetch={false}>{c.name}</Link> : sideName(s)}</h2>
      {c ? <FollowChip on={starred(following, c)} name={c.name} onToggle={() => toggleSide(c, game)} /> : null}
    </div>
  );
}

/** The line under the score or the time. Its parts are parted by the old rule's "·" (`.mid p span + span`), and on a phone stacked. */
const LINE = 'text-sm font-normal leading-6 text-muted-foreground max-md:gap-0.5 max-md:text-xs max-md:leading-4';

function Middle({ m, now }: { m: Match; now: Date }) {
  // With "Hide scores" on: "vs" where the score would be and the words "Score hidden", nobody dimmed, and not which game a live series is in.
  const hide = useHideScores();
  if (m.status === 'live' || m.status === 'finished') {
    const at = m.endedAt ?? m.startsAt;
    const side = (i: 0 | 1) => <b className={lost(m, i) ? 'lose text-muted-foreground' : undefined}><Score value={m.sides[i]?.score ?? 0} of={`${m.id}-${i}`} /></b>;
    const hidden = hide ? <span>Score hidden</span> : null;
    return (
      <div className="mid gap-2 max-md:gap-1.5">
        {hide ? <div className="big vs">vs</div>
          : <div className="big num block whitespace-nowrap text-center text-[104px] font-extrabold leading-[.85] max-md:text-[76px]">{side(0)}<span className="mx-4 text-[length:1em] font-thin text-muted-foreground/40 max-md:mx-1.5">–</span>{side(1)}</div>}
        {m.status === 'live' ? (
          <p className={LINE}><LiveTag text={hide ? 'Live' : `Game ${liveGame(m)}`} />{hidden}<span>{formatLabel(m)}</span></p>
        ) : (
          <p className={LINE}>{hidden}<span>{m.forfeit && !hide ? 'Forfeit' : 'Final'}</span><span>{formatLabel(m)}</span>{at ? <span>{dayOrDate(at, now)}</span> : null}</p>
        )}
      </div>
    );
  }
  const off = m.status === 'canceled' ? 'Canceled' : m.status === 'postponed' ? 'Postponed' : null;
  return (
    <div className="mid gap-2 max-md:gap-1.5">
      {!off && m.startsAt ? <div className="big time num block whitespace-nowrap text-center text-[72px] font-extrabold leading-[.85] max-md:text-[42px]">{fmtTime(m.startsAt)}</div>
        : <div className="big word block text-center text-[40px] font-bold leading-none max-md:text-[22px]">{off ?? 'Time to be set'}</div>}
      <p className={LINE}>
        {!off && m.startsAt ? <><span>{dayOrDate(m.startsAt, now)}</span><span>{until(m.startsAt, now)}</span></> : null}
        <span>{formatLabel(m)}</span>
      </p>
    </div>
  );
}

function Head({ m, now, following }: { m: Match; now: Date; following: Following }) {
  const [a, b] = [m.sides[0], m.sides[1]];
  const style = useWash(a?.competitor, b?.competitor);
  return (
    // Phase 11: the home page's featured card (its team light, weave, lit rim and halos, its sizes), with no tags or games row:
    // the line above and the cards below say those. Its height holds names on two lines (three on a phone), as its placeholder.
    <article className="mhead wash relative flex min-h-[232px] flex-col justify-center rounded-2xl p-0 shadow-sm max-md:min-h-[174px]" style={style}>
      <h1 className="vh">{sideName(a)} vs {sideName(b)}</h1>
      <div className="duel grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-6 px-6 py-8 [--lh:96px] max-md:gap-1.5 max-md:px-3 max-md:py-5 max-md:[--lh:64px]">
        <HeadSide s={a} game={m.game.name} following={following} />
        <Middle m={m} now={now} />
        <HeadSide s={b} game={m.game.name} following={following} />
      </div>
    </article>
  );
}

/* ---------- the stream ---------- */

/** The play button on the stream (Phase 11: a little smaller than before). */
const PLAY = 'playbtn mx-auto mb-4 grid size-[72px] place-items-center rounded-full bg-[#F3F4F7] text-[#0B0C10] transition-transform hover:scale-105 focus-visible:outline-[#9DC1FF] max-md:mb-3 max-md:size-16';

function Watch({ m, now }: { m: Match; now: Date }) {
  // The stream being played. It keeps playing when the match ends, until the visitor leaves the page.
  const [playing, setPlaying] = useState<Stream | null>(null);
  const style = useWash(m.sides[0]?.competitor, m.sides[1]?.competitor);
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
  let screen: ReactNode;
  if (playing && src) {
    screen = (
      <iframe
        className="absolute inset-0 size-full border-0"
        ref={frame}
        key={src}
        src={src}
        title={`Stream: ${name(playing)}`}
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
      />
    );
  } else if (m.status === 'canceled' || m.status === 'postponed') {
    screen = <div><b>This match was {m.status === 'canceled' ? 'called off' : 'postponed'}</b><p>{m.status === 'canceled' ? 'It will not be played.' : 'A new time has not been set yet.'}</p></div>;
  } else if (!first) {
    screen = <div><b>No stream listed</b><p>{over ? 'None was listed for this match.' : 'This event has not listed one yet.'}</p></div>;
  } else if (m.status === 'live' || on) {
    const tag = <LiveTag text={on === 'pre' ? 'Pre-show' : on === 'post' ? 'Post-show' : 'Live'} />;
    screen = best ? (
      <div>
        {tag}
        <button className={PLAY} type="button" aria-label={`Play the stream: ${name(best)}`} onClick={() => setPlaying(best)}><BigPlayIcon /></button>
        <b>{on === 'pre' ? 'Watch the pre-show' : on === 'post' ? 'Watch the post-show' : `Watch the ${best.official ? 'official ' : ''}stream`}</b>
        <p>{name(best)}</p>
      </div>
    ) : (
      <div>{tag}<b>This stream plays on {hostName(first.host)}</b><p>It cannot be shown inside this page. The link below opens it.</p></div>
    );
  } else if (over) {
    screen = best ? (
      <div>
        <button className={PLAY} type="button" aria-label={`Play the replay: ${name(best)}`} onClick={() => setPlaying(best)}><BigPlayIcon /></button>
        <b>Watch the replay</b>
        <p>The {hostName(best.host)} recording of the broadcast. It can start before this match does.</p>
      </div>
    ) : (
      <div><b>This match has ended</b><p>{hostName(first.host)} shows the channel, not a replay of this match.</p></div>
    );
  } else {
    screen = (
      <div>
        <b>{m.startsAt ? `Starts ${dayInSentence(m.startsAt, now)} at ${fmtTime(m.startsAt)}` : 'The start time is not set yet'}</b>
        <p>
          {playerAddress(first, 'localhost')
            ? `The ${first.official ? 'official ' : ''}${hostName(first.host)} stream plays here once the match is live.`
            : `The stream is on ${hostName(first.host)}.`}
        </p>
      </div>
    );
  }

  // Phase 11: the team light without the weave (the featured card's only), the home page's corners, and its type.
  const idle = !src && !((m.status === 'live' || on) && best);
  return (
    <div>
      <section
        className={cn(
          // A dark ground for the video, the team light over it, no lit rim. While a stream plays, only the video.
          'player wash relative grid aspect-video place-items-center rounded-2xl border-white/[.08] text-center text-[#F3F4F7] shadow-sm [--wash:30%] [background:#07080B] after:hidden',
          '[&_b]:block [&_b]:font-display [&_b]:text-2xl [&_b]:font-bold [&_b]:leading-tight max-md:[&_b]:text-xl [&_p]:mt-1.5 [&_p]:text-sm [&_p]:text-muted-foreground',
          '[&_.livetag]:absolute [&_.livetag]:left-5 [&_.livetag]:top-4 max-md:[&_.livetag]:left-4',
          src && 'on before:hidden',
          idle && 'idle aspect-auto min-h-[230px] px-6 py-9 max-md:min-h-[190px] max-md:px-4 max-md:py-7',
        )}
        style={style}
        aria-label="Stream"
      >
        {screen}
      </section>
      {m.streams.length ? (
        <div className="pl-bar mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {m.streams.map((s, i) => {
            // The language beside the site's icon (Collin, 2026-12-17); a site with no icon is named. The spoken name and the
            // tooltip keep the site.
            const text = hasSiteIcon(s.host) ? languages[i] : name(s);
            return playsHere(m, s, now) ? (
              <button className={cn(CHIP, playing?.url === s.url && 'on bg-accent text-foreground hover:bg-accent')} type="button" aria-pressed={playing?.url === s.url} aria-label={name(s)} title={name(s)} onClick={() => setPlaying(s)} key={`${s.url} ${i}`}>
                <SiteIcon host={s.host} className="size-4 shrink-0" /><span className="ct truncate">{text}</span>
              </button>
            ) : (
              // The key goes before the spread. After it, the compiler falls back to createElement, and React then asks for keys on the link's own children.
              <a key={`${s.url} ${i}`} className={CHIP} href={s.url} aria-label={name(s)} title={name(s)} {...OUT}>
                <SiteIcon host={s.host} className="size-4 shrink-0" /><span className="ct truncate">{text}</span><OutIcon />
              </a>
            );
          })}
          {m.status === 'live' ? <span className="sp ml-auto text-xs max-md:ml-0 max-md:w-full">Scores can run a few minutes behind the stream.</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- the cards ---------- */


/* ---------- the games of the series ---------- */

// The Games table's cells. A big CS2 match's second line in a row (`.gmap`) is there from the start, empty, so the table does not grow
// when Cito's maps arrive (step 30).
const TH = 'px-5 pb-2 pt-1 text-left text-xs font-medium text-muted-foreground max-md:px-4';
const TD = 'border-t border-border/60 px-5 py-3 max-md:px-4';
const R = 'whitespace-nowrap text-right text-muted-foreground';
const GMAP = 'gmap mt-0.5 block text-xs font-normal leading-tight text-muted-foreground';

/**
 * `details`: the in-game details of a Dota 2 match or the maps of a big CS2 match, once loaded. A game that has them opens under its row.
 * `room`: a match which may get details. Its rows keep room for the open button from the start, so nothing moves when it arrives.
 * A CS2 match's rows also keep a second line, for the map's name and its round score.
 */
function Games({ m, details, room }: { m: Match; details: MatchDetails | undefined; room: boolean }) {
  const hide = useHideScores();
  const [open, setOpen] = useState<number[]>([]);
  if (m.status !== 'live' && m.status !== 'finished') return null;
  const rows = gameRows(m);
  const detailOf = (n: number) => details?.games.find((g) => g.number === n);
  const mapOf = (n: number) => details?.maps?.find((g) => g.number === n);
  const lines = room && isCs2Detailed(m);
  return (
    <Card className={CARD} data-part="games">
      <CardHead title="Games" note={formatLabel(m)} />
      {hide ? (
        // Even a list of games with no winners says how long the series ran.
        <Quiet>The result of each game is hidden while Hide scores is on.</Quiet>
      ) : rows.length ? (
        <table className="gtab w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className={TH}>Game</th><th scope="col" className={TH}>Winner</th>
              <th scope="col" className={`r ${TH} text-right`}>Length</th><th scope="col" className={`r opt ${TH} text-right max-md:hidden`}>Started</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const started = <td className={`r num opt ${TD} ${R} max-md:hidden`}>{r.startedAt ? fmtTime(r.startedAt) : ''}</td>;
              if (r.state === 'finished') {
                const winner = r.winner === null ? undefined : m.sides[r.winner]?.competitor;
                const d = detailOf(r.number);
                const md = mapOf(r.number);
                const id = `gd-${m.id}-${r.number}`;
                const isOpen = (!!d || !!md) && open.includes(r.number);
                // The winner's rounds first, as "13–10".
                const rounds = md && r.winner !== null ? `${md.rounds[r.winner]}–${md.rounds[r.winner === 0 ? 1 : 0]}` : null;
                return (
                  <Fragment key={r.number}>
                    <tr className={isOpen ? 'on [&>td]:bg-muted/30' : undefined}>
                      <td className={`${TD} whitespace-nowrap font-semibold`}>
                        {d || md ? (
                          <button type="button" className="gopen -mx-2 -my-1 inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-semibold transition-colors hover:bg-accent/40 [&_svg]:text-muted-foreground [&_svg]:transition-transform aria-expanded:[&_svg]:rotate-180" aria-expanded={isOpen} aria-controls={isOpen ? id : undefined}
                            aria-label={md ? `Game ${r.number}, ${md.name}: rounds and players` : `Game ${r.number}: draft and heroes`}
                            onClick={() => setOpen((o) => (o.includes(r.number) ? o.filter((n) => n !== r.number) : [...o, r.number]))}>
                            Game {r.number}<DownIcon />
                          </button>
                        ) : <>Game {r.number}{room ? <span className="chev inline-block w-5" aria-hidden="true" /> : null}</>}
                        {lines ? <span className={GMAP}>{md ? md.name : ' '}</span> : null}
                      </td>
                      <td className={TD}>
                        {winner ? <span className="w flex items-center gap-2.5 font-medium [&_.lg]:[--s:24px]"><Logo of={winner} />{winner.name}</span> : <span className="dim text-muted-foreground">Played</span>}
                        {/* The round score sits under the winner's name, past the logo. */}
                        {lines ? <span className={cn(GMAP, 'num', winner && 'pl-[34px]')}>{rounds ?? ' '}</span> : null}
                      </td>
                      <td className={`r num ${TD} ${R}`}>{r.minutes ? `${r.minutes} min` : ''}</td>
                      {started}
                    </tr>
                    {isOpen ? (
                      // The panel's cell is the row's first cell, so it undoes what the first column has: no wrapping, and bold.
                      <tr className="gdrow">
                        <td className="whitespace-normal bg-muted/30 px-5 pb-5 pt-1 font-normal max-md:px-3 max-md:pb-3.5" colSpan={4}>{md ? <MapDetail m={m} d={md} veto={details?.veto ?? []} id={id} /> : d ? <GameDetail m={m} d={d} id={id} /> : null}</td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              }
              if (r.state === 'live') {
                return <tr key={r.number}><td className={`${TD} whitespace-nowrap font-semibold`}>Game {r.number}</td><td className={TD}><span className="lv gap-1.5 font-semibold"><i className="pulse s" />Live now</span></td><td className={`r ${TD}`} />{started}</tr>;
              }
              return <tr className="idle text-muted-foreground" key={r.number}><td className={`${TD} whitespace-nowrap`}>Game {r.number}</td><td className={TD}>{r.state === 'next' ? 'Still to play' : 'If needed'}</td><td className={TD} /><td className={`opt ${TD} max-md:hidden`} /></tr>;
            })}
          </tbody>
        </table>
      ) : (
        <Quiet>{m.forfeit ? 'This match was decided by forfeit. No games were played.' : 'The result of each game is not listed for this match.'}</Quiet>
      )}
    </Card>
  );
}

/* ---------- the side column ---------- */

interface PartProps {
  m: Match;
  /** Undefined while it is loading. */
  more: MatchMore | undefined;
  failed: boolean;
  now: Date;
}

function LineupList({ side, lineup }: { side: Side; lineup: Lineup | null }) {
  return (
    <div className="lu min-w-0">
      <h3 className="px-3 pb-2 pt-1 text-sm font-semibold [&_.lg]:[--s:22px]">
        <Link className="inline-flex items-center gap-2 decoration-1 underline-offset-4 hover:underline" href={pageOf(side.competitor)} prefetch={false}><Logo of={side.competitor} />{shortName(side.competitor)}</Link>
      </h3>
      {lineup ? (
        <ul>
          {lineup.players.map((p) => (
            <li key={p.id}>
              <Link className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent/40 focus-visible:-outline-offset-2 [&_.lg]:[--s:36px]" href={`/player/${p.id}`} prefetch={false}>
                <Face photo={p.photo} />
                <span className="pn min-w-0 [&>b]:block [&>b]:truncate [&>b]:font-semibold [&>span]:block [&>span]:truncate [&>span]:text-xs [&>span]:text-muted-foreground"><b>{p.handle}</b><span><Flag code={p.country} />{[[p.firstName, p.lastName].filter(Boolean).join(' '), flagOf(p.country) ? null : countryName(p.country)].filter(Boolean).join(' · ')}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="quiet px-3 pb-3 pt-0.5 text-sm text-muted-foreground">Not listed.</p>
      )}
    </div>
  );
}

function Lineups({ m, more, failed }: PartProps) {
  // A one-on-one game has no lineups.
  if (m.sides.length > 0 && m.sides.every((s) => s.competitor.kind === 'player')) return null;
  const lineups = more?.lineups;
  return (
    <Card className={CARD} data-part="lineups" aria-busy={!more && !failed}>
      <CardHead title="Lineups" />
      {!more && !failed ? <div style={{ height: 150 }} />
        : !lineups ? <Quiet>Lineups are unavailable right now.</Quiet>
        : lineups.some(Boolean) ? <div className="lus grid grid-cols-2 px-2 pb-2 max-md:grid-cols-1">{m.sides.map((s, i) => <LineupList side={s} lineup={lineups[i] ?? null} key={s.competitor.id} />)}</div>
        : <Quiet>This event has not listed its lineups yet.</Quiet>}
    </Card>
  );
}

/** `fresh` holds newer copies of some matches: the live list, and the ones that have just ended. They replace the stage's own copies. */
function StageMatches({ m, more, failed, now, fresh }: PartProps & { fresh: Match[] }) {
  const stage = more?.stage;
  if (stage && !stage.total) return null;
  return (
    <Card className={`${CARD} pb-1.5`} data-part="stage" aria-busy={!more && !failed}>
      <CardHead title={`More from ${m.stage.name}`} />
      {!more && !failed ? <div style={{ height: 134 }} />
        : !stage ? <Quiet>The other matches are unavailable right now.</Quiet>
        : overlay(stage.matches, fresh).map((x) => <Mini x={x} lead={leadOf(x, now)} key={x.id} />)}
    </Card>
  );
}

function Meetings({ m, more, failed, now }: PartProps) {
  const [a, b] = [m.sides[0], m.sides[1]];
  // Earlier meetings are looked up by the two sides' numbers, so there is no list while a side is undecided.
  if (!a || !b || a.competitor.kind !== b.competitor.kind) return null;
  const list = more?.meetings;
  return (
    <Card className={`${CARD} pb-1.5`} data-part="meetings" aria-busy={!more && !failed}>
      <CardHead title="Recent meetings" />
      {!more && !failed ? <div style={{ height: 50 }} />
        : !list ? <Quiet>Earlier meetings are unavailable right now.</Quiet>
        : list.length ? list.map((x) => <Mini x={x} lead={shortDate(x.endedAt ?? x.startsAt ?? now, now)} key={x.id} />)
        : <Quiet>These two have not played each other recently.</Quiet>}
    </Card>
  );
}

/* ---------- the page ---------- */

export function MatchView({ id }: { id: number }) {
  const clock = useNow();
  const client = useQueryClient();
  const router = useRouter();
  const view = useView();
  const following = useFollowing();

  const liveQ = useQuery(LIVE);
  const matchQ = useQuery({
    queryKey: ['match', id],
    queryFn: ({ signal }) => loadMatch(id, signal),
    // Coming from the home page, the row that was tapped is shown at once while the fresh copy loads.
    placeholderData: () => listed(client, id),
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

  if (!m) {
    const paused = matchQ.error instanceof LoadError && matchQ.error.status === 503;
    return (
      <>
        {tabs}
        <Main>
          <div className={PAGE}>
            <nav className={CRUMBS} aria-label="Breadcrumb"><Back /></nav>
            {matchQ.isError ? (
              missing(matchQ.error)
                ? <div className={EMPTY}><b>There is no match with that number</b>It may have been taken off the schedule. The scores page has what is on now.</div>
                : <div className={EMPTY}><b>This match is unavailable right now</b>{paused ? 'Match pages are paused for up to an hour. Live scores are not affected.' : 'The page tries again every minute.'}</div>
            ) : (
              <div aria-busy="true">
                {/* As tall as the header (its min-height), so it does not move the page when it arrives. */}
                <div className="skel h-[232px] rounded-2xl max-md:h-[174px]" />
                <div className={GRID}><div className="skel h-[420px] rounded-xl" /><div className="skel h-[420px] rounded-xl" /></div>
              </div>
            )}
          </div>
        </Main>
      </>
    );
  }

  // A match is only ever drawn in the browser, after it has loaded, so the visitor's own clock can be read here.
  const now = clock ?? new Date();
  const part = { m, more: moreQ.data, failed: moreQ.isError, now };
  return (
    <>
      {tabs}
      <Main>
        <div className={PAGE} data-match={m.id} data-status={m.status}>
          <nav className={CRUMBS} aria-label="Breadcrumb">
            <Back />
            <span className="ev min-w-0 gap-2.5 overflow-hidden max-md:gap-2">
              <span className={`tag ${GAME_BADGE}`}><GameMark game={m.game.name} />{gameLabel(m.game.name)}</span>
              <Link className="ev-n truncate font-semibold text-foreground decoration-1 underline-offset-4 hover:underline" href={`/event/${m.event.id}`} prefetch={false}>{m.event.name}</Link>
              <span className="dim whitespace-nowrap text-muted-foreground max-md:hidden">{m.stage.name}</span>
            </span>
          </nav>
          <Head m={m} now={now} following={following} />
          <div className={GRID}>
            <div className={`mcol ${COL}`}>
              <Watch m={m} now={now} key={m.id} />
              <Games m={m} details={detailsQ.data} room={mayHaveDetails(m)} />
              {/* Who is playing is read in the main column, where every name has room. */}
              <Lineups {...part} />
            </div>
            <aside className={`mrail ${COL}`}>
              <StageMatches {...part} fresh={[...ended, ...(live ?? [])]} />
              <Meetings {...part} />
            </aside>
          </div>
        </div>
      </Main>
    </>
  );
}
