'use client';

// "Big events" in the side column: the bigger events that are running now.

import Link from 'next/link';
import { useState } from 'react';
import { NOTHING, toggleEvent, type Following } from '../lib/following';
import { dateSpan } from '../lib/format';
import { eventRows, eventStage, gameLabel, regionName, type EventRow } from '../lib/home';
import type { EventSummary, Match } from '../lib/types';
import { changeFollowing } from '../lib/use-following';
import { StarButton } from './Follow';
import { GameMark } from './GameMark';
import { Logo } from './Logo';
import { enterStyle, useMoved } from './Motion';

const SETTING = { online: 'Online', in_person: 'LAN', mixed: 'Online and LAN' } as const;

function facts(e: EventRow, now: Date): [string, string] {
  const first = [gameLabel(e.game.name), e.tier ? `${e.tier.toUpperCase()}-tier` : '', eventStage(e, now)];
  const where = [e.setting ? SETTING[e.setting] : '', e.region ? regionName(e.region) : ''].filter(Boolean).join(', ');
  const second = [e.startsAt && e.endsAt ? dateSpan(e.startsAt, e.endsAt) : '', e.teamCount ? `${e.teamCount} teams` : '', where];
  return [first.filter(Boolean).join(' · '), second.filter(Boolean).join(' · ')];
}

interface Props {
  /** Undefined while the first load is running. */
  events: EventSummary[] | undefined;
  failed: boolean;
  live: Match[];
  /** Live matches, and the followed teams' own next and last matches. An event moves up when the visitor's teams are seen playing in it. */
  known: Match[];
  game: string | null;
  now: Date | null;
  following?: Following;
}

export function EventsCard({ events, failed, live, known, game, now, following = NOTHING }: Props) {
  const [all, setAll] = useState(false);
  const rows = events && now ? eventRows(events, live, game, following, known) : [];
  const shown = all || rows.length <= 5 ? rows : rows.slice(0, 4);
  // After the visitor picks another game, the rows fade up one after another; never on the first load (Phase 9d).
  const moved = useMoved(now ? String(game) : null);
  return (
    <section className="s-events card">
      <header className="card-h"><h2>Big events</h2><span>On now</span></header>
      {!events || !now ? (
        failed ? <p className="quiet">Events are unavailable right now.</p> : <div style={{ height: 366 }} aria-busy="true" />
      ) : rows.length ? (
        shown.map((e, i) => {
          const [first, second] = facts(e, now);
          const motion = enterStyle(moved, i);
          return (
            <div className={`erow${motion.className ? ` ${motion.className}` : ''}`} style={motion.style} key={`${game}-${e.id}`} data-event={e.id}>
              {/* The whole row opens the event's page. The star sits above the link. */}
              <Link className="mlink" href={`/event/${e.id}`} prefetch={false} aria-label={`Open ${e.name}`} />
              {/* The game's tile big, the organiser's logo small before the name (Collin, 2026-12-09). */}
              <GameMark game={e.game.name} />
              {/* While a match of the event is live, that takes the place of the dates. The row keeps its height, and the name keeps its room. */}
              <span className="einfo">
                <b><Logo of={{ name: e.league, logo: e.logo }} mini />{e.name}</b>
                <span>{first}</span>
                {e.live ? <span className="elive"><i className="pulse s" />{e.live} live now</span> : <span>{second}</span>}
              </span>
              <StarButton
                on={e.followed}
                name={e.name}
                onToggle={() => changeFollowing((f) => toggleEvent(f, { id: e.id, name: e.name, league: e.league, logo: e.logo, game: e.game.name }))}
              />
            </div>
          );
        })
      ) : (
        <p className="quiet">No big {game ? `${gameLabel(game)} ` : ''}events are running right now.</p>
      )}
      {shown.length < rows.length ? (
        <button className="more" type="button" onClick={() => setAll(true)}>Show all {rows.length} events</button>
      ) : null}
    </section>
  );
}
