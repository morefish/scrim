'use client';

// The schedule: one day at a time, every game together, one card per event.

import Link from 'next/link';
import { useRef } from 'react';
import { NOTHING, followsEvent, starred, toggleEvent, type Following } from '../lib/following';
import { DAY_OFFSETS, addDays, dayKey, dayRange, fmtTime, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { gameLabel, liveGame, lost, scheduleGroups, stageLabel, type ScheduleGroup } from '../lib/home';
import type { Match } from '../lib/types';
import { changeFollowing } from '../lib/use-following';
import { Star, StarButton } from './Follow';
import { GameMark } from './GameMark';
import { Logo, useWash } from './Logo';
import { Card } from './ui/card';
import { MatchLink } from './MatchLink';
import { Glide, Score, enterStyle, useGlide, useMoved } from './Motion';

/**
 * One team of a row. On a wider screen team 1 ends at the score and team 2 starts from it; on a phone each takes its own line,
 * logo first, with its score at the right (the row's grid areas).
 */
function Side({ m, i, following, hide }: { m: Match; i: 0 | 1; following: Following; hide: boolean }) {
  const c = m.sides[i]?.competitor;
  const logo = <Logo of={c} />;
  return (
    <span
      className={`t t${i} flex min-w-0 items-center gap-2.5 text-sm font-medium [&_.lg]:[--s:24px] max-md:[&_.lg]:[--s:20px] ${i ? 'max-md:[grid-area:t1]' : 'justify-end text-right max-md:justify-start max-md:text-left max-md:[grid-area:t0] max-md:[&>.lg]:order-first'} ${!hide && lost(m, i) ? 'lose text-muted-foreground' : ''} ${c ? '' : 'none text-muted-foreground'}`}
    >
      {i ? logo : null}
      <span className="nm truncate">{c ? c.name : 'To be decided'}</span>
      {starred(following, c) ? <Star /> : null}
      {i ? null : logo}
    </span>
  );
}

/**
 * One match. Phase 11: the drawing's row, 48px, on one line on a wider screen; on a phone two lines, a team on each, its score
 * at the right, and the detail left out. A live row takes each team's colour from its own end (`.edge`, app/globals.css).
 */
function Row({ m, multi, now, following }: { m: Match; multi: boolean; now: Date; following: Following }) {
  const live = m.status === 'live';
  const done = m.status === 'finished';
  // With "Hide scores" on: no score, nobody dimmed, and not which game a live series is in.
  const hide = useHideScores();
  // A live row's team colours, when Live now has already worked them out (it shows the same matches): a row downloads nothing for them.
  const style = useWash(live ? m.sides[0]?.competitor : null, live ? m.sides[1]?.competitor : null, false);
  const when = live ? <span className="lv gap-1.5 font-semibold"><i className="pulse s" />Live</span> : done ? 'Final' : m.startsAt ? fmtTime(m.startsAt) : '';
  // "Best of 3" is not in the schedule (Collin, 2026-12-16: too wordy). The match page says it.
  const detail = live ? (hide ? '' : `Game ${liveGame(m)}`) : done ? (m.forfeit && !hide ? 'Forfeit' : '') : m.startsAt ? until(m.startsAt, now) : '';
  return (
    <div
      className={`row ${live ? 'live' : done ? 'fin' : 'up'} edge grid h-12 min-h-0 grid-cols-[84px_minmax(0,1fr)_64px_minmax(0,1fr)_120px] items-center gap-3 border-t border-border/60 px-5 max-md:h-auto max-md:grid-cols-[62px_minmax(0,1fr)_auto] max-md:gap-x-2.5 max-md:gap-y-1.5 max-md:px-4 max-md:py-2.5 max-md:[grid-template-areas:'when_t0_s0'_'when_t1_s1'] ${live ? 'bg-live/[.03]' : ''}`}
      style={style}
      data-match={m.id}
      data-live={live ? '' : undefined}
    >
      <MatchLink m={m} />
      <span className={`when num text-sm ${live ? '' : 'text-muted-foreground'} max-md:[grid-area:when]`}>{when}</span>
      <Side m={m} i={0} following={following} hide={hide} />
      <span className="sc gap-0 font-display text-xl font-bold leading-none max-md:contents">
        {(live || done) && !hide ? (
          <>
            <b className={`s0 max-md:text-right max-md:[grid-area:s0] ${lost(m, 0) ? 'lose text-muted-foreground' : ''}`}><Score value={m.sides[0]?.score ?? 0} of={`${m.id}-0`} /></b>
            <i className="mx-1 font-display text-[length:inherit] text-muted-foreground/50 max-md:hidden">–</i>
            <b className={`s1 max-md:text-right max-md:[grid-area:s1] ${lost(m, 1) ? 'lose text-muted-foreground' : ''}`}><Score value={m.sides[1]?.score ?? 0} of={`${m.id}-1`} /></b>
          </>
        ) : (
          <i className="max-md:hidden">vs</i>
        )}
      </span>
      <Side m={m} i={1} following={following} hide={hide} />
      <span className="meta truncate text-right text-xs text-muted-foreground max-md:hidden">{[multi ? m.stage.name : '', detail].filter(Boolean).join(' · ')}</span>
    </div>
  );
}

/** `enter`: this card's place in a list that has just arrived after a pick, so it fades in after the ones above it. */
function Group({ g, now, following, enter }: { g: ScheduleGroup; now: Date; following: Following; enter: number | null }) {
  const multi = g.stages.length > 1;
  // Under the name, only the stage (Collin, 2026-12-16). The game's tile beside it says the game.
  const sub = stageLabel(g.stages);
  const event = { id: g.id, name: g.name, league: g.league, logo: g.logo, game: g.game };
  const motion = enterStyle(enter !== null, enter ?? 0);
  return (
    <Card className={`grp gap-0 py-0 shadow-sm ring-border ${motion.className ?? ''}`} style={motion.style} data-event={g.id} data-game={g.game}>
      <header className="grp-h flex items-center gap-3 px-5 py-3.5 max-md:px-4 [&>.gi]:[--g:32px]">
        {/* The game's tile big, the organiser's logo small before the name (Collin, 2026-12-09). On a phone the name may take two lines. */}
        <GameMark game={g.game} />
        <div className="grp-n min-w-0 flex-1">
          <b className="flex items-center gap-2 text-[15px] font-semibold max-md:items-start max-md:leading-snug [&>.org]:mr-0 max-md:[&>.org]:mt-0.5"><Logo of={{ name: g.league, logo: g.logo }} mini /><Link className="nlink truncate hover:underline max-md:line-clamp-2 max-md:whitespace-normal" href={`/event/${g.id}`} prefetch={false}>{g.name}</Link></b>
          <span className="block text-xs text-muted-foreground">{sub}</span>
        </div>
        <StarButton on={followsEvent(following, g.id)} name={g.name} onToggle={() => changeFollowing((f) => toggleEvent(f, event))} />
      </header>
      {/* Every match, with no "Show all" (Collin, 2026-12-17). */}
      {g.matches.map((m) => <Row m={m} multi={multi} now={now} following={following} key={m.id} />)}
      {g.undecided ? (
        <p className="more still block w-full border-t border-border/60 px-5 py-3 text-sm text-muted-foreground max-md:px-4">
          {g.matches.length ? `${g.undecided} more` : g.undecided} {g.undecided === 1 ? 'match' : 'matches'}, teams to be decided
        </p>
      ) : null}
    </Card>
  );
}

interface Props {
  now: Date | null;
  /** The chosen day, as "2026-12-06". */
  day: string | null;
  onDay: (day: string | null) => void;
  game: string | null;
  /** Undefined while the day is loading. */
  matches: Match[] | undefined;
  failed: boolean;
  following?: Following;
}

export function Schedule({ now, day, onDay, game, matches, failed, following = NOTHING }: Props) {
  const today = now ? dayKey(now) : null;
  const groups = matches ? scheduleGroups(matches, { game, following }) : [];
  const label = day ? dayRange(day).from.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) : '';
  // After the visitor picks another day or game, the events fade up one after another; never on the first load (Phase 9d).
  // A new key per day and game starts each card's animation; a refresh of the same day keeps the keys, so nothing replays.
  const moved = useMoved(day === null ? null : `${day}|${game}`);
  const strip = useRef<HTMLDivElement>(null);
  const glide = useGlide(strip, String(day));

  return (
    <section className="s-sched sched">
      <div className="sec-h mb-4 items-end max-md:mb-3 max-md:flex-col max-md:items-stretch max-md:gap-3">
        <h2 className="text-[32px] font-extrabold tracking-wide max-md:text-[28px]">Schedule</h2>
        {now ? (
          <div className={`days group/days inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-card p-1 text-sm font-medium shadow-none max-md:grid max-md:grid-cols-5 [&>.glide]:rounded-md [&>.glide]:bg-muted [&>.glide]:shadow-sm ${glide ? 'glided' : ''}`} role="group" aria-label="Day" ref={strip}>
            <Glide at={glide} />
            {DAY_OFFSETS.map((n) => {
              const d = addDays(now, n);
              const k = dayKey(d);
              return (
                <button className="day h-8 rounded-md px-3 text-muted-foreground shadow-none hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground aria-pressed:shadow-sm group-[.glided]/days:aria-pressed:bg-transparent group-[.glided]/days:aria-pressed:shadow-none max-md:px-0" type="button" key={k} aria-pressed={k === day} onClick={() => onDay(k === today ? null : k)}>
                  {k === today ? 'Today' : `${d.toLocaleDateString([], { weekday: 'short' })} ${d.getDate()}`}
                </button>
              );
            })}
          </div>
        ) : (
          // The days depend on the visitor's own clock. Until it is known, an empty strip holds their place, so nothing below moves.
          <div className="days h-10 w-[300px] max-md:w-full" aria-hidden="true" />
        )}
      </div>

      {!matches && failed ? (
        <div className="empty"><b>The schedule is unavailable right now</b>The page keeps trying.</div>
      ) : !matches || !now ? (
        <div className="flex flex-col gap-4" aria-busy="true">
          <div className="skel grp rounded-xl" style={{ height: 240 }} />
          <div className="skel grp rounded-xl" style={{ height: 184 }} />
        </div>
      ) : groups.length ? (
        <div className="flex flex-col gap-4">
          {groups.map((g, i) => <Group g={g} now={now} following={following} enter={moved ? i : null} key={`${day}-${game}-${g.id}`} />)}
        </div>
      ) : (
        <div className="empty">
          <b>No {game ? `${gameLabel(game)} ` : ''}matches on {label}</b>
          Pick another day.
        </div>
      )}
    </section>
  );
}
