'use client';

// The team page: when the team plays next, how it has been doing, who is on it, and the events it is in.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo } from 'react';
import { LIVE, getJson } from '../lib/fetch-json';
import { followsTeam, teamCard, toggleTeam } from '../lib/following';
import { dayOrDate, fmtTime, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, gameLabel, liveGame } from '../lib/home';
import { countryName, eventsOf, facing, flagOf, form, roleName, splitMatches, type Who } from '../lib/page-rules';
import type { Competitor, Match, Player, TeamPage } from '../lib/types';
import { useEnded } from '../lib/use-ended';
import { useGrow } from '../lib/use-grow';
import { changeFollowing, useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { useTitle } from '../lib/use-title';
import { FollowChip } from './Follow';
import { Flag } from './Flag';
import { GameMark } from './GameMark';
import { Face, Logo, useWash } from './Logo';
import { MatchLink } from './MatchLink';
import { Back, CARD, CRUMBS, CardHead, DIM, EV, GRID, COL, Liquipedia, PAGE, PAGE_QUERY, PHEAD, PH_ACTS, PH_FACTS, PH_MAIN, PH_TITLE, PageFrame, Quiet, SideRow, WL, Waiting } from './PageParts';
import { Card } from './ui/card';
import { LIVE_BADGE, cn } from '../lib/utils';

/** The last few results as small squares, latest first. */
export function Form({ results, who, now }: { results: Match[]; who: Who; now: Date }) {
  const hide = useHideScores();
  const marks = form(results, who, now);
  if (hide || !marks.length) return null;
  const said = marks.map((x) => (x === 'W' ? 'won' : 'lost')).join(', ');
  return (
    <div className="form flex flex-none items-center gap-1.5" role="img" aria-label={`Last ${marks.length} results, latest first: ${said}`}>
      <span className="mr-1.5 text-xs text-muted-foreground">Last {marks.length}</span>
      {marks.map((x, i) => <i className={WL(x === 'W')} key={i}>{x}</i>)}
    </div>
  );
}

// The next match card's big time or score, as the featured card's, and the word in its place.
const BIG = 'nx-big num whitespace-nowrap font-display text-[64px] font-extrabold leading-[.8] max-md:text-5xl';
const WORD = 'nx-word font-display text-[28px] font-bold leading-tight';

/** The match that matters now: the live one, or the next one. `mine` is the side the page is about. */
export function NextCard({ m, mine, now }: { m: Match; mine: Competitor; now: Date }) {
  const f = facing(m, mine);
  const style = useWash(mine, f?.opponent);
  const hide = useHideScores();
  if (!f) return null;
  const live = m.status === 'live';
  return (
    <section className="next wash flex items-center justify-between gap-6 rounded-2xl px-6 py-5 shadow-sm [--wash:22%] max-md:flex-col max-md:items-start max-md:gap-4 max-md:p-4" style={style} data-part="next" data-match={m.id}>
      <MatchLink m={m} />
      <div className="nx-l min-w-0">
        <h2 className="mb-3.5 font-display text-2xl font-bold leading-none">{live ? <span className={`livetag ${LIVE_BADGE}`}><i className="pulse s" />Live now</span> : 'Next match'}</h2>
        <div className="nx-opp flex min-w-0 items-center gap-3.5 [&>i]:text-sm [&>i]:font-normal [&>i]:not-italic [&>i]:text-muted-foreground [&_.lg]:[--s:52px] max-md:[&_.lg]:[--s:40px]">
          <i>vs</i><Logo of={f.opponent} full /><b className="font-display text-[32px] font-bold leading-[.95] [overflow-wrap:anywhere] max-md:text-[26px]">{f.opponent?.name ?? 'To be decided'}</b>
        </div>
        <p className="mt-3.5 text-sm text-muted-foreground">{m.event.name} · {m.stage.name} · {formatLabel(m)}</p>
      </div>
      <div className="nx-r flex-none text-right max-md:text-left [&_p]:mt-2.5 [&_p]:text-sm [&_p]:font-medium [&_p]:text-muted-foreground">
        {live ? (
          hide ? <div className={WORD}>Playing now</div> : <><div className={BIG}>{f.own} – {f.their}</div><p>Game {liveGame(m)}</p></>
        ) : m.startsAt ? (
          <><div className={BIG}>{fmtTime(m.startsAt)}</div><p>{dayOrDate(m.startsAt, now)} · {until(m.startsAt, now)}</p></>
        ) : (
          <div className={WORD}>Time to be set</div>
        )}
      </div>
    </section>
  );
}

/**
 * A list of coming matches or results. A long one starts with `limit` rows, and more join as its end scrolls near:
 * no "Show all" button (Collin, 2026-12-17). Null means it could not be loaded.
 */
export function MatchList({ title, matches, who, now, limit = Infinity, part, none }: {
  title: string; matches: Match[] | null; who: Who | null; now: Date; limit?: number; part: string; none: string;
}) {
  const [count, end] = useGrow(matches?.length ?? 0, limit);
  const shown = matches ? matches.slice(0, count) : [];
  return (
    <Card className={cn(CARD, 'pb-1.5')} data-part={part}>
      <CardHead title={title} />
      {!matches ? <Quiet>These matches are unavailable right now.</Quiet>
        : !matches.length ? <Quiet>{none}</Quiet>
        : shown.map((m) => <SideRow m={m} who={who} now={now} key={m.id} />)}
      {matches && count < matches.length ? <div className="grow-end" ref={end} aria-hidden="true" /> : null}
    </Card>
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
    <ul className="roster px-2 pb-2 max-md:px-1">
      {list.map((p) => (
        <li key={p.id}>
          <Link className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent/40 focus-visible:-outline-offset-2 [&_.lg]:[--s:40px]" href={`/player/${p.id}`} prefetch={false}>
            <Face photo={p.photo} />
            <span className="pn min-w-0 flex-1 [&>b]:block [&>b]:truncate [&>b]:font-semibold [&>span]:block [&>span]:truncate [&>span]:text-xs [&>span]:text-muted-foreground"><b>{p.handle}</b><span><Flag code={p.country} />{[[p.firstName, p.lastName].filter(Boolean).join(' '), flagOf(p.country) ? null : countryName(p.country)].filter(Boolean).join(' · ')}</span></span>
            {p.role ? <span className="prole flex-none whitespace-nowrap text-xs text-muted-foreground">{roleName(p.role)}</span> : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}

// A row that opens a page, with a big tile or logo and two lines: the home page's Events row.
export const EROW = 'erow relative flex items-center gap-3 px-5 py-2.5 max-md:px-4 [&>.gi]:[--g:36px] [&>.lg]:[--s:36px]';
export const EINFO = 'einfo min-w-0 flex-1 [&>b]:flex [&>b]:items-start [&>b]:gap-2 [&>b]:text-sm [&>b]:font-semibold [&>b]:leading-tight [&_.org]:mr-0 [&_.org]:mt-px [&>span]:mt-0.5 [&>span]:block [&>span]:truncate [&>span]:text-xs [&>span]:text-muted-foreground';

/** The events a list of matches belongs to, each opening its page. */
export function EventList({ matches }: { matches: Match[] }) {
  const events = eventsOf(matches);
  if (!events.length) return null;
  return (
    <Card className={cn(CARD, 'pb-1.5')} data-part="events">
      <CardHead title="Events" />
      {events.map((e) => (
        <div className={EROW} key={e.event.id} data-event={e.event.id}>
          <Link className="mlink" href={`/event/${e.event.id}`} prefetch={false} aria-label={`Open ${e.event.name}`} />
          {/* The game's tile big, the organiser's logo small before the name (Collin, 2026-12-09). */}
          <GameMark game={e.game} />
          <span className={EINFO}><b><Logo of={{ name: e.event.league, logo: e.event.logo }} mini />{e.event.name}</b><span>{e.stage}</span></span>
        </div>
      ))}
    </Card>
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
      <div className={PAGE} data-team={team.id}>
        <nav className={CRUMBS} aria-label="Breadcrumb"><Back /><span className={EV}><span className={cn(DIM, 'kind')}>Team</span></span></nav>
        <article className={PHEAD} style={wash}>
          <Logo of={team} full />
          <div className={PH_MAIN}>
            <h1 className={PH_TITLE}>{team.name}</h1>
            <p className={PH_FACTS}>{facts.map((x) => <span key={x}>{x}</span>)}</p>
            <div className={PH_ACTS}>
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

        <div className={GRID}>
          <div className={`mcol ${COL}`}>
            {next ? <NextCard m={next} mine={team} now={now} /> : null}
            {/* All of them: a list that grew as it scrolled would keep the results below out of reach. */}
            {later.length ? <MatchList title="After that" matches={later} who={team} now={now} part="upcoming" none="" /> : null}
            <MatchList
              title="Results"
              matches={lists ? lists.results : null}
              who={team}
              now={now}
              limit={10}
              part="results"
              none={lists && !next ? 'No matches are listed for this team.' : 'No results are listed yet.'}
            />
          </div>
          <aside className={`mrail ${COL}`}>
            <Card className={CARD} data-part="roster">
              <CardHead title="Roster" />
              {team.players.some((p) => p.active) ? <Roster players={team.players} /> : <Quiet>No players are listed for this team.</Quiet>}
            </Card>
            {lists ? <EventList matches={[...lists.upcoming, ...lists.results]} /> : null}
          </aside>
        </div>
      </div>
    </PageFrame>
  );
}
