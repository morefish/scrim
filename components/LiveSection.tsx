'use client';

// "Live now": one featured match, a card for each other bigger match, and a compact list for the rest.

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { useView } from '../app/providers';
import { NOTHING, starred, type Following } from '../lib/following';
import { dayOrDate, fmtTime, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, gameCode, gameLabel, hostName, languageName, liveGame, liveRoom, seriesLength, shortName, splitLive, streamText, watchLinks } from '../lib/home';
import { aroundMatch, playsHere } from '../lib/match-page';
import type { Competitor, Match } from '../lib/types';
import { Star, StarButton, toggleSide } from './Follow';
import { DownIcon, OutIcon, PlayIcon } from './icons';
import { GameMark } from './GameMark';
import { Logo, useWash } from './Logo';
import { MatchLink } from './MatchLink';
import { Score } from './Motion';

/** The star beside a name on the featured card. One tap follows that team, or that player in a one-on-one game. */
function FollowSide({ c, game, following }: { c: Competitor; game: string; following: Following }) {
  return <StarButton on={starred(following, c)} name={c.name} onToggle={() => toggleSide(c, game)} />;
}

const LiveTag = ({ text = 'Live' }: { text?: string }) => (
  <span className="livetag"><i className="pulse" />{text}</span>
);

function Pills({ m }: { m: Match }) {
  const count = seriesLength(m);
  return (
    <ol className="gms" aria-label="Games in this series">
      {Array.from({ length: count }, (_, i) => {
        const g = m.games[i];
        if (g?.status === 'finished') {
          const winner = g.winner === null ? null : m.sides[g.winner]?.competitor;
          return (
            <li className="gm" key={i}>
              <span className="gn">Game {i + 1}</span>
              {winner ? <b>{shortName(winner)}</b> : null}
              <span>{g.minutes ? `${g.minutes} min` : 'Played'}</span>
            </li>
          );
        }
        if (g?.status === 'live') return <li className="gm on" key={i}><span>Game {i + 1}</span><i className="pulse s" /><span>Live</span></li>;
        return <li className="gm no" key={i}>Game {i + 1}</li>;
      })}
    </ol>
  );
}

const OUT = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** What a card says in place of "Live" around a match (Collin, 2026-12-09): the stream is on, the match is not being played. */
const AROUND = { pre: 'Pre-show', post: 'Post-show' } as const;

/**
 * The featured card. It holds a live match, or, when `up` gives the time now, the next match to come ("Up next").
 * The two must not be mistaken for each other. The coming match has no red and no pulsing dot, a clock time where
 * the score would be, a quieter glow, and no white button.
 * It can also hold a match whose stream is on around it (`aroundMatch`): a pre-show has the red and the white button,
 * with its start time where the score would be; a post-show keeps the final score.
 */
function Hero({ m, following, up = null, now = null }: { m: Match; following: Following; up?: Date | null; now?: Date | null }) {
  const [a, b] = m.sides;
  const { main, more } = watchLinks(m);
  const style = useWash(a.competitor, b.competitor);
  const view = useView();
  const hide = useHideScores();
  const on = up ? null : aroundMatch(m, now);
  const clock = up ?? (on === 'pre' ? now : null);
  const at = m.startsAt ?? '';
  const starts = clock && at ? until(at, clock) : '';
  // "Starts in 5h 20m". Once the start time has passed: "Starting soon".
  const startsText = starts.startsWith('in ') ? <>Starts <b>{starts}</b></> : starts;
  return (
    <article className={`hero wash${up ? ' up' : ''}`} style={style} data-match={m.id} data-on={on ?? undefined}>
      <MatchLink m={m} />
      <header className="hero-top">
        <span className="ev">
          <span className="tag"><GameMark game={m.game.name} />{gameLabel(m.game.name)}</span>
          <span className="ev-n">{m.event.name}</span>
          <span className="dim">{m.stage.name}</span>
        </span>
        {up ? <span className="uptag num">{startsText}</span> : <LiveTag text={on ? AROUND[on] : 'Live'} />}
      </header>
      <div
        className="duel"
        role="group"
        aria-label={
          clock ? `${a.competitor.name} against ${b.competitor.name}, ${dayOrDate(at, clock)} at ${fmtTime(at)}`
            : hide ? `${a.competitor.name} against ${b.competitor.name}, score hidden`
            : `${a.competitor.name} ${a.score}, ${b.competitor.name} ${b.score}${on === 'post' ? ', final' : ''}`
        }
      >
        <div className="side"><Logo of={a.competitor} full /><h3>{a.competitor.name}<FollowSide c={a.competitor} game={m.game.name} following={following} /></h3></div>
        <div className="mid">
          {clock ? <div className="big time num">{fmtTime(at)}</div>
            : hide ? <div className="big vs">vs</div>
            : <div className="big"><b><Score value={a.score} of={`${m.id}-0`} /></b><span>–</span><b><Score value={b.score} of={`${m.id}-1`} /></b></div>}
          {/* Which game a series is in gives the score away too. */}
          <p>
            {up ? <span>{dayOrDate(at, up)}</span> : on === 'pre' ? <span>{startsText}</span> : hide ? <span>Score hidden</span> : on === 'post' ? <span>Final</span> : <span>Game {liveGame(m)}</span>}
            <span>{formatLabel(m)}</span>
          </p>
        </div>
        <div className="side"><Logo of={b.competitor} full /><h3>{b.competitor.name}<FollowSide c={b.competitor} game={m.game.name} following={following} /></h3></div>
      </div>
      {clock || hide ? null : <Pills m={m} />}
      <footer className="hero-bot">
        <span className="dim">{main ? `${main.official ? 'Official stream' : 'Stream'} · ${streamText(m)}` : 'No stream listed'}</span>
        {up ? (
          <span className="acts"><Link className="btn" href={`/match/${m.id}`} prefetch={false}>Match details</Link></span>
        ) : main ? (
          <span className="acts">
            {/* A stream that can play inside our own page opens there. Every site it is on also gets a link out. */}
            {/* The press is noted, so the match page starts the stream as it opens. Opened in a new tab, it waits for a press on play. */}
            {playsHere(m, main, now) ? (
              <Link className="btn pri" href={`/match/${m.id}`} prefetch={false} data-watch onClick={() => { view.watch.current = m.id; }}><PlayIcon />Watch live</Link>
            ) : (
              <a className="btn pri" href={main.url} {...OUT}><PlayIcon />Watch on {hostName(main.host)}<OutIcon /></a>
            )}
            {(playsHere(m, main, now) ? [main, ...more] : more).map((s) => (
              // The key goes before the spread: after it, React asks for keys on the link's own children (see MatchView's stream bar).
              <a key={s.url} className="btn" href={s.url} {...OUT} aria-label={`Watch on ${hostName(s.host)}`}>{hostName(s.host)}<OutIcon /></a>
            ))}
          </span>
        ) : null}
      </footer>
    </article>
  );
}

/** A card for another live match. Around a match (`aroundMatch`) it says "Pre-show", with no score yet, or "Post-show", with the final score. */
function LiveCard({ m, following, now }: { m: Match; following: Following; now: Date | null }) {
  const { main, more } = watchLinks(m);
  const style = useWash(m.sides[0]?.competitor, m.sides[1]?.competitor);
  const hide = useHideScores();
  const on = aroundMatch(m, now);
  return (
    <article className="lc wash v" style={style} data-match={m.id} data-on={on ?? undefined}>
      <MatchLink m={m} />
      <span className="lc-h">
        <span className="ev"><span className="tag"><GameMark game={m.game.name} />{gameLabel(m.game.name)}</span><span className="dim">{m.event.name}</span></span>
        <LiveTag text={on ? AROUND[on] : hide ? 'Live' : `Game ${liveGame(m)}`} />
      </span>
      {m.sides.map((s) => (
        <span className="lc-t" key={s.competitor.id}>
          <Logo of={s.competitor} />
          <span className="nm"><span>{s.competitor.name}</span>{starred(following, s.competitor) ? <Star /> : null}</span>
          {hide || on === 'pre' ? null : <b className="s"><Score value={s.score} of={`${m.id}-${s.competitor.id}`} /></b>}
        </span>
      ))}
      <span className="lc-f">
        {main ? (
          <span className="lc-w">
            <PlayIcon />
            {[main, ...more].map((s) => <a key={s.url} href={s.url} {...OUT} aria-label={`Watch on ${hostName(s.host)}`}>{hostName(s.host)}</a>)}
            <span>{languageName(main.language)}</span>
          </span>
        ) : (
          <span>No stream listed</span>
        )}
        <span>{on === 'pre' && m.startsAt ? `Starts ${fmtTime(m.startsAt)}` : on === 'post' && !hide ? 'Final' : formatLabel(m)}</span>
      </span>
    </article>
  );
}

/**
 * The smaller live matches, as a list. "Also live" under a live card. Under an "Up next" card they are all that is live.
 * `cont`: the rest of a list whose first rows show above the "more live" line. It has no heading of its own.
 */
function AlsoLive({ matches, alone, cont = false }: { matches: Match[]; alone: boolean; cont?: boolean }) {
  const hide = useHideScores();
  return (
    <div className={`card low${cont ? ' cont' : ''}`}>
      {cont ? null : <header className="card-h"><h3>{alone ? <><i className="pulse s" />Live now</> : 'Also live'}</h3></header>}
      {matches.map((m) => {
        const [a, b] = [m.sides[0], m.sides[1]];
        return (
          <div className="mini" key={m.id} data-match={m.id}>
            <MatchLink m={m} />
            <span className="mlead"><GameMark game={m.game.name} />{gameCode(m.game.name)}</span>
            <span className="mt m0"><span>{shortName(a?.competitor)}</span><Logo of={a?.competitor} /></span>
            <span className="msc">{hide ? <i>vs</i> : <><Score value={a?.score ?? 0} of={`${m.id}-0`} /> – <Score value={b?.score ?? 0} of={`${m.id}-1`} /></>}</span>
            <span className="mt m1"><Logo of={b?.competitor} /><span>{shortName(b?.competitor)}</span></span>
          </div>
        );
      })}
    </div>
  );
}

/** Phones get less of Live now at once (`LIVE_ROOM` in `lib/home.ts`). The same width as the phone layout in `globals.css`. */
const NARROW = '(max-width: 720px)';
const watchWidth = (change: () => void) => {
  const q = window.matchMedia(NARROW);
  q.addEventListener('change', change);
  return () => q.removeEventListener('change', change);
};
/** False on the server. The live matches are only drawn once they have loaded in the browser, so the first paint is the same. */
const useNarrow = () => useSyncExternalStore(watchWidth, () => window.matchMedia(NARROW).matches, () => false);

/**
 * The line that holds the rest of Live now: "18 more live · CS2 11 · Dota 2 5". One height, whatever it says,
 * so the page knows its room. It opens the rest just under itself, and closes it again.
 */
function MoreLive({ n, byGame, after, open, onToggle }: { n: number; byGame: { name: string; count: number }[]; after: boolean; open: boolean; onToggle: () => void }) {
  const word = n === 1 ? 'match' : 'matches';
  const said = after ? `${n} more live` : `${n} ${word} live`;
  const games = byGame.length > 1 ? byGame : [];
  return (
    <button
      className="livemore"
      type="button"
      aria-expanded={open}
      aria-controls={open ? 'live-rest' : undefined}
      // The spoken name holds the visible words too ("Show"), so voice control can find the button by what it says.
      aria-label={`${after ? `${n} more live ${word}` : said}${games.length ? `: ${games.map((g) => `${gameLabel(g.name)} ${g.count}`).join(', ')}` : ''}. ${open ? 'Hide' : 'Show'}`}
      onClick={onToggle}
    >
      <b>{said}</b>
      {games.length ? <span className="lm-g">{games.map((g) => <span key={g.name}>{gameLabel(g.name)} {g.count}</span>)}</span> : null}
      <span className="lm-a">{open ? 'Hide' : 'Show'}<DownIcon /></span>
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
}

export function LiveSection({ live, failed, updatedAt, game, next, now, following = NOTHING }: Props) {
  const narrow = useNarrow();
  const [open, setOpen] = useState(false);
  // The placeholder is as tall as the card that takes its place, so the schedule under it does not move.
  const waiting = (
    <section className="s-live" aria-busy="true">
      <div className="sec-h"><h2>Live now</h2></div>
      <div className="skel" />
    </section>
  );
  if (!live) {
    if (!failed) return waiting;
    return (
      <section className="s-live">
        <div className="sec-h"><h2>Live now</h2></div>
        <div className="empty"><b>Scores are unavailable right now</b>The page keeps trying every 30 seconds.</div>
      </section>
    );
  }

  const { count, top, low } = splitLive(live, game, following);
  // Only so much shows at once; the rest waits behind one line (Phase 7c). A followed match always shows.
  const { cards, rows, moreCards, moreRows, byGame } = liveRoom(top, low, following, narrow);
  const behind = moreCards.length + moreRows.length;
  // Once nothing is behind the line, it is gone, and it starts closed when it comes back. Opened, it would push the page down with no tap.
  if (open && !behind) setOpen(false);
  // No bigger match is live, and the next one is still being looked for. The placeholder stays, so the page settles once.
  if (!top.length && (next === undefined || !now)) return waiting;
  const up = top.length ? null : next ?? null;

  // A refresh is due every 30 seconds. With none for 90, the scores are old whatever the reason: a failed request, a device that is offline, or a request that hangs.
  const stale = failed || (!!now && now.getTime() - updatedAt > 90_000);
  const word = count === 1 ? 'match' : 'matches';
  // What is live, in words. With only smaller matches on, the note says so: the card under the heading is not one of them.
  // The count is of matches being played. A pre-show or post-show card says what it is on its own tag. Naming them here too
  // made the note two lines on a phone, which pushed the page down as it loaded.
  const said = top.length ? (count ? `${count} ${word} · ` : '') : count ? `${count} smaller ${word} live · ` : up ? 'Nothing live right now · ' : '';
  return (
    <section className="s-live">
      <div className="sec-h">
        <h2>{up ? 'Up next' : <>{count || top.length ? <i className="pulse" /> : null}Live now</>}</h2>
        {/* When a refresh fails, the last scores stay on screen. The note says they are no longer being updated. */}
        <span className={`note${stale ? ' stale' : ''}`}>
          {said}{stale ? `no update since ${fmtTime(updatedAt)}, still trying` : `updated ${fmtTime(updatedAt)}`}
        </span>
      </div>
      {top.length ? (
        <Hero m={top[0]} following={following} now={now} key={top[0].id} />
      ) : up && now ? (
        <Hero m={up} following={following} up={now} key={up.id} />
      ) : (
        // No bigger match today or tomorrow, or the list of them could not be loaded.
        <div className="empty">
          <b>Nothing big is live{game ? ` in ${gameLabel(game)}` : ''} right now</b>
          Pick a day in the schedule below to see what is coming.
        </div>
      )}
      {cards.length || rows.length ? (
        <div className="live-more">
          {cards.map((m) => <LiveCard m={m} following={following} now={now} key={m.id} />)}
          {rows.length ? <AlsoLive matches={rows} alone={!top.length} /> : null}
        </div>
      ) : null}
      {/* "More" when a live match shows above the line: a featured card, or "Also live" rows under an "Up next" card. */}
      {behind ? <MoreLive n={behind} byGame={byGame} after={top.length > 0 || rows.length > 0} open={open} onToggle={() => setOpen(!open)} /> : null}
      {behind && open ? (
        <div className="live-more" id="live-rest">
          {moreCards.map((m) => <LiveCard m={m} following={following} now={now} key={m.id} />)}
          {moreRows.length ? <AlsoLive matches={moreRows} alone={!top.length} cont={rows.length > 0} /> : null}
        </div>
      ) : null}
    </section>
  );
}
