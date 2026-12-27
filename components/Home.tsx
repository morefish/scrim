'use client';

// The home page: game tabs, Live now, the schedule, and Events.
// It loads its data from our own /api routes and refreshes on a timer, with no page reload.
// What the visitor follows comes first everywhere.

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useLayoutEffect } from 'react';
import { useView } from '../app/providers';
import { LIVE, getJson } from '../lib/fetch-json';
import { teamIds } from '../lib/following';
import { DAY_OFFSETS, addDays, dayKey, dayRange } from '../lib/format';
import { nextUp, onAir, overlay } from '../lib/home';
import type { EventSummary, Match } from '../lib/types';
import { useEnded } from '../lib/use-ended';
import { useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { EventsCard } from './EventsCard';
import { GameTabs } from './GameTabs';
import { shrinkBack } from './grow';
import { LiveSection } from './LiveSection';
import { Main, useOpening } from './Motion';
import { Schedule } from './Schedule';

export function Home() {
  const now = useNow();
  // The game, the day, and the lower-tiers switch are kept above this page, so they survive a visit to a match page.
  const { game, setGame, day: picked, setDay } = useView(); // a null day means today, and follows midnight
  const following = useFollowing();

  const today = now ? dayKey(now) : null;
  // A picked day that has dropped off the day buttons (the page stayed open past midnight) goes back to today.
  const day = now && picked && DAY_OFFSETS.some((n) => dayKey(addDays(now, n)) === picked) ? picked : today;
  const near = !!now && !!day && [-1, 0, 1].some((n) => dayKey(addDays(now, n)) === day);

  const liveQ = useQuery(LIVE);
  // One day's matches. A day that two parts of the page ask for is fetched once.
  const dayOf = (key: string | null, on = true) => ({
    queryKey: ['matches', key],
    enabled: !!key && on,
    queryFn: ({ signal }: { signal: AbortSignal }) => {
      const { from, to } = dayRange(key as string);
      return getJson<{ matches: Match[] }>(`/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`, signal);
    },
  });
  const dayQ = useQuery({ ...dayOf(day), refetchInterval: near ? 60_000 : 300_000 });
  const eventsQ = useQuery({
    queryKey: ['events'],
    queryFn: ({ signal }) => getJson<{ events: EventSummary[] }>('/api/events', signal),
    refetchInterval: 300_000,
  });
  // Events' Upcoming section, asked for with the page since it became one pane (Phase 11; it was a tab, 2026-12-16).
  // It changes slowly, and the server keeps it an hour.
  const upcomingQ = useQuery({
    queryKey: ['events', 'upcoming'],
    queryFn: ({ signal }) => getJson<{ events: EventSummary[] }>('/api/events?when=upcoming', signal),
    refetchInterval: 1_800_000,
    staleTime: 600_000,
  });

  // The next and last matches of followed teams. The route takes at most 30 teams.
  const teams = teamIds(following).slice(0, 30).join(',');
  const mineQ = useQuery({
    queryKey: ['following', teams],
    enabled: teams !== '',
    queryFn: ({ signal }) => getJson<{ matches: Match[] }>(`/api/following?teams=${teams}`, signal),
    refetchInterval: 300_000,
    placeholderData: keepPreviousData,
  });

  const live = liveQ.data?.matches;

  // A match that has just ended leaves the live list at once. The day's list and the followed teams' list are
  // refreshed less often, and would go on showing it as live. Each such match is asked for by number.
  const ended = useEnded(live, [...(dayQ.data?.matches ?? []), ...(mineQ.data?.matches ?? [])]);

  // The freshest copy of each match wins: live, then a just-ended match's own answer, then the slower lists.
  const fresh = [...ended, ...(live ?? [])];
  const dayMatches = dayQ.data ? overlay(dayQ.data.matches, fresh) : undefined;

  // "Up next" takes the Live now slot when no bigger match is live. It is the next match of today, whichever day the schedule shows.
  // Late in the day none is left, and tomorrow is asked for as well. Only then: it costs calls from the hourly allowance.
  const todayQ = useQuery({ ...dayOf(today), refetchInterval: 60_000 });
  const todayMatches = todayQ.data ? overlay(todayQ.data.matches, fresh) : undefined;
  const nextToday = todayMatches && now ? nextUp(todayMatches, game, now, following) : null;
  const tomorrowQ = useQuery({ ...dayOf(now ? dayKey(addDays(now, 1)) : null, !!todayMatches && !nextToday), refetchInterval: 300_000 });
  // Undefined while it is still being looked for. Null when there is none, or when it could not be loaded.
  const next: Match | null | undefined =
    nextToday ??
    // "Has failed before", not "is failed now": a failed request counts as loading again each time it is retried,
    // and the placeholder would come back every minute.
    (!todayMatches ? (todayQ.errorUpdateCount ? null : undefined)
      : tomorrowQ.data && now ? nextUp(tomorrowQ.data.matches, game, now, following)
      : tomorrowQ.errorUpdateCount ? null : undefined);

  // Live now also shows the stream around a match: from 15 minutes before it starts, and for 10 minutes after it ends (Collin, 2026-12-09).
  // Those matches come from today's list, so Live now waits for it too. A card arriving after the rest would push the page down.
  const around = todayMatches ?? (todayQ.errorUpdateCount ? [] : undefined);
  const onNow = live && around && now ? onAir(live, [...around, ...ended], now, following) : undefined;

  // After a full load the page opens from its centre line, once its matches are in (Phase 12).
  const opening = useOpening(!!onNow && !!dayMatches);

  // Coming back from a match page, its header shrinks into its row here.
  useLayoutEffect(shrinkBack, []);

  // "Your teams" is off the home page for now (Collin, 2026-12-16: "put the Your teams thing to the side for now, I might come back to it later").
  // Its card is kept in components/YourTeams.tsx. To bring it back, put it first in the rail again, with what it was given:
  //   following, matches (every match the page knows about: the followed teams' list, the day's, and `fresh`, one copy each),
  //   state ('ready' with no team followed or once mineQ has its own answer, 'failed', else 'loading'),
  //   suggestions (suggestTeams over the live and today's matches, 4 of them, once those lists have arrived or failed), game, now.
  // The room for its rows is still set before the first paint (app/layout.tsx, lib/use-following.ts).

  return (
    <>
      <GameTabs game={game} onGame={setGame} live={live ?? []} others={dayMatches} />
      <Main>
        {/* Twelve columns, 24px between them: eight for the matches, four for Events (Phase 12). One column at 1120px and under
            (the parts then take the order set in app/globals.css: Live now, the schedule, Events). */}
        <div className={`wrap page home${opening ? ' opening' : ''}`}>
          <div className="home-main">
            <LiveSection live={onNow} failed={liveQ.isError || liveQ.isPaused} updatedAt={liveQ.dataUpdatedAt} game={game} next={next} now={now} following={following} opening={opening} />
            <Schedule now={now} day={day} onDay={setDay} game={game} matches={dayMatches} failed={dayQ.isError} following={following} opening={opening} />
          </div>
          <aside className="rail">
            <EventsCard
              upcoming={upcomingQ.data?.events}
              upcomingFailed={upcomingQ.isError}
              events={eventsQ.data?.events}
              failed={eventsQ.isError} live={live ?? []} known={[...(mineQ.data?.matches ?? []), ...fresh]} game={game} now={now} following={following} opening={opening} />
          </aside>
        </div>
      </Main>
    </>
  );
}
