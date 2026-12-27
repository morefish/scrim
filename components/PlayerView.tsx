'use client';

// The player page: who they are, who they play for, the match that matters now, and the matches they played in.

import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LIVE, getJson } from '../lib/fetch-json';
import { followsPlayer, refreshPlayerTeam, togglePlayer } from '../lib/following';
import { gameLabel } from '../lib/home';
import { countryName, facing, flagOf, splitMatches } from '../lib/page-rules';
import type { Competitor, PlayerPage } from '../lib/types';
import { useEnded } from '../lib/use-ended';
import { changeFollowing, useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { useTitle } from '../lib/use-title';
import { Flag } from './Flag';
import { FollowChip } from './Follow';
import { Logo, useTeamColor } from './Logo';
import { pageArrival } from './Motion';
import { PageLink, teamStub } from './PageLink';
import { Back, EventList, Form, HeadMatch, HeadPhoto, Liquipedia, MatchList, PAGE_QUERY, PageFrame, PageHead, Waiting, pagePressed } from './PageParts';

export function PlayerView({ id }: { id: number }) {
  const clock = useNow();
  const following = useFollowing();
  const liveQ = useQuery(LIVE);
  const q = useQuery({ queryKey: ['player', id], queryFn: ({ signal }) => getJson<PlayerPage>(`/api/player/${id}`, signal), ...PAGE_QUERY });
  const page = q.data;
  const href = `/player/${id}`;
  // The row that was pressed knows the player's name, photo and team: the header is drawn from them while the page loads.
  const [stub] = useState(() => pagePressed(href));
  const [moves] = useState(() => pageArrival(href) !== null);
  const head = useRef<HTMLElement>(null);

  // Live scores come from the live list. A match that has just ended is asked for by its number.
  const cached = useMemo(() => [...(page?.upcoming ?? []), ...(page?.results ?? [])], [page]);
  const live = liveQ.data?.matches;
  const ended = useEnded(live, cached);
  useTitle(page ? page.player.handle : null);

  // A followed player's matches are found through the team saved with them. This page knows their team as of now.
  // It is brought up to date once per load of this page, not each time the list changes:
  // two tabs holding different answers would otherwise write over each other without end.
  const early = q.isError ? null : stub;
  const team = page ? page.player.team ?? null : early?.team ?? null;
  const color = useTeamColor(team);
  useEffect(() => {
    if (page) changeFollowing((f) => refreshPlayerTeam(f, id, page.player.team ?? null));
  }, [page, id]);

  const player = page?.player;
  const name = player?.handle ?? early?.name;
  if (!name) return <PageFrame><div className="wrap mp match"><nav aria-label="Breadcrumb"><Back /></nav><Waiting error={q.error} what="player" /></div></PageFrame>;

  // A page is only ever drawn in the browser, after it has loaded, so the visitor's own clock can be read here.
  const now = clock ?? new Date();
  const photo = player ? player.photo : early?.photo ?? null;
  const game = player?.game?.name ?? null;
  // The side this player's matches are listed under: their team, or themselves in a one-on-one game.
  const mine: Competitor = team ?? { kind: 'player', id, name, short: null, logo: photo, logoDark: null, country: player?.country ?? null };
  const playing = (live ?? []).filter((m) => facing(m, mine));
  const upcoming = page?.upcoming ? splitMatches([...playing, ...ended, ...page.upcoming], now).upcoming : null;
  // For a player on a team, the list is the matches they played in, as the data source reports them. Nothing is added by guessing.
  const results = page?.results ? splitMatches([...(team ? [] : ended), ...page.results], now).results : null;
  const [next, ...later] = upcoming ?? [];
  // The last result in the header is told from their side, so it is one they played for the side they are on now.
  const shown = next ?? results?.find((m) => facing(m, mine)) ?? null;
  const realName = [player?.firstName, player?.lastName].filter(Boolean).join(' ');
  // The country is a flag before the name, or its own name when there is no flag for it. No position or game here (Collin, 2026-12-17).
  const facts = [realName, flagOf(player?.country ?? null) ? null : countryName(player?.country ?? null)].filter(Boolean);
  const card = player && { id, name, realName: realName || null, photo, game, team: team && { id: team.id, name: team.name } };

  return (
    <PageFrame>
      <div className="wrap mp match" data-player={id}>
        <nav aria-label="Breadcrumb"><Back /></nav>
        <PageHead
          kind="player" href={href} name={name} color={color} box={head}
          mark={<HeadPhoto name={name} photo={photo} />}
          facts={player ? (
            <>
              {facts.length || flagOf(player.country) ? <span><Flag code={player.country} />{facts.join(', ')}</span> : null}
              {team ? <span className="pteam" data-team={team.id} data-grow><Logo of={team} /><PageLink to={teamStub(team)}><b data-g="name">{team.name}</b></PageLink></span> : null}
            </>
          ) : null}
          foot={player && card ? (
            <>
              {results ? <Form results={results} who={mine} now={now} /> : null}
              <FollowChip
                on={followsPlayer(following, id)}
                name={[name, game ? gameLabel(game) : ''].filter(Boolean).join(', ')}
                onToggle={() => changeFollowing((f) => togglePlayer(f, card))}
              />
              <Liquipedia game={player.game?.slug} name={name} />
            </>
          ) : null}
          match={!page ? undefined : shown ? <HeadMatch m={shown} mine={mine} now={now} key={shown.id} /> : null}
        />

        {page ? (
          <div className="mgrid">
            <div className="mcol">
              {later.length ? <MatchList title="After that" matches={later} who={mine} now={now} part="upcoming" none="" moves={moves} /> : null}
              <MatchList title="Recent matches" matches={results} who={mine} now={now} limit={10} part="results" none="No matches are listed for this player." moves={moves} />
            </div>
            <aside className="mrail">
              <EventList matches={[...(upcoming ?? []), ...(results ?? [])]} moves={moves} />
            </aside>
          </div>
        ) : null}
      </div>
    </PageFrame>
  );
}
