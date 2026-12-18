'use client';

// "Events" in the side column, one pane (Collin, 2026-12-16: "all on one pane, with different sections ... get rid of the
// finished section"). Ongoing: the bigger events under way, each with its stage. Upcoming: the biggest, starting in the next
// two weeks, each with its start date. Both are asked for with the page. The rules are in lib/home.ts (eventRows,
// upcomingEvents). Phase 11: shadcn's Card and Tailwind, as the approved drawing (docs/design-review/phase-11/home.html).

import Link from 'next/link';
import type { ReactNode } from 'react';
import { NOTHING, followsEvent, toggleEvent, type Following } from '../lib/following';
import { eventRows, eventStage } from '../lib/home';
import type { EventSummary, Match } from '../lib/types';
import { changeFollowing } from '../lib/use-following';
import { StarButton } from './Follow';
import { GameMark } from './GameMark';
import { Logo } from './Logo';
import { enterStyle, useMoved } from './Motion';
import { Card } from './ui/card';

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
}

/** A section's heading and what is under it. The first heading sits closer to the pane's title; the second has a line above it. */
const Section = ({ name, title, first, children }: { name: string; title: string; first: boolean; children: ReactNode }) => (
  <div data-section={name} className={first ? undefined : 'mt-2 border-t border-border/60'}>
    <h3 className={`px-5 pb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground max-md:px-4 ${first ? 'pt-3' : 'pt-4'}`}>{title}</h3>
    {children}
  </div>
);

/** A section's one line when it has no rows. */
const Quiet = ({ children }: { children: ReactNode }) => <p className="quiet px-5 pb-3 pt-1 text-sm text-muted-foreground max-md:px-4">{children}</p>;

export function EventsCard({ events, failed, upcoming, upcomingFailed, live, known, game, now, following = NOTHING }: Props) {
  // After the visitor picks another game, the rows fade up one after another; never on the first load (Phase 9d).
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
      // The game's tile big, the organiser's logo small before the name (Collin, 2026-12-09). The whole row opens the event's page.
      <div className={`erow flex items-center gap-3 px-5 py-2.5 max-md:px-4 [&>.gi]:[--g:36px] ${motion.className ?? ''}`} style={motion.style} key={`${game}-${e.id}`} data-event={e.id}>
        <Link className="mlink" href={`/event/${e.id}`} prefetch={false} aria-label={`Open ${e.name}`} />
        <GameMark game={e.game.name} />
        <div className="min-w-0 flex-1">
          <p className="flex items-start gap-2 text-sm leading-tight [&>.org]:mr-0 [&>.org]:mt-px"><Logo of={{ name: e.league, logo: e.logo }} mini /><b className="line-clamp-2 font-semibold">{e.name}</b></p>
          <p className="eline mt-0.5 text-xs text-muted-foreground">{line}</p>
        </div>
        {/* Draws nothing while following is switched off (lib/use-following.ts). */}
        <StarButton on={followsEvent(following, e.id)} name={e.name} onToggle={() => changeFollowing((f) => toggleEvent(f, { id: e.id, name: e.name, league: e.league, logo: e.logo, game: e.game.name }))} />
      </div>
    );
  };

  return (
    // Level with the featured card while the page has two columns: the Live now title is 32px, with 16px under it.
    <Card className="s-events gap-0 py-0 shadow-sm ring-border min-[1121px]:mt-12">
      <header className="px-5 pb-1 pt-5 max-md:px-4">
        <h2 className="font-display text-2xl font-bold leading-none">Events</h2>
      </header>
      <Section name="ongoing" title="Ongoing" first>
        {/* One placeholder holds both sections (about three rows and two), and Upcoming is drawn only once its list is in:
            nothing already drawn in the pane moves when the lists arrive (step 24). */}
        {!ongoing ? (
          failed ? <Quiet>Unavailable right now.</Quiet> : <div className="eskel h-[325px]" aria-busy="true" />
        ) : ongoing.length ? (
          shown.map((e, i) => row(e, eventStage(e, now as Date), i))
        ) : (
          <Quiet>None on right now.</Quiet>
        )}
      </Section>
      {coming || (upcomingFailed && ongoing) ? (
        <Section name="upcoming" title="Upcoming" first={false}>
          <div className="pb-2">
            {!coming ? (
              <Quiet>Unavailable right now.</Quiet>
            ) : coming.length ? (
              coming.map((e, i) => row(e, day(e.startsAt), shown.length + i))
            ) : (
              <Quiet>None in the next two weeks.</Quiet>
            )}
          </div>
        </Section>
      ) : null}
    </Card>
  );
}
