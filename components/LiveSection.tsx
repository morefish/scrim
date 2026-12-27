'use client';

// "Live now": one featured match, drawn big, and a row for each other live match (Phase 12: they were cards and a list).

import { useState, type CSSProperties } from 'react';
import { useView } from '../app/providers';
import { NOTHING, starred, type Following } from '../lib/following';
import { dayOrDate, fmtTime, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, gameLabel, hostName, liveRoom, lost, seriesLength, shortName, splitLive, watchLinks } from '../lib/home';
import { aroundMatch, playsHere } from '../lib/match-page';
import type { Competitor, Match } from '../lib/types';
import { StarButton, toggleSide } from './Follow';
import { DownIcon, SiteIcon, hasSiteIcon } from './icons';
import { GameIcon } from './GameMark';
import { Logo, useTeamColors } from './Logo';
import { MatchLink } from './MatchLink';
import { Clock, LiveDot, Marks, MatchRow } from './MatchRow';
import { Score, lean, useMoved } from './Motion';

/** The star beside a name on the featured card. One tap follows that team, or that player in a one-on-one game. */
function FollowSide({ c, game, following }: { c: Competitor; game: string; following: Following }) {
  return <StarButton on={starred(following, c)} name={c.name} onToggle={() => toggleSide(c, game)} />;
}

/** The games of a series: a bar each, full for a game played, with who won it and how long it took. */
function Games({ m }: { m: Match }) {
  const count = seriesLength(m);
  return (
    <ol className="gms late" style={{ '--n': count } as CSSProperties} data-long={count > 3 ? '' : undefined} aria-label="Games in this series">
      {Array.from({ length: count }, (_, i) => {
        const g = m.games[i];
        const winner = g?.status === 'finished' && g.winner !== null ? m.sides[g.winner]?.competitor : null;
        return (
          <li className={g?.status === 'finished' ? 'won' : g?.status === 'live' ? 'on' : undefined} key={i}>
            <span className="vh">Game {i + 1}: </span>
            {g?.status === 'finished' ? <>{winner ? shortName(winner) : 'Played'}{g.minutes ? <span className="len">, {g.minutes} min</span> : null}</>
              : g?.status === 'live' ? <><LiveDot still />On now</>
              : <span className="vh">not played yet</span>}
          </li>
        );
      })}
    </ol>
  );
}

const OUT = { target: '_blank', rel: 'noopener noreferrer' } as const;

/**
 * One icon for each site a stream is on, no box (Collin, 2026-12-17: "Just the icon should suffice"). White, since they stand on
 * a team's colour. Each keeps an invisible tap area. A site with no icon is written out. Above the card's link.
 */
function WatchIcons({ links }: { links: { url: string; host: string }[] }) {
  return (
    <span className="acts late">
      {links.map((s) => {
        const name = `Watch on ${hostName(s.host)}`;
        // The key goes before the spread: after it, React asks for keys on the link's own children (see MatchView's stream bar).
        return (
          <a key={s.url} className="watch" href={s.url} {...OUT} aria-label={name} title={name}>
            {hasSiteIcon(s.host) ? <SiteIcon host={s.host} /> : hostName(s.host)}
          </a>
        );
      })}
    </span>
  );
}

/** What stands in place of "live" around a match (Collin, 2026-12-09): the stream is on, the match is not being played. */
const AROUND = { pre: 'Pre-show', post: 'Post-show' } as const;

/**
 * The featured match: two halves in the two teams' colours, and the score across the middle.
 * It holds a live match, or, when `up` gives the time now, the next match to come ("Up next"). The two must not be mistaken for
 * each other: the coming match has quieter colours, a clock time where the score would be, and no links to stream sites.
 * It can also hold a match whose stream is on around it (`aroundMatch`): a pre-show has its start time where the score would be;
 * a post-show keeps the final score, the loser faint.
 * `open`: drawn as the page opens, so the dash pulls the two halves apart.
 */
function Hero({ m, following, up = null, now = null, open = false }: { m: Match; following: Following; up?: Date | null; now?: Date | null; open?: boolean }) {
  const [a, b] = m.sides;
  const { main, more } = watchLinks(m);
  const style = useTeamColors(a.competitor, b.competitor);
  const view = useView();
  const hide = useHideScores();
  // Read once, as the card is first drawn: a refresh must not open it again, and the end of the opening must not cut it short.
  const [opens] = useState(open);
  const on = up ? null : aroundMatch(m, now);
  const clock = up ?? (on === 'pre' ? now : null);
  const at = m.startsAt ?? '';
  const starts = clock && at ? until(at, clock) : '';
  // "Starts in 5h 20m". Once the start time has passed: "Starting soon".
  const startsText = starts.startsWith('in ') ? `Starts ${starts}` : starts;
  // A tap on the card opens the match page. When the stream can play there, the press is noted, so the page starts it
  // as it opens (Collin, 2026-12-11: the card replaced the "Watch live" button). Opened in a new tab, it waits for a press on play.
  const here = !up && !!main && playsHere(m, main, now);
  // Every site the stream is on, main first, each a link out. A coming match has none: the card opens its page.
  const out = up || !main ? [] : [main, ...more];
  const side = (i: 0 | 1) => {
    const c = m.sides[i].competitor;
    return (
      <div className={`who ${i ? 'wb' : 'wa'}${!hide && lost(m, i) ? ' lose' : ''}`}>
        <Logo of={c} full />
        <h3 data-long={c.name.split(/\s+/).some((w) => w.length > 6) ? '' : undefined}>{c.name}<FollowSide c={c} game={m.game.name} following={following} /></h3>
      </div>
    );
  };
  const digit = (i: 0 | 1) => <b className={!hide && lost(m, i) ? 'lose' : undefined}><Score value={m.sides[i].score} of={`${m.id}-${i}`} /></b>;
  return (
    <article className={`hero ${up ? 'up' : ''} ${opens ? 'open' : ''}`} style={style} data-match={m.id} data-on={on ?? undefined} {...lean}>
      <span className="halves" aria-hidden="true"><i /><i /></span>
      <MatchLink m={m} note={here ? 'the stream starts' : undefined} onClick={here ? () => { view.watch.current = m.id; } : undefined} />
      {/* Drawn with the card, not after it like the rest of the opening: the event's name is the biggest line of text on a phone, so
          the browser times the whole page by it (Phase 12, speed: 5.8 s on a slowed phone while it faded in). */}
      <header className="h-top">
        <span className="ev"><GameIcon game={m.game.name} /><span className="ev-n">{m.event.name}</span></span>
        <span className="h-end">{up ? startsText : on ? <span className="livetag">{AROUND[on]}</span> : m.stage.name}</span>
      </header>
      <div
        className="score fig"
        role="group"
        aria-label={
          clock ? `${a.competitor.name} against ${b.competitor.name}, ${dayOrDate(at, clock)} at ${fmtTime(at)}`
            : hide ? `${a.competitor.name} against ${b.competitor.name}, score hidden`
            : `${a.competitor.name} ${a.score}, ${b.competitor.name} ${b.score}${on === 'post' ? ', final' : ''}`
        }
      >
        {side(0)}
        {/* One line for the browser's timing: the score, drawn with the card, stays the biggest thing on the page, ahead of a
            logo that arrives later (CLAUDE.md, "Lighthouse times the biggest thing drawn"). */}
        {clock ? <div className="big time"><Clock at={at} /></div>
          : hide ? <div className="big vs">vs</div>
          : <div className="big">{digit(0)}<i className="dash" aria-hidden="true" />{digit(1)}</div>}
        {side(1)}
      </div>
      {out.length ? <WatchIcons links={out} /> : null}
      {clock ? (
        <p className="h-foot late">{[on === 'pre' ? startsText : dayOrDate(at, clock), m.stage.name, formatLabel(m).toLowerCase()].filter(Boolean).join(', ')}</p>
      ) : hide ? <p className="h-foot late">Score hidden, {formatLabel(m).toLowerCase()}</p>
        : <Games m={m} />}
    </article>
  );
}

/** One more live match. Around a match (`aroundMatch`) its right edge says "Pre-show" or "Post-show". `big` marks the bigger ones. */
function LiveRow({ m, following, now, big, i, part }: { m: Match; following: Following; now: Date | null; big: boolean; i: number; part: boolean }) {
  const hide = useHideScores();
  const on = aroundMatch(m, now);
  const [parts] = useState(part);
  return (
    <MatchRow
      m={m} following={following} on={on} className={`${big ? 'lc' : 'low'}${parts ? ' part' : ''}`} style={{ '--i': i } as CSSProperties}
      lead={<><GameIcon game={m.game.name} /><span className="m-ev">{m.event.name}</span></>}
      end={on ? <span className="livetag">{AROUND[on]}</span> : hide ? <LiveDot still /> : <Marks m={m} />}
    />
  );
}

/**
 * The line that holds the rest of Live now: "18 more live, CS2 11, Dota 2 5". One height, whatever it says,
 * so the page knows its room. It opens the rest just under itself, and closes it again.
 */
function MoreLive({ n, byGame, after, open, onToggle }: { n: number; byGame: { name: string; count: number }[]; after: boolean; open: boolean; onToggle: () => void }) {
  const word = n === 1 ? 'match' : 'matches';
  const said = after ? `${n} more live` : `${n} ${word} live`;
  const games = byGame.length > 1 ? byGame : [];
  return (
    <button
      // 48px whatever it says: Live now's room counts on it (LIVE_ROOM in lib/home.ts; step 27 measures it).
      className="livemore"
      type="button"
      aria-expanded={open}
      aria-controls={open ? 'live-rest' : undefined}
      // The spoken name holds the visible words too, so voice control can find the button by what it says.
      aria-label={`${after ? `${n} more live ${word}` : said}${games.length ? `: ${games.map((g) => `${gameLabel(g.name)} ${g.count}`).join(', ')}` : ''}. ${open ? 'Hide' : 'Show'}`}
      onClick={onToggle}
    >
      <DownIcon />
      <b>{said}</b>
      {games.length ? <span className="lm-g">{games.map((g) => `${gameLabel(g.name)} ${g.count}`).join(', ')}</span> : null}
    </button>
  );
}

interface Props {
  /** The live list with the pre-shows and post-shows added (`onAir`). Undefined while the first load is running. */
  live: Match[] | undefined;
  failed: boolean;
  updatedAt: number;
  game: string | null;
  /** The next match to come, for the "Up next" card. Undefined while it is being looked for, null when there is none. */
  next: Match | null | undefined;
  now: Date | null;
  following?: Following;
  /** The page is opening after a full load (`useOpening`). */
  opening?: boolean;
}

export function LiveSection({ live, failed, updatedAt, game, next, now, following = NOTHING, opening = false }: Props) {
  const [open, setOpen] = useState(false);
  // After the visitor picks another game, the rows part from the centre again, all at once.
  const picked = useMoved(live ? String(game) : null);
  // The placeholder is the featured card before it opens: a dark box with only the dash in it. It is as tall as the card, so the schedule under it does not move.
  const waiting = (
    <section className="s-live" aria-busy="true">
      <h2 className="ttl">Live now</h2>
      {/* As tall as the featured card: `.s-live > .skel` in app/globals.css (@layer components). */}
      {/* Its own key, so React makes a new box for what replaces it. Reused, "Nothing big is live" counted as moving (0.19 layout shift, 2026-12-26). */}
      <div className="skel" key="wait" />
    </section>
  );
  if (!live) {
    if (!failed) return waiting;
    return (
      <section className="s-live">
        <h2 className="ttl">Live now</h2>
        <div className="empty"><b>Scores are unavailable right now</b>The page keeps trying every 30 seconds.</div>
      </section>
    );
  }

  const { count, top, low } = splitLive(live, game, following);
  // Only so much shows at once; the rest waits behind one line (Phase 7c). A followed match always shows.
  const { cards, rows, moreCards, moreRows, byGame } = liveRoom(top, low, following);
  const behind = moreCards.length + moreRows.length;
  // Once nothing is behind the line, it is gone, and it starts closed when it comes back. Opened, it would push the page down with no tap.
  if (open && !behind) setOpen(false);
  // No bigger match is live, and the next one is still being looked for. The placeholder stays, so the page settles once.
  if (!top.length && (next === undefined || !now)) return waiting;
  const up = top.length ? null : next ?? null;

  // A refresh is due every 30 seconds. With none for 90, the scores are old whatever the reason: a failed request, a device that is offline, or a request that hangs.
  const stale = failed || (!!now && now.getTime() - updatedAt > 90_000);
  const row = (m: Match, big: boolean, i: number) => <LiveRow m={m} following={following} now={now} big={big} i={i} part={opening || picked} key={m.id} />;
  return (
    <section className="s-live">
      <div className="live-h">
        <h2 className="ttl">{up ? 'Up next' : <>{count ? <LiveDot /> : null}Live now</>}</h2>
        {/* When a refresh fails, the last scores stay on screen, and only then is there a note: they are no longer being updated.
            The count and "updated" time that stood here went (Collin, 2026-12-16: too wordy). */}
        {stale ? <span className="note stale">No update since {fmtTime(updatedAt)}, still trying</span> : null}
      </div>
      {top.length ? (
        <Hero m={top[0]} following={following} now={now} open={opening} key={top[0].id} />
      ) : up && now ? (
        <Hero m={up} following={following} up={now} open={opening} key={up.id} />
      ) : (
        // No bigger match today or tomorrow, or the list of them could not be loaded.
        <div className="empty">
          <b>Nothing big is live{game ? ` in ${gameLabel(game)}` : ''} right now</b>
          Pick a day in the schedule below to see what is coming.
        </div>
      )}
      {cards.length || rows.length ? (
        <div className="lives" key={String(game)}>
          {!top.length ? <h3 className="lives-h"><LiveDot still />Live now</h3> : null}
          {cards.map((m, i) => row(m, true, i))}
          {rows.map((m, i) => row(m, false, cards.length + i))}
        </div>
      ) : null}
      {/* "More" when a live match shows above the line: a featured card, or rows under an "Up next" card. */}
      {behind ? <MoreLive n={behind} byGame={byGame} after={top.length > 0 || rows.length > 0} open={open} onToggle={() => setOpen(!open)} /> : null}
      {behind && open ? (
        <div className="lives" id="live-rest">
          {moreCards.map((m, i) => <LiveRow m={m} following={following} now={now} big i={i} part key={m.id} />)}
          {moreRows.map((m, i) => <LiveRow m={m} following={following} now={now} big={false} i={moreCards.length + i} part key={m.id} />)}
        </div>
      ) : null}
    </section>
  );
}
