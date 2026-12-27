'use client';

// The team page: the match that matters now in the header, what comes after it, how the team has been doing, who is on it,
// and the events it is in.

import { useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { LIVE, getJson } from '../lib/fetch-json';
import { followsTeam, teamCard, toggleTeam } from '../lib/following';
import { gameLabel } from '../lib/home';
import { countryName, facing, splitMatches } from '../lib/page-rules';
import type { TeamPage } from '../lib/types';
import { useEnded } from '../lib/use-ended';
import { changeFollowing, useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { useTitle } from '../lib/use-title';
import { FollowChip } from './Follow';
import { useTeamColor } from './Logo';
import { pageArrival } from './Motion';
import { Back, EventList, Form, HeadLogo, HeadMatch, Liquipedia, MatchList, PAGE_QUERY, PageFrame, PageHead, Part, Quiet, Roster, Waiting, pagePressed } from './PageParts';

export function TeamView({ id }: { id: number }) {
  const clock = useNow();
  const following = useFollowing();
  const liveQ = useQuery(LIVE);
  const q = useQuery({ queryKey: ['team', id], queryFn: ({ signal }) => getJson<TeamPage>(`/api/team/${id}`, signal), ...PAGE_QUERY });
  const page = q.data;
  const href = `/team/${id}`;
  // The row that was pressed knows the team's name and logo: the header is drawn from them while the page loads.
  const [stub] = useState(() => pagePressed(href));
  const [moves] = useState(() => pageArrival(href) !== null);
  const head = useRef<HTMLElement>(null);

  // The team's own list is loaded every 10 minutes. Live scores come from the live list, which this page already has.
  // A match that has just ended is asked for by its number, so it moves to the results at once.
  const cached = useMemo(() => [...(page?.upcoming ?? []), ...(page?.results ?? [])], [page]);
  const live = liveQ.data?.matches;
  const ended = useEnded(live, cached);
  useTitle(page ? page.team.name : null);

  const team = page?.team ?? (q.isError ? null : stub?.team) ?? null;
  const color = useTeamColor(team);
  if (!team) return <PageFrame><div className="wrap mp match"><nav aria-label="Breadcrumb"><Back /></nav><Waiting error={q.error} what="team" /></div></PageFrame>;

  // A page is only ever drawn in the browser, after it has loaded, so the visitor's own clock can be read here.
  const now = clock ?? new Date();
  const playing = (live ?? []).filter((m) => facing(m, team));
  const lists = page?.upcoming && page.results ? splitMatches([...playing, ...ended, ...cached], now) : null;
  const [next, ...later] = lists?.upcoming ?? [];
  // With nothing live and nothing to come, the header shows the last result.
  const shown = next ?? lists?.results[0] ?? null;
  const game = page?.team.game ?? null;
  const facts = [game ? gameLabel(game.name) : null, countryName(team.country)].filter(Boolean);

  return (
    <PageFrame>
      <div className="wrap mp match" data-team={team.id}>
        <nav aria-label="Breadcrumb"><Back /></nav>
        <PageHead
          kind="team" href={href} name={team.name} color={color} box={head}
          mark={<HeadLogo of={team} />}
          facts={facts.map((x) => <span key={x}>{x}</span>)}
          foot={page ? (
            <>
              {lists ? <Form results={lists.results} who={team} now={now} /> : null}
              <FollowChip
                on={followsTeam(following, team.id)}
                name={[team.name, game ? gameLabel(game.name) : ''].filter(Boolean).join(', ')}
                onToggle={() => changeFollowing((f) => toggleTeam(f, teamCard(team, game?.name ?? '')))}
              />
              <Liquipedia game={game?.slug} name={team.name} />
            </>
          ) : null}
          match={!page ? undefined : shown ? <HeadMatch m={shown} mine={team} now={now} key={shown.id} /> : null}
        />

        {page ? (
          <div className="mgrid">
            <div className="mcol">
              {/* All of them: a list that grew as it scrolled would keep the results below out of reach. */}
              {later.length ? <MatchList title="After that" matches={later} who={team} now={now} part="upcoming" none="" moves={moves} /> : null}
              <MatchList
                title="Results" matches={lists ? lists.results : null} who={team} now={now} limit={10} part="results" moves={moves}
                none={lists && !next ? 'No matches are listed for this team.' : 'No results are listed yet.'}
              />
            </div>
            <aside className="mrail">
              <Part name="roster" title="Roster" moves={moves}>
                {page.team.players.some((p) => p.active) ? <Roster players={page.team.players} team={team} /> : <Quiet>No players are listed for this team.</Quiet>}
              </Part>
              {lists ? <EventList matches={[...lists.upcoming, ...lists.results]} moves={moves} /> : null}
            </aside>
          </div>
        ) : null}
      </div>
    </PageFrame>
  );
}
