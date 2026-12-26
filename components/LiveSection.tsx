'use client';

// "Live now": one featured match, a card for each other bigger match, and a compact list for the rest.

import { useState, useSyncExternalStore } from 'react';
import { useView } from '../app/providers';
import { NOTHING, starred, type Following } from '../lib/following';
import { dayOrDate, fmtTime, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, gameCode, gameLabel, hostName, languageName, liveGame, liveRoom, seriesLength, shortName, splitLive, watchLinks } from '../lib/home';
import { aroundMatch, playsHere } from '../lib/match-page';
import type { Competitor, Match } from '../lib/types';
import { Star, StarButton, toggleSide } from './Follow';
import { DownIcon, PlayIcon, SiteIcon, hasSiteIcon } from './icons';
import { GameMark } from './GameMark';
import { Logo, useWash } from './Logo';
import { MatchLink } from './MatchLink';
import { Score } from './Motion';
import { Card } from './ui/card';
import { GAME_BADGE, LIVE_BADGE } from '../lib/utils';

/** The star beside a name on the featured card. One tap follows that team, or that player in a one-on-one game. */
function FollowSide({ c, game, following }: { c: Competitor; game: string; following: Following }) {
  return <StarButton on={starred(following, c)} name={c.name} onToggle={() => toggleSide(c, game)} />;
}

/** The red tag with its pulsing dot: "Live", or around a match "Pre-show" / "Post-show". `className` gives it the featured card's look. */
const LiveTag = ({ text = 'Live', className }: { text?: string; className?: string }) => (
  <span className={className ? `livetag ${className}` : 'livetag'}><i className={className ? 'pulse s' : 'pulse'} />{text}</span>
);

/** The games of a series. On a phone a game's length is left out, and a long series scrolls sideways: above the card's link, so a swipe moves it. */
function Pills({ m }: { m: Match }) {
  const count = seriesLength(m);
  const pill = 'flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs';
  return (
    <ol className="gms relative z-[2] flex justify-center gap-2 [scrollbar-width:none] max-md:mx-auto max-md:w-max max-md:max-w-full max-md:justify-start max-md:overflow-x-auto [&::-webkit-scrollbar]:hidden" aria-label="Games in this series">
      {Array.from({ length: count }, (_, i) => {
        const g = m.games[i];
        if (g?.status === 'finished') {
          const winner = g.winner === null ? null : m.sides[g.winner]?.competitor;
          return (
            <li className={`${pill} border-border bg-background/40`} key={i}>
              <span className="text-muted-foreground">Game {i + 1}</span>
              {winner ? <b className="font-semibold">{shortName(winner)}</b> : null}
              <span className="text-muted-foreground max-md:hidden">{g.minutes ? `${g.minutes} min` : 'Played'}</span>
            </li>
          );
        }
        if (g?.status === 'live') return <li className={`${pill} on border-live/40 bg-live/10 font-medium`} key={i}><span>Game {i + 1}</span><i className="pulse s" /><span className="text-live">Live</span></li>;
        return <li className={`${pill} no border-dashed border-border text-muted-foreground`} key={i}>Game {i + 1}</li>;
      })}
    </ol>
  );
}

const OUT = { target: '_blank', rel: 'noopener noreferrer' } as const;

/**
 * One icon for each site a stream is on, in the site's colour, no box (Collin, 2026-12-17: "Just the icon should suffice").
 * Each keeps an invisible tap area. A site with no icon is written out. Above the card's link.
 */
function WatchIcons({ links, className = '', small = false }: { links: { url: string; host: string }[]; className?: string; small?: boolean }) {
  return (
    <span className={`acts relative z-[2] flex gap-1 ${className}`}>
      {links.map((s) => {
        const name = `Watch on ${hostName(s.host)}`;
        // The key goes before the spread: after it, React asks for keys on the link's own children (see MatchView's stream bar).
        return (
          <a key={s.url} className={`watch grid ${small ? 'h-7 min-w-7' : 'h-9 min-w-9'} place-items-center rounded-md px-1 opacity-85 transition-opacity hover:opacity-100`} href={s.url} {...OUT} aria-label={name} title={name}>
            {hasSiteIcon(s.host) ? <SiteIcon host={s.host} className={small ? 'size-4' : 'size-5'} /> : <span className="text-xs font-medium">{hostName(s.host)}</span>}
          </a>
        );
      })}
    </span>
  );
}

/** What a card says in place of "Live" around a match (Collin, 2026-12-09): the stream is on, the match is not being played. */
const AROUND = { pre: 'Pre-show', post: 'Post-show' } as const;

/**
 * The featured card. It holds a live match, or, when `up` gives the time now, the next match to come ("Up next").
 * The two must not be mistaken for each other. The coming match has no red and no pulsing dot, a clock time where
 * the score would be, a quieter glow, and no links to stream sites.
 * It can also hold a match whose stream is on around it (`aroundMatch`): a pre-show has the red,
 * with its start time where the score would be; a post-show keeps the final score.
 * Phase 11: drawn as the approved drawing. The team light, weave and lit rim are `.wash`'s CSS layers, the halos `.duel .side .lg`'s.
 * Each logo and the score share one row (`--lh`, the logo's size), so both names start level.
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
  // A tap on the card opens the match page. When the stream can play there, the press is noted, so the page starts it
  // as it opens (Collin, 2026-12-11: the card replaced the "Watch live" button). Opened in a new tab, it waits for a press on play.
  const here = !up && !!main && playsHere(m, main, now);
  // Every site the stream is on, main first, each a link out. A coming match has none: the card opens its page.
  const out = up || !main ? [] : [main, ...more];
  const live = !up && !on && !hide;
  // The line under the score: which game, then the format. On a phone a live match leaves out which game: the games row says it.
  const first = up ? dayOrDate(at, up) : on === 'pre' ? startsText : hide ? 'Score hidden' : on === 'post' ? 'Final' : `Game ${liveGame(m)}`;
  const format = formatLabel(m);
  const side = (c: Competitor) => (
    <div className="side gap-3 max-md:gap-2.5">
      <Logo of={c} full />
      <h3 className="mx-0 block font-display text-[30px] font-bold leading-none tracking-normal max-md:text-[21px] max-md:leading-[.95] max-md:[overflow-wrap:anywhere]">{c.name}<FollowSide c={c} game={m.game.name} following={following} /></h3>
    </div>
  );
  return (
    <article className={`hero wash relative flex min-h-[312px] flex-col rounded-2xl shadow-sm max-md:min-h-[254px] ${up ? 'up' : ''}`} style={style} data-match={m.id} data-on={on ?? undefined}>
      <MatchLink m={m} note={here ? 'the stream starts' : undefined} onClick={here ? () => { view.watch.current = m.id; } : undefined} />
      <header className="flex items-center justify-between gap-3 px-6 pt-5 max-md:px-4 max-md:pt-4">
        <span className="ev gap-2.5 text-sm max-md:gap-2">
          <span className={`tag ${GAME_BADGE}`}><GameMark game={m.game.name} /><span className="max-md:hidden">{gameLabel(m.game.name)}</span><span className="md:hidden">{gameCode(m.game.name)}</span></span>
          <span className="ev-n truncate font-semibold">{m.event.name}</span>
          <span className="dim text-muted-foreground max-md:hidden">{m.stage.name}</span>
        </span>
        {up ? <span className="uptag num whitespace-nowrap text-sm font-medium text-muted-foreground [&_b]:font-semibold [&_b]:text-foreground">{startsText}</span> : <LiveTag text={on ? AROUND[on] : 'Live'} className={LIVE_BADGE} />}
      </header>
      <div
        className="duel grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-6 px-6 pb-4 pt-6 [--lh:96px] max-md:gap-1.5 max-md:px-3 max-md:pt-5 max-md:[--lh:64px]"
        role="group"
        aria-label={
          clock ? `${a.competitor.name} against ${b.competitor.name}, ${dayOrDate(at, clock)} at ${fmtTime(at)}`
            : hide ? `${a.competitor.name} against ${b.competitor.name}, score hidden`
            : `${a.competitor.name} ${a.score}, ${b.competitor.name} ${b.score}${on === 'post' ? ', final' : ''}`
        }
      >
        {side(a.competitor)}
        <div className="mid gap-2 max-md:gap-1.5">
          {/* One line of text, not three boxes: so the score, drawn at once, stays the biggest thing on the page, ahead of a logo
              that arrives later (Lighthouse times it; CLAUDE.md, "Lighthouse times the biggest thing drawn"). */}
          {clock ? <div className="big time num block whitespace-nowrap text-center text-[72px] font-extrabold leading-[.85] max-md:text-[42px]">{fmtTime(at)}</div>
            : hide ? <div className="big vs">vs</div>
            : <div className="big block whitespace-nowrap text-center text-[104px] font-extrabold leading-[.85] max-md:text-[76px]"><b><Score value={a.score} of={`${m.id}-0`} /></b><span className="mx-4 text-[length:1em] font-thin text-muted-foreground/40 max-md:mx-1.5">–</span><b><Score value={b.score} of={`${m.id}-1`} /></b></div>}
          {/* Which game a series is in gives the score away too. */}
          <p className="flex-wrap gap-x-1.5 text-sm font-normal leading-5 text-muted-foreground max-md:text-xs max-md:leading-4 [&>span+span]:before:hidden">
            <span className={live ? 'max-md:hidden' : undefined}>{first}</span>
            {format ? <><span className="max-md:hidden" aria-hidden="true">·</span><span>{format}</span></> : null}
          </p>
          {/* On a phone the stream sites sit under the score; on a wider screen, at the end of the games row. */}
          {out.length ? <WatchIcons links={out} className="-my-1 md:hidden" /> : null}
        </div>
        {side(b.competitor)}
      </div>
      {clock || hide ? null : (
        <div className="mt-auto grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-6 pb-6 max-md:block max-md:px-4 max-md:pb-4">
          <span className="max-md:hidden" />
          <Pills m={m} />
          {out.length ? <WatchIcons links={out} className="-mr-2 justify-end max-md:hidden" /> : <span className="max-md:hidden" />}
        </div>
      )}
      {(clock || hide) && out.length ? <div className="mt-auto flex justify-end px-6 pb-5 max-md:hidden"><WatchIcons links={out} className="-mr-2" /></div> : null}
    </article>
  );
}

/**
 * A card for another live match. Around a match (`aroundMatch`) it says "Pre-show", with no score yet, or "Post-show", with the final score.
 * Phase 11: the drawing's live card. Its team light and lit rim run top to bottom (`.wash.v`); the weave is the featured card's only.
 */
function LiveCard({ m, following, now }: { m: Match; following: Following; now: Date | null }) {
  const { main, more } = watchLinks(m);
  const style = useWash(m.sides[0]?.competitor, m.sides[1]?.competitor);
  const hide = useHideScores();
  const on = aroundMatch(m, now);
  return (
    <article className="lc wash v relative block rounded-xl p-4 shadow-sm after:hidden" style={style} data-match={m.id} data-on={on ?? undefined}>
      <MatchLink m={m} />
      <span className="lc-h mb-3 flex items-center justify-between gap-2 text-xs">
        <span className="ev gap-2 text-xs"><span className={`tag ${GAME_BADGE}`}><GameMark game={m.game.name} />{gameLabel(m.game.name)}</span><span className="dim truncate text-muted-foreground">{m.event.name}</span></span>
        <LiveTag text={on ? AROUND[on] : hide ? 'Live' : `Game ${liveGame(m)}`} className={LIVE_BADGE} />
      </span>
      {m.sides.map((s) => (
        <span className="lc-t flex items-center gap-3 py-1.5 [&_.lg]:[--s:28px]" key={s.competitor.id}>
          <Logo of={s.competitor} />
          <span className="nm flex min-w-0 flex-1 items-center gap-1.5 text-sm font-medium"><span className="truncate">{s.competitor.name}</span>{starred(following, s.competitor) ? <Star /> : null}</span>
          {hide || on === 'pre' ? null : <b className="s font-display text-[26px] font-bold leading-none tabular-nums"><Score value={s.score} of={`${m.id}-${s.competitor.id}`} /></b>}
        </span>
      ))}
      <span className="lc-f mt-3 flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
        {main ? <WatchIcons links={[main, ...more]} small className="-ml-1.5 gap-0.5" /> : <span>No stream listed</span>}
        <span className="whitespace-nowrap">{on === 'pre' && m.startsAt ? `Starts ${fmtTime(m.startsAt)}` : on === 'post' && !hide ? 'Final' : formatLabel(m)}</span>
      </span>
    </article>
  );
}

/**
 * One row of the smaller live matches: the game, each team with its logo, and the score. On a live row each team's colour comes in
 * from its own end (`.edge` in app/globals.css; Collin, 2026-12-16: "Live only for sure", and no colour behind the logos in rows).
 */
function AlsoRow({ m }: { m: Match }) {
  const [a, b] = [m.sides[0], m.sides[1]];
  const hide = useHideScores();
  const style = useWash(a?.competitor, b?.competitor);
  return (
    <div
      className="mini edge grid min-h-0 grid-cols-[88px_minmax(0,1fr)_64px_minmax(0,1fr)] items-center gap-3 border-t border-border/60 px-5 py-2.5 text-sm font-medium first-of-type:border-t-0 max-md:grid-cols-[16px_minmax(0,1fr)_52px_minmax(0,1fr)] max-md:gap-2 max-md:px-4"
      style={style}
      data-match={m.id}
      data-live={m.status === 'live' ? '' : undefined}
    >
      <MatchLink m={m} />
      {/* On a phone the tile alone: the names need the room. */}
      <span className="mlead gap-2 text-xs font-normal text-muted-foreground [&_.gi]:[--g:16px]"><GameMark game={m.game.name} /><span className="max-md:hidden">{gameCode(m.game.name)}</span></span>
      <span className="mt m0 gap-2.5 [&_.lg]:[--s:24px]"><span>{shortName(a?.competitor)}</span><Logo of={a?.competitor} /></span>
      <span className="msc font-display text-xl font-bold">{hide ? <i>vs</i> : <><Score value={a?.score ?? 0} of={`${m.id}-0`} /><span className="mx-1 text-muted-foreground/50">–</span><Score value={b?.score ?? 0} of={`${m.id}-1`} /></>}</span>
      <span className="mt m1 gap-2.5 [&_.lg]:[--s:24px]"><Logo of={b?.competitor} /><span>{shortName(b?.competitor)}</span></span>
    </div>
  );
}

/**
 * The smaller live matches, as a list. "Also live" under a live card. Under an "Up next" card they are all that is live.
 * `cont`: the rest of a list whose first rows show above the "more live" line. It has no heading of its own.
 * Alone on the last line of the two-column grid, it takes the whole width.
 */
function AlsoLive({ matches, alone, cont = false }: { matches: Match[]; alone: boolean; cont?: boolean }) {
  return (
    <Card className={`low gap-0 py-0 shadow-sm ring-border last:odd:col-span-full ${cont ? 'cont pt-2' : ''}`}>
      {cont ? null : <h3 className="flex items-center gap-2 px-5 pb-2 pt-4 font-display text-xl font-bold max-md:px-4">{alone ? <><i className="pulse s" />Live now</> : 'Also live'}</h3>}
      {matches.map((m) => <AlsoRow m={m} key={m.id} />)}
    </Card>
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
      // 48px whatever it says: Live now's room counts on it (LIVE_ROOM in lib/home.ts; step 27 measures it).
      className="livemore mt-4 flex h-12 w-full items-center gap-3 rounded-xl border border-border bg-card px-5 text-left text-sm shadow-sm transition-colors hover:bg-accent/40 max-md:px-4 [&_svg]:transition-transform aria-expanded:[&_svg]:rotate-180"
      type="button"
      aria-expanded={open}
      aria-controls={open ? 'live-rest' : undefined}
      // The spoken name holds the visible words too ("Show"), so voice control can find the button by what it says.
      aria-label={`${after ? `${n} more live ${word}` : said}${games.length ? `: ${games.map((g) => `${gameLabel(g.name)} ${g.count}`).join(', ')}` : ''}. ${open ? 'Hide' : 'Show'}`}
      onClick={onToggle}
    >
      <b className="shrink-0 font-display text-lg font-bold">{said}</b>
      {games.length ? <span className="lm-g min-w-0 truncate text-muted-foreground">{games.map((g) => `${gameLabel(g.name)} ${g.count}`).join(' · ')}</span> : null}
      <span className="ml-auto flex shrink-0 items-center gap-1 font-medium text-muted-foreground">{open ? 'Hide' : 'Show'}<DownIcon /></span>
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
      {/* As tall as the featured card: `.s-live > .skel` in app/globals.css (@layer components). */}
      {/* Its own key, so React makes a new box for what replaces it. Reused, "Nothing big is live" counted as moving (0.19 layout shift, 2026-12-26). */}
      <div className="skel rounded-2xl" key="wait" />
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
  return (
    <section className="s-live">
      <div className="sec-h mb-4 max-md:mb-3">
        <h2 className="text-[32px] font-extrabold tracking-wide max-md:text-[28px]">{up ? 'Up next' : <>{count || top.length ? <i className="pulse" /> : null}Live now</>}</h2>
        {/* When a refresh fails, the last scores stay on screen, and only then is there a note: they are no longer being updated.
            The count and "updated" time that stood here went (Collin, 2026-12-16: too wordy). */}
        {stale ? <span className="note stale">No update since {fmtTime(updatedAt)}, still trying</span> : null}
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
        <div className="mt-4 grid grid-cols-2 gap-4 max-[720px]:grid-cols-1">
          {cards.map((m) => <LiveCard m={m} following={following} now={now} key={m.id} />)}
          {rows.length ? <AlsoLive matches={rows} alone={!top.length} /> : null}
        </div>
      ) : null}
      {/* "More" when a live match shows above the line: a featured card, or "Also live" rows under an "Up next" card. */}
      {behind ? <MoreLive n={behind} byGame={byGame} after={top.length > 0 || rows.length > 0} open={open} onToggle={() => setOpen(!open)} /> : null}
      {behind && open ? (
        <div className="mt-4 grid grid-cols-2 gap-4 max-[720px]:grid-cols-1" id="live-rest">
          {moreCards.map((m) => <LiveCard m={m} following={following} now={now} key={m.id} />)}
          {moreRows.length ? <AlsoLive matches={moreRows} alone={!top.length} cont={rows.length > 0} /> : null}
        </div>
      ) : null}
    </section>
  );
}
