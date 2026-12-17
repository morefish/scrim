'use client';

// "Events" in the side column (Collin, 2026-12-16; it was "Big events"): three tabs.
// Ongoing: the bigger events under way. Upcoming: the biggest, starting in the next two weeks. Finished: the bigger ones, for three days after.
// The rules are in lib/home.ts (eventRows, upcomingEvents, finishedEvents).

import Link from 'next/link';
import { useRef, useState } from 'react';
import { NOTHING, followsEvent, toggleEvent, type Following } from '../lib/following';
import { eventRows, eventStage, gameLabel, type EventsTab } from '../lib/home';
import type { EventSummary, Match } from '../lib/types';
import { changeFollowing } from '../lib/use-following';
import { StarButton } from './Follow';
import { GameMark } from './GameMark';
import { Logo } from './Logo';
import { Glide, enterStyle, useGlide, useMoved } from './Motion';

const TABS: { key: EventsTab; label: string }[] = [
  { key: 'ongoing', label: 'Ongoing' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'finished', label: 'Finished' },
];

/** "Thu, Dec 18". */
const day = (iso: string | null): string => (iso ? new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : '');

/** What the tab says when it has nothing to show. */
const NONE: Record<EventsTab, (game: string) => string> = {
  ongoing: (g) => `No big ${g}events on right now.`,
  upcoming: (g) => `No big ${g}events in the next two weeks.`,
  finished: (g) => `No big ${g}events ended in the last three days.`,
};

interface Props {
  tab: EventsTab;
  onTab: (tab: EventsTab) => void;
  /** The events under way. Undefined while the first load is running. Ongoing shows them; the other tabs leave them out. */
  events: EventSummary[] | undefined;
  failed: boolean;
  /** The open tab's own list when it is Upcoming or Finished. Undefined while it loads. */
  other: EventSummary[] | undefined;
  otherFailed: boolean;
  live: Match[];
  /** Live matches, and the followed teams' own next and last matches. An event moves up when the visitor's teams are seen playing in it. */
  known: Match[];
  game: string | null;
  now: Date | null;
  following?: Following;
}

export function EventsCard({ tab, onTab, events, failed, other, otherFailed, live, known, game, now, following = NOTHING }: Props) {
  const [all, setAll] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const glide = useGlide(strip, tab);
  // After the visitor picks another game or tab, the rows fade up one after another; never on the first load (Phase 9d).
  const moved = useMoved(now ? `${game}|${tab}` : null);

  const ongoing = events && now ? eventRows(events, live, game, following, known) : [];
  // An event that is still under way stays in Ongoing only, whatever the slower lists say.
  const on = new Set(events?.map((e) => e.id));
  const list = tab === 'ongoing' ? (events ? ongoing : undefined) : other?.filter((e) => (!game || e.game.name === game) && !on.has(e.id));
  const down = tab === 'ongoing' ? failed : otherFailed;
  const rows = list ?? [];
  const shown = all || rows.length <= 5 ? rows : rows.slice(0, 4);
  const pick = (t: EventsTab) => { setAll(false); onTab(t); };

  return (
    <section className="s-events card">
      <header className="card-h">
        <h2>Events</h2>
        {/* The schedule's day buttons, with the same sliding highlight. */}
        <div className={`days etabs${glide ? ' glided' : ''}`} role="group" aria-label="Events" ref={strip}>
          <Glide at={glide} />
          {TABS.map((t) => (
            <button className="day" type="button" key={t.key} aria-pressed={t.key === tab} onClick={() => pick(t.key)}>{t.label}</button>
          ))}
        </div>
      </header>
      {!list || !now ? (
        down ? <p className="quiet">Events are unavailable right now.</p> : <div className="eskel" aria-busy="true" />
      ) : rows.length ? (
        shown.map((e, i) => {
          const playing = tab === 'ongoing' ? (e as (typeof ongoing)[number]).live : 0;
          const followed = followsEvent(following, e.id);
          const motion = enterStyle(moved, i);
          return (
            <div className={`erow${motion.className ? ` ${motion.className}` : ''}`} style={motion.style} key={`${tab}-${game}-${e.id}`} data-event={e.id}>
              {/* The whole row opens the event's page. The star sits above the link. */}
              <Link className="mlink" href={`/event/${e.id}`} prefetch={false} aria-label={`Open ${e.name}`} />
              {/* The game's tile big, the organiser's logo small before the name (Collin, 2026-12-09). */}
              <GameMark game={e.game.name} />
              {/* One short line (Collin, 2026-12-16: less wordy): where an event is, when it starts, or when it ended. */}
              <span className="einfo">
                <b><Logo of={{ name: e.league, logo: e.logo }} mini />{e.name}</b>
                {playing ? <span className="elive"><i className="pulse s" />{playing} live</span>
                  : <span>{tab === 'ongoing' ? eventStage(e, now) : tab === 'upcoming' ? `Starts ${day(e.startsAt)}` : `Ended ${day(e.endsAt)}`}</span>}
              </span>
              {/* A finished event has nothing left to follow. */}
              {tab === 'finished' ? null : (
                <StarButton
                  on={followed}
                  name={e.name}
                  onToggle={() => changeFollowing((f) => toggleEvent(f, { id: e.id, name: e.name, league: e.league, logo: e.logo, game: e.game.name }))}
                />
              )}
            </div>
          );
        })
      ) : (
        <p className="quiet">{NONE[tab](game ? `${gameLabel(game)} ` : '')}</p>
      )}
      {shown.length < rows.length ? (
        <button className="more" type="button" onClick={() => setAll(true)}>Show all {rows.length} events</button>
      ) : null}
    </section>
  );
}
