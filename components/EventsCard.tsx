'use client';

// "Events" in the side column, one pane (Collin, 2026-12-16: "all on one pane, with different sections ... get rid of the
// finished section"). Ongoing: the bigger events under way, each with its stage. Upcoming: the biggest, starting in the next
// two weeks, each with its start date. Both are asked for with the page. The rules are in lib/home.ts (eventRows,
// upcomingEvents). Phase 12: a plain list on the page, no card.

import { useState, type CSSProperties, type ReactNode } from 'react';
import { NOTHING, followsEvent, toggleEvent, type Following } from '../lib/following';
import { eventRows, eventStage } from '../lib/home';
import type { EventSummary, Match } from '../lib/types';
import { changeFollowing } from '../lib/use-following';
import { StarButton } from './Follow';
import { GameIcon } from './GameMark';
import { Logo } from './Logo';
import { enterStyle, useMoved } from './Motion';
import { PageLink, eventStub } from './PageLink';

/** "Thu, Dec 18". */
const day = (iso: string | null): string => (iso ? new Date(iso).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }) : '');

interface Props {
  /** The events under way. Undefined while the first load is running. */
  events: EventSummary[] | undefined;
  failed: boolean;
  /** The biggest events starting in the next two weeks. Undefined while it loads. */
  upcoming: EventSummary[] | undefined;
  upcomingFailed: boolean;
  live: Match[];
  /** Live matches, and the followed teams' own next and last matches. An event moves up when the visitor's teams are seen playing in it. */
  known: Match[];
  game: string | null;
  now: Date | null;
  following?: Following;
  /** The page is opening after a full load (`useOpening`). */
  opening?: boolean;
}

/** A section's heading and what is under it. */
const Section = ({ name, title, children }: { name: string; title: string; children: ReactNode }) => (
  <div data-section={name}>
    <h3>{title}</h3>
    {children}
  </div>
);

/** A section's one line when it has no rows. */
const Quiet = ({ children }: { children: ReactNode }) => <p className="quiet">{children}</p>;

export function EventsCard({ events, failed, upcoming, upcomingFailed, live, known, game, now, following = NOTHING, opening = false }: Props) {
  // After the visitor picks another game, the rows fade up one after another (Phase 9d).
  const moved = useMoved(now ? `${game}` : null);

  const ongoing = events && now ? eventRows(events, live, game, following, known) : undefined;
  // Every ongoing event, with no "Show all" (Collin, 2026-12-17).
  const shown = ongoing ?? [];
  // An event that is still under way stays in Ongoing only. Upcoming waits for the list of events under way, so an event never
  // shows there for a moment and then leaves.
  const on = new Set(events?.map((e) => e.id));
  const coming = upcoming && now && (events || failed) ? upcoming.filter((e) => (!game || e.game.name === game) && !on.has(e.id)) : undefined;

  const row = (e: EventSummary, line: string, i: number) => {
    const motion = enterStyle(moved, i);
    return (
      // The game's mark, then the organiser's logo small before the name (Collin, 2026-12-09). The whole row opens the event's page.
      <Slide className={`erow ${motion.className ?? ''}`} i={i} on={opening} key={`${game}-${e.id}`} id={e.id}>
        <PageLink className="mlink" to={eventStub(e)} label={`Open ${e.name}`} />
        <GameIcon game={e.game.name} />
        <div className="et">
          <p><Logo of={{ name: e.league, logo: e.logo }} mini /><b data-g="name">{e.name}</b></p>
          <p className="eline">{line}</p>
        </div>
        {/* Draws nothing while following is switched off (lib/use-following.ts). */}
        <StarButton on={followsEvent(following, e.id)} name={e.name} onToggle={() => changeFollowing((f) => toggleEvent(f, { id: e.id, name: e.name, league: e.league, logo: e.logo, game: e.game.name }))} />
      </Slide>
    );
  };

  return (
    <section className="s-events">
      <h2 className="ttl">Events</h2>
      <Section name="ongoing" title="Ongoing">
        {/* One placeholder holds both sections (about three rows and two), and Upcoming is drawn only once its list is in:
            nothing already drawn in the pane moves when the lists arrive (step 24). */}
        {!ongoing ? (
          failed ? <Quiet>Unavailable right now.</Quiet> : <div className="eskel" aria-busy="true" />
        ) : ongoing.length ? (
          shown.map((e, i) => row(e, eventStage(e, now as Date), i))
        ) : (
          <Quiet>None on right now.</Quiet>
        )}
      </Section>
      {coming || (upcomingFailed && ongoing) ? (
        <Section name="upcoming" title="Upcoming">
          {!coming ? (
            <Quiet>Unavailable right now.</Quiet>
          ) : coming.length ? (
            coming.map((e, i) => row(e, day(e.startsAt), shown.length + i))
          ) : (
            <Quiet>None in the next two weeks.</Quiet>
          )}
        </Section>
      ) : null}
    </section>
  );
}

/** A row that slides in from the left as the page opens. Whether it does is read once, when it is first drawn. */
function Slide({ className, i, on, id, children }: { className: string; i: number; on: boolean; id: number; children: ReactNode }) {
  const [slides] = useState(on);
  return <div className={slides ? `${className} slide` : className} style={{ '--i': i } as CSSProperties} data-event={id} data-to={`/event/${id}`} data-grow>{children}</div>;
}
