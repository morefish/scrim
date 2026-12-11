'use client';

// The team page: when the team plays next, how it has been doing, who is on it, and the events it is in.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { LIVE, getJson } from '../lib/fetch-json';
import { followsTeam, teamCard, toggleTeam } from '../lib/following';
import { dayOrDate, fmtTime, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, gameLabel, liveGame } from '../lib/home';
import { countryName, eventsOf, facing, flagOf, form, roleName, splitMatches, type Who } from '../lib/page-rules';
import type { Competitor, Match, Player, TeamPage } from '../lib/types';
import { useEnded } from '../lib/use-ended';
import { changeFollowing, useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { useTitle } from '../lib/use-title';
import { FollowChip } from './Follow';
import { Flag } from './Flag';
import { GameMark } from './GameMark';
import { Face, Logo, useWash } from './Logo';
import { MatchLink } from './MatchLink';
import { Back, Liquipedia, PAGE_QUERY, PageFrame, SideRow, Waiting } from './PageParts';

/** The last few results as small squares, latest first. */
export function Form({ results, who, now }: { results: Match[]; who: Who; now: Date }) {
  const hide = useHideScores();
  const marks = form(results, who, now);
  if (hide || !marks.length) return null;
  const said = marks.map((x) => (x === 'W' ? 'won' : 'lost')).join(', ');
  return (
    <div className="form" role="img" aria-label={`Last ${marks.length} results, latest first: ${said}`}>
      <span>Last {marks.length}</span>
      {marks.map((x, i) => <i className={x === 'W' ? 'w' : 'l'} key={i}>{x}</i>)}
    </div>
  );
}

/** The match that matters now: the live one, or the next one. `mine` is the side the page is about. */
export function NextCard({ m, mine, now }: { m: Match; mine: Competitor; now: Date }) {
  const f = facing(m, mine);
  const style = useWash(mine, f?.opponent);
  const hide = useHideScores();
  if (!f) return null;
  const live = m.status === 'live';
  return (
    <section className="next wash" style={style} data-part="next" data-match={m.id}>
      <MatchLink m={m} />
      <div className="nx-l">
        <h2>{live ? <span className="livetag"><i className="pulse" />Live now</span> : 'Next match'}</h2>
        <div className="nx-opp"><i>vs</i><Logo of={f.opponent} full /><b>{f.opponent?.name ?? 'To be decided'}</b></div>
        <p>{m.event.name} · {m.stage.name} · {formatLabel(m)}</p>
      </div>
      <div className="nx-r">
        {live ? (
          hide ? <div className="nx-word">Playing now</div> : <><div className="nx-big num">{f.own} – {f.their}</div><p>Game {liveGame(m)}</p></>
        ) : m.startsAt ? (
          <><div className="nx-big num">{fmtTime(m.startsAt)}</div><p>{dayOrDate(m.startsAt, now)} · {until(m.startsAt, now)}</p></>
        ) : (
          <div className="nx-word">Time to be set</div>
        )}
      </div>
    </section>
  );
}

/** A list of coming matches or results, cut to `limit` rows until asked for more. Null means it could not be loaded. */
export function MatchList({ title, note, matches, who, now, limit, part, none }: {
  title: string; note?: string; matches: Match[] | null; who: Who | null; now: Date; limit: number; part: string; none: string;
}) {
  const [all, setAll] = useState(false);
  const shown = matches && !all && matches.length > limit + 1 ? matches.slice(0, limit) : matches ?? [];
  return (
    <section className="card" data-part={part}>
      <header className="card-h"><h2>{title}</h2><span>{note}</span></header>
      {!matches ? <p className="quiet">These matches are unavailable right now.</p>
        : !matches.length ? <p className="quiet">{none}</p>
        : shown.map((m, i) => (
          <Fragment key={m.id}>
            {/* The event is named once, above its run of matches. The order of the list is not changed for it. */}
            {i === 0 || shown[i - 1].event.id !== m.event.id ? (
              <h3 className="sgrp">
                <Logo of={{ name: m.event.league, logo: m.event.logo }} />
                <Link className="nlink" href={`/event/${m.event.id}`} prefetch={false}>{m.event.name}</Link>
              </h3>
            ) : null}
            <SideRow m={m} who={who} now={now} />
          </Fragment>
        ))}
      {matches && shown.length < matches.length ? (
        <button className="more" type="button" onClick={() => setAll(true)}>Show all {matches.length}</button>
      ) : null}
    </section>
  );
}

/**
 * Players in a list, each opening their own page. Role first for games that number their positions.
 * A team's roster leaves out players who are no longer active; an event's lineup (`all`) is everyone the team entered with.
 */
export function Roster({ players, all = false }: { players: Player[]; all?: boolean }) {
  const order = (p: Player) => (p.role && /^\d$/.test(p.role) ? Number(p.role) : 9);
  const list = [...players].filter((p) => all || p.active).sort((a, b) => order(a) - order(b) || a.handle.localeCompare(b.handle));
  return (
    <ul className="roster">
      {list.map((p) => (
        <li key={p.id}>
          <Link href={`/player/${p.id}`} prefetch={false}>
            <Face photo={p.photo} />
            <span className="pn"><b>{p.handle}</b><span><Flag code={p.country} />{[[p.firstName, p.lastName].filter(Boolean).join(' '), flagOf(p.country) ? null : countryName(p.country)].filter(Boolean).join(' · ')}</span></span>
            {p.role ? <span className="prole">{roleName(p.role)}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The events a list of matches belongs to, each opening its page. */
export function EventList({ matches }: { matches: Match[] }) {
  const events = eventsOf(matches);
  if (!events.length) return null;
  return (
    <section className="card" data-part="events">
      <header className="card-h"><h2>Events</h2></header>
      {events.map((e) => (
        <div className="erow" key={e.event.id} data-event={e.event.id}>
          <Link className="mlink" href={`/event/${e.event.id}`} prefetch={false} aria-label={`Open ${e.event.name}`} />
          {/* The game's tile big, the organiser's logo small before the name (Collin, 2026-12-09). */}
          <GameMark game={e.game} />
          <span className="einfo"><b><Logo of={{ name: e.event.league, logo: e.event.logo }} mini />{e.event.name}</b><span>{e.stage}</span></span>
        </div>
      ))}
    </section>
  );
}

export function TeamView({ id }: { id: number }) {
  const clock = useNow();
  const following = useFollowing();
  const liveQ = useQuery(LIVE);
  const q = useQuery({ queryKey: ['team', id], queryFn: ({ signal }) => getJson<TeamPage>(`/api/team/${id}`, signal), ...PAGE_QUERY });
  const page = q.data;

  // The team's own list is loaded every 10 minutes. Live scores come from the live list, which this page already has.
  // A match that has just ended is asked for by its number, so it moves to the results at once.
  const cached = useMemo(() => [...(page?.upcoming ?? []), ...(page?.results ?? [])], [page]);
  const live = liveQ.data?.matches;
  const ended = useEnded(live, cached);
  useTitle(page ? page.team.name : null);
  const wash = useWash(page?.team, page?.team);

  if (!page) return <PageFrame><Waiting error={q.error} what="team" /></PageFrame>;

  // A page is only ever drawn in the browser, after it has loaded, so the visitor's own clock can be read here.
  const now = clock ?? new Date();
  const { team } = page;
  const playing = (live ?? []).filter((m) => facing(m, team));
  const lists = page.upcoming && page.results ? splitMatches([...playing, ...ended, ...cached], now) : null;
  const [next, ...later] = lists?.upcoming ?? [];
  const game = team.game?.name ?? null;
  const facts = [game ? gameLabel(game) : null, countryName(team.country)].filter(Boolean);

  return (
    <PageFrame>
      <div className="wrap mp" data-team={team.id}>
        <nav className="crumbs" aria-label="Breadcrumb"><Back /><span className="ev"><span className="dim kind">Team</span></span></nav>
        <article className="phead wash" style={wash}>
          <Logo of={team} full />
          <div className="ph-main">
            <h1>{team.name}</h1>
            <p className="ph-facts">{facts.map((x) => <span key={x}>{x}</span>)}</p>
            <div className="ph-acts">
              <FollowChip
                on={followsTeam(following, team.id)}
                name={[team.name, game ? gameLabel(game) : ''].filter(Boolean).join(', ')}
                onToggle={() => changeFollowing((f) => toggleTeam(f, teamCard(team, game ?? '')))}
              />
              <Liquipedia game={team.game?.slug} name={team.name} />
            </div>
          </div>
          {lists ? <Form results={lists.results} who={team} now={now} /> : null}
        </article>

        <div className="mgrid">
          <div className="mcol">
            {next ? <NextCard m={next} mine={team} now={now} /> : null}
            {later.length ? <MatchList title="After that" matches={later} who={team} now={now} limit={4} part="upcoming" none="" /> : null}
            <MatchList
              title="Results"
              note="Latest first"
              matches={lists ? lists.results : null}
              who={team}
              now={now}
              limit={10}
              part="results"
              none={lists && !next ? 'No matches are listed for this team.' : 'No results are listed yet.'}
            />
          </div>
          <aside className="mrail">
            <section className="card" data-part="roster">
              <header className="card-h"><h2>Roster</h2><span>{team.players.filter((p) => p.active).length || ''}</span></header>
              {team.players.some((p) => p.active) ? <Roster players={team.players} /> : <p className="quiet">No players are listed for this team.</p>}
            </section>
            {lists ? <EventList matches={[...lists.upcoming, ...lists.results]} /> : null}
          </aside>
        </div>
      </div>
    </PageFrame>
  );
}
