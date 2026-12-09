'use client';

// The schedule: one day at a time, every game together, one card per event.

import Link from 'next/link';
import { useRef, useState } from 'react';
import { NOTHING, followsEvent, starred, toggleEvent, type Following } from '../lib/following';
import { DAY_OFFSETS, addDays, dayKey, dayRange, fmtTime, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, gameLabel, liveGame, lost, scheduleGroups, stageLabel, visibleRows, type ScheduleGroup } from '../lib/home';
import type { Match } from '../lib/types';
import { changeFollowing } from '../lib/use-following';
import { Star, StarButton } from './Follow';
import { GameMark } from './GameMark';
import { Logo } from './Logo';
import { MatchLink } from './MatchLink';
import { Glide, Score, enterStyle, useGlide, useMoved } from './Motion';

function Side({ m, i, following, hide }: { m: Match; i: 0 | 1; following: Following; hide: boolean }) {
  const c = m.sides[i]?.competitor;
  const logo = <Logo of={c} />;
  return (
    <span className={`t t${i}${!hide && lost(m, i) ? ' lose' : ''}${c ? '' : ' none'}`}>
      {i ? logo : null}
      <span className="nm">{c ? c.name : 'To be decided'}</span>
      {starred(following, c) ? <Star /> : null}
      {i ? null : logo}
    </span>
  );
}

function Row({ m, multi, said, now, following }: { m: Match; multi: boolean; said: boolean; now: Date; following: Following }) {
  const live = m.status === 'live';
  const done = m.status === 'finished';
  // With "Hide scores" on: no score, nobody dimmed, and not which game a live series is in.
  const hide = useHideScores();
  const when = live ? <span className="lv"><i className="pulse s" />Live</span> : done ? 'Final' : m.startsAt ? fmtTime(m.startsAt) : '';
  // "Best of 3" is left out of the row when the card's header has said it for every match.
  const format = said ? '' : formatLabel(m);
  const detail = live ? (hide ? format : `Game ${liveGame(m)}`) : done ? (m.forfeit && !hide ? 'Forfeit' : format) : m.startsAt ? until(m.startsAt, now) : '';
  return (
    <div className={`row ${live ? 'live' : done ? 'fin' : 'up'}`} data-match={m.id}>
      <MatchLink m={m} />
      <span className="when num">{when}</span>
      <Side m={m} i={0} following={following} hide={hide} />
      <span className="sc">
        {(live || done) && !hide ? (
          <>
            <b className={`s0${lost(m, 0) ? ' lose' : ''}`}><Score value={m.sides[0]?.score ?? 0} of={`${m.id}-0`} /></b>
            <i>–</i>
            <b className={`s1${lost(m, 1) ? ' lose' : ''}`}><Score value={m.sides[1]?.score ?? 0} of={`${m.id}-1`} /></b>
          </>
        ) : (
          <i>vs</i>
        )}
      </span>
      <Side m={m} i={1} following={following} hide={hide} />
      <span className="meta">{[multi ? m.stage.name : '', detail].filter(Boolean).join(' · ')}</span>
    </div>
  );
}

/** `enter`: this card's place in a list that has just arrived after a pick, so it fades in after the ones above it. */
function Group({ g, now, following, enter }: { g: ScheduleGroup; now: Date; following: Following; enter: number | null }) {
  const [open, setOpen] = useState(false);
  const shown = visibleRows(g.matches, open);
  const multi = g.stages.length > 1;
  // When every match of the event today is played the same way, the header says so once, and the rows do not repeat it.
  const shared = g.format;
  const sub = [gameLabel(g.game), stageLabel(g.stages), g.tier ? `${g.tier.toUpperCase()}-tier` : '', shared].filter(Boolean).join(' · ');
  const event = { id: g.id, name: g.name, league: g.league, logo: g.logo, game: g.game };
  const motion = enterStyle(enter !== null, enter ?? 0);
  return (
    <div className={`grp card${motion.className ? ` ${motion.className}` : ''}`} style={motion.style} data-event={g.id}>
      <header className="grp-h">
        {/* The game's tile big, the organiser's logo small before the name (Collin, 2026-12-09). */}
        <GameMark game={g.game} />
        <div className="grp-n"><b><Logo of={{ name: g.league, logo: g.logo }} mini /><Link className="nlink" href={`/event/${g.id}`} prefetch={false}>{g.name}</Link></b><span>{sub}</span></div>
        <StarButton on={followsEvent(following, g.id)} name={g.name} onToggle={() => changeFollowing((f) => toggleEvent(f, event))} />
      </header>
      {shown.map((m) => <Row m={m} multi={multi} said={!!shared} now={now} following={following} key={m.id} />)}
      {shown.length < g.matches.length ? (
        <button className="more" type="button" onClick={() => setOpen(true)}>Show all {g.matches.length} matches</button>
      ) : null}
      {g.undecided ? (
        <p className="more still">
          {g.matches.length ? `${g.undecided} more` : g.undecided} {g.undecided === 1 ? 'match' : 'matches'}, teams to be decided
        </p>
      ) : null}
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
      <div className="sec-h">
        <h2>Schedule</h2>
        {now ? (
          <div className={`days${glide ? ' glided' : ''}`} role="group" aria-label="Day" ref={strip}>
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
          <div className="days" aria-hidden="true" style={{ width: 341, height: 42 }} />
        )}
      </div>

      {!matches && failed ? (
        <div className="empty"><b>The schedule is unavailable right now</b>The page keeps trying.</div>
      ) : !matches || !now ? (
        <div aria-busy="true">
          <div className="skel grp" style={{ height: 240 }} />
          <div className="skel grp" style={{ height: 184 }} />
        </div>
      ) : groups.length ? (
        groups.map((g, i) => <Group g={g} now={now} following={following} enter={moved ? i : null} key={`${day}-${game}-${g.id}`} />)
      ) : (
        <div className="empty">
          <b>No {game ? `${gameLabel(game)} ` : ''}matches on {label}</b>
          Pick another day.
        </div>
      )}
    </section>
  );
}
