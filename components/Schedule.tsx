'use client';

// The schedule: one day at a time, every game together, one group per event.

import { useRef, useState, type CSSProperties } from 'react';
import { NOTHING, followsEvent, toggleEvent, type Following } from '../lib/following';
import { DAY_OFFSETS, addDays, dayKey, dayRange, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { firstRows, gameLabel, rowsOf, scheduleGroups, stageLabel, type ScheduleGroup } from '../lib/home';
import type { Match } from '../lib/types';
import { changeFollowing } from '../lib/use-following';
import { useGrow } from '../lib/use-grow';
import { StarButton } from './Follow';
import { GameIcon } from './GameMark';
import { Logo } from './Logo';
import { LiveDot, Marks, MatchRow } from './MatchRow';
import { Glide, useArrive, useGlide, useMoved } from './Motion';
import { PageLink } from './PageLink';

/** One match. Its left edge names the stage when the event has several that day; its right edge says how it stands. */
function Row({ m, i, multi, now, following }: { m: Match; i: number; multi: boolean; now: Date; following: Following }) {
  // With "Hide scores" on: not which game a live series is in, and not that a team gave up.
  const hide = useHideScores();
  // "Best of 3" is not in the schedule (Collin, 2026-12-16: too wordy). The match page says it.
  const end = m.status === 'live' ? (hide ? <LiveDot still /> : <Marks m={m} />)
    : m.status === 'finished' ? (m.forfeit && !hide ? 'Forfeit' : 'Final')
    : m.startsAt ? until(m.startsAt, now) : '';
  return <MatchRow m={m} following={following} style={{ '--i': i } as CSSProperties} lead={multi ? <span className="m-ev">{m.stage.name}</span> : null} end={end} />;
}

/** `picked`: this group is in a list that arrives after a pick. `opening`: the page is opening, and the group waits until it is scrolled to. */
function Group({ g, now, following, picked, opening }: { g: ScheduleGroup; now: Date; following: Following; picked: boolean; opening: boolean }) {
  const multi = g.stages.length > 1;
  // After the name, only the stage (Collin, 2026-12-16). The game's mark before it says the game.
  const sub = stageLabel(g.stages);
  const event = { id: g.id, name: g.name, league: g.league, logo: g.logo, game: g.game };
  const box = useRef<HTMLElement>(null);
  const [enter] = useState(picked);
  const arrive = useArrive(box, picked || opening);
  return (
    <section className={`grp ${enter ? 'enter' : ''} ${arrive}`} data-event={g.id} data-game={g.game} ref={box}>
      <header className="grp-h">
        <GameIcon game={g.game} />
        {/* The organiser's logo small before the name (Collin, 2026-12-09). On a phone the name may take two lines. */}
        <div className="grp-n">
          <b><Logo of={{ name: g.league, logo: g.logo }} mini /><PageLink className="nlink" to={{ href: `/event/${g.id}`, name: g.name, league: { name: g.league, logo: g.logo } }}>{g.name}</PageLink></b>
          <span>{sub}</span>
        </div>
        <StarButton on={followsEvent(following, g.id)} name={g.name} onToggle={() => changeFollowing((f) => toggleEvent(f, event))} />
      </header>
      {g.matches.map((m, i) => <Row m={m} i={i} multi={multi} now={now} following={following} key={m.id} />)}
      {g.undecided ? (
        <p className="more still">
          {g.matches.length ? `${g.undecided} more` : g.undecided} {g.undecided === 1 ? 'match' : 'matches'}, teams to be decided
        </p>
      ) : null}
    </section>
  );
}

/** A day's events: the first 10 matches, and more as the end scrolls near. */
function Day({ id, groups, ...rest }: Omit<Parameters<typeof Group>[0], 'g'> & { id: string; groups: ScheduleGroup[] }) {
  const total = rowsOf(groups);
  const [count, end] = useGrow(total, id);
  return (
    <div>
      {firstRows(groups, count).map((g) => <Group g={g} {...rest} key={g.id} />)}
      {count < total ? <div ref={end} aria-hidden="true" /> : null}
    </div>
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
  /** The page is opening after a full load (`useOpening`). */
  opening?: boolean;
}

export function Schedule({ now, day, onDay, game, matches, failed, following = NOTHING, opening = false }: Props) {
  const today = now ? dayKey(now) : null;
  const groups = matches ? scheduleGroups(matches, { game, following }) : [];
  const label = day ? dayRange(day).from.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) : '';
  // After the visitor picks another day or game, the matches part from the centre line (Phase 12; they faded up before).
  // A new key per day and game starts each card's animation; a refresh of the same day keeps the keys, so nothing replays.
  const moved = useMoved(day === null ? null : `${day}|${game}`);
  const strip = useRef<HTMLDivElement>(null);
  const glide = useGlide(strip, String(day));

  return (
    <section className="s-sched sched">
      <div className="sched-h">
        <h2 className="ttl">Schedule</h2>
        {now ? (
          <div className={`days ${glide ? 'glided' : ''}`} role="group" aria-label="Day" ref={strip}>
            <Glide at={glide} />
            {DAY_OFFSETS.map((n) => {
              const d = addDays(now, n);
              const k = dayKey(d);
              return (
                <button className="day" type="button" key={k} aria-pressed={k === day} onClick={() => onDay(k === today ? null : k)}>
                  {k === today ? 'Today' : `${d.toLocaleDateString([], { weekday: 'short' })} ${d.getDate()}`}
                </button>
              );
            })}
          </div>
        ) : (
          // The days depend on the visitor's own clock. Until it is known, an empty strip holds their place, so nothing below moves.
          <div className="days" aria-hidden="true" />
        )}
      </div>

      {!matches && failed ? (
        <div className="empty"><b>The schedule is unavailable right now</b>The page keeps trying.</div>
      ) : !matches || !now ? (
        // Empty rows where the matches will be: a short dash on the centre line each, as the featured card's placeholder.
        <div aria-busy="true" key="wait">
          {[4, 3].map((n) => <div className="skel grp" style={{ '--rows': n } as CSSProperties} key={n} />)}
        </div>
      ) : groups.length ? (
        <Day id={`${day}-${game}`} groups={groups} now={now} following={following} picked={moved} opening={opening} key={`${day}-${game}`} />
      ) : (
        <div className="empty">
          <b>No {game ? `${gameLabel(game)} ` : ''}matches on {label}</b>
          Pick another day.
        </div>
      )}
    </section>
  );
}
