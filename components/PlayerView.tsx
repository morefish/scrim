'use client';

// The player page: who they are, who they play for, what comes next, and the matches they played in.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useMemo } from 'react';
import { LIVE, getJson } from '../lib/fetch-json';
import { followsPlayer, refreshPlayerTeam, togglePlayer } from '../lib/following';
import { gameLabel } from '../lib/home';
import { countryName, facing, flagOf, pageOf, roleName, splitMatches } from '../lib/page-rules';
import type { Competitor, PlayerPage } from '../lib/types';
import { useEnded } from '../lib/use-ended';
import { changeFollowing, useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { useTitle } from '../lib/use-title';
import { Flag } from './Flag';
import { FollowChip } from './Follow';
import { Face, Logo, useWash } from './Logo';
import { Back, Liquipedia, PAGE_QUERY, PageFrame, Waiting } from './PageParts';
import { Form, MatchList, NextCard, Roster } from './TeamView';

export function PlayerView({ id }: { id: number }) {
  const clock = useNow();
  const following = useFollowing();
  const liveQ = useQuery(LIVE);
  const q = useQuery({ queryKey: ['player', id], queryFn: ({ signal }) => getJson<PlayerPage>(`/api/player/${id}`, signal), ...PAGE_QUERY });
  const page = q.data;

  // Live scores come from the live list. A match that has just ended is asked for by its number.
  const cached = useMemo(() => [...(page?.upcoming ?? []), ...(page?.results ?? [])], [page]);
  const live = liveQ.data?.matches;
  const ended = useEnded(live, cached);
  useTitle(page ? page.player.handle : null);
  const wash = useWash(page?.player.team, page?.player.team);

  // A followed player's matches are found through the team saved with them. This page knows their team as of now.
  // It is brought up to date once per load of this page, not each time the list changes:
  // two tabs holding different answers would otherwise write over each other without end.
  const team = page?.player.team ?? null;
  useEffect(() => {
    if (page) changeFollowing((f) => refreshPlayerTeam(f, id, page.player.team ?? null));
  }, [page, id]);

  if (!page) return <PageFrame><Waiting error={q.error} what="player" /></PageFrame>;

  // A page is only ever drawn in the browser, after it has loaded, so the visitor's own clock can be read here.
  const now = clock ?? new Date();
  const { player } = page;
  const game = player.game?.name ?? null;
  // The side this player's matches are listed under: their team, or themselves in a one-on-one game.
  const mine: Competitor = team ?? { kind: 'player', id: player.id, name: player.handle, short: null, logo: player.photo, logoDark: null, country: player.country };
  const playing = (live ?? []).filter((m) => facing(m, mine));
  const upcoming = page.upcoming ? splitMatches([...playing, ...ended, ...page.upcoming], now).upcoming : null;
  // For a player on a team, the list is the matches they played in, as the data source reports them. Nothing is added by guessing.
  const results = page.results ? splitMatches([...(team ? [] : ended), ...page.results], now).results : null;
  const [next, ...later] = upcoming ?? [];
  const realName = [player.firstName, player.lastName].filter(Boolean).join(' ');
  // The country is a flag before the facts, or its name among them when there is no flag for it.
  const facts = [realName, flagOf(player.country) ? null : countryName(player.country), roleName(player.role), game ? gameLabel(game) : null].filter(Boolean);
  const card = { id: player.id, name: player.handle, realName: realName || null, photo: player.photo, game, team: team && { id: team.id, name: team.name } };

  return (
    <PageFrame>
      <div className="wrap mp" data-player={player.id}>
        <nav className="crumbs" aria-label="Breadcrumb"><Back /><span className="ev"><span className="dim kind">Player</span></span></nav>
        <article className="phead wash" style={wash}>
          <Face photo={player.photo} />
          <div className="ph-main">
            <h1>{player.handle}</h1>
            <p className="ph-facts"><Flag code={player.country} />{facts.map((x) => <span key={x}>{x}</span>)}</p>
            <div className="ph-acts">
              {team ? <Link className="chip" href={pageOf(team)} prefetch={false} data-team={team.id}><Logo of={team} />{team.name}</Link> : null}
              <FollowChip
                on={followsPlayer(following, player.id)}
                name={[player.handle, game ? gameLabel(game) : ''].filter(Boolean).join(', ')}
                onToggle={() => changeFollowing((f) => togglePlayer(f, card))}
              />
              <Liquipedia game={player.game?.slug} name={player.handle} />
            </div>
          </div>
          {results ? <Form results={results} who={mine} now={now} /> : null}
        </article>

        <div className="mgrid">
          <div className="mcol">
            {next ? <NextCard m={next} mine={mine} now={now} /> : null}
            {later.length ? <MatchList title="After that" matches={later} who={mine} now={now} limit={4} part="upcoming" none="" /> : null}
            <MatchList
              title="Recent matches"
              note={team ? 'The ones they played in' : 'Latest first'}
              matches={results}
              who={mine}
              now={now}
              limit={10}
              part="results"
              none="No matches are listed for this player."
            />
          </div>
          {team ? (
            <aside className="mrail">
              <section className="card" data-part="team">
                <header className="card-h"><h2>Team</h2><span>{game ? gameLabel(game) : ''}</span></header>
                <div className="erow">
                  <Link className="mlink" href={pageOf(team)} prefetch={false} aria-label={`Open ${team.name}`} />
                  <Logo of={team} />
                  <span className="einfo"><b>{team.name}</b><span>{countryName(team.country) ?? 'Team'}</span></span>
                </div>
                {!page.teammates ? <p className="quiet">Teammates are unavailable right now.</p>
                  : page.teammates.some((p) => p.active) ? <><h3 className="res-h">Teammates</h3><Roster players={page.teammates} /></>
                  : null}
              </section>
            </aside>
          ) : null}
        </div>
      </div>
    </PageFrame>
  );
}
