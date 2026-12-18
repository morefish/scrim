'use client';

// The event page: what the event is, its stages, and for the chosen stage a standings table or a bracket,
// its matches, and the teams with the lineups they entered.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { LIVE, getJson } from '../lib/fetch-json';
import { followsEvent, starred, toggleEvent, type Following } from '../lib/following';
import { dateSpan, dayHeading, fmtTime } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, gameLabel, liveGame, lost, overlay, regionName } from '../lib/home';
import { byDay, nearNow } from '../lib/match-page';
import { bracketSections, countryName, currentStage, pageOf, prizeText, stageRefresh, waitingFor } from '../lib/page-rules';
import type { BracketMatch, Event, Lineup, Match, Stage, StagePage, StandingRow } from '../lib/types';
import { useEnded } from '../lib/use-ended';
import { changeFollowing, useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { useTitle } from '../lib/use-title';
import { FollowChip, Star } from './Follow';
import { GameMark } from './GameMark';
import { Logo, useWash } from './Logo';
import { MatchLink } from './MatchLink';
import { Back, CARD, COL, CRUMBS, CardHead, DIM, EMPTY, EV, GRID, Liquipedia, MORE, PAGE, PAGE_QUERY, PHEAD, PH_ACTS, PH_FACTS, PH_MAIN, PH_TITLE, PageFrame, Quiet, Waiting, missing, whenText } from './PageParts';
import { GAME_BADGE, cn } from '../lib/utils';
import { DownIcon } from './icons';
import { Roster } from './TeamView';
import { Card } from './ui/card';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from './ui/popover';

const SETTING = { online: 'Online', in_person: 'LAN', mixed: 'Online and LAN' } as const;

/**
 * The facts under an event's name: dates, where, prize. Only what the data has. The tier is not shown (Collin, 2026-12-09),
 * nor the number of teams (Collin, 2026-12-17).
 */
function factsOf(e: Event): string[] {
  const place = e.country ? countryName(e.country) : e.region ? regionName(e.region) : null;
  const prize = prizeText(e.stages.map((s) => s.prizePool).find(Boolean));
  return [
    e.startsAt && e.endsAt ? dateSpan(e.startsAt, e.endsAt) : null,
    [e.setting ? SETTING[e.setting] : null, place].filter(Boolean).join(', ') || null,
    prize ? `${prize} prize pool` : null,
  ].filter((x): x is string => !!x);
}

/* ---------- standings ---------- */

// The match page's table cells (Phase 11). On a phone the columns close up, and the first and last keep the card's edge.
const TH = 'px-5 pb-2 pt-1 text-left text-xs font-medium text-muted-foreground max-md:px-2 max-md:first:pl-4 max-md:last:pr-4';
const TD = 'h-12 border-t border-border/60 px-5 max-md:px-2 max-md:first:pl-4 max-md:last:pr-4';
const C = 'c w-14 pr-0 max-md:w-10';
const R = 'r w-[104px] whitespace-nowrap text-right text-muted-foreground max-md:w-[60px] max-md:last:w-[68px]';

function Standings({ rows, following }: { rows: StandingRow[]; following: Following }) {
  return (
    <table className="stab w-full table-fixed border-collapse text-sm">
      <thead>
        <tr>
          <th scope="col" className={cn(TH, C)}><span className="vh">Place</span></th>
          <th scope="col" className={TH}>Team</th>
          <th scope="col" className={cn(TH, R)}>Matches</th>
          <th scope="col" className={cn(TH, R)}>Games</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.competitor.kind}${r.competitor.id}`} data-team={r.competitor.id}>
            <td className={cn(TD, C, 'num font-semibold text-muted-foreground')}>{r.rank}</td>
            <td className={TD}>
              <span className="st-t flex min-w-0 items-center gap-2">
                <Link className="flex min-w-0 items-center gap-2.5 font-medium decoration-1 underline-offset-4 hover:[&_.nm]:underline [&_.lg]:[--s:24px] [&_.nm]:truncate" href={pageOf(r.competitor)} prefetch={false}><Logo of={r.competitor} /><span className="nm">{r.competitor.name}</span></Link>
                {starred(following, r.competitor) ? <Star /> : null}
              </span>
            </td>
            <td className={cn(TD, R, 'num')}><b className="font-display text-lg font-bold leading-none text-foreground">{r.wins} – {r.losses}</b></td>
            <td className={cn(TD, R, 'num')}>{r.gameWins} – {r.gameLosses}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ---------- bracket ---------- */

// One side in a bracket box: logo, name, score, with a quiet line between the two.
const SIDE = 'bk-s flex h-9 items-center gap-2 px-3 text-sm [&+&]:border-t [&+&]:border-border/60 [&_.lg]:[--s:20px] [&_.nm]:min-w-0 [&_.nm]:flex-1 [&_.nm]:truncate';

function BracketBox({ b, all, now }: { b: BracketMatch & { name: string }; all: BracketMatch[]; now: Date }) {
  const m = b.match;
  // With "Hide scores" on, a bracket still shows who plays whom, as the schedule does. It shows no score and dims nobody.
  const hide = useHideScores();
  const played = !hide && (m.status === 'live' || m.status === 'finished');
  const waits = waitingFor(b, all);
  // A bracket keeps a match that was called off, so the tree stays whole. It says so in place of the old start time.
  const when = m.status === 'live' ? (hide ? '' : `Game ${liveGame(m)}`) : m.status === 'finished' ? (m.forfeit && !hide ? 'Forfeit' : 'Final')
    : m.status === 'canceled' ? 'Canceled' : m.status === 'postponed' ? 'Postponed' : whenText(m, now);
  return (
    <div className="bk-m relative overflow-hidden rounded-lg border border-border bg-muted/30 transition-colors has-[>.mlink:hover]:border-foreground/25" data-match={m.id} data-status={m.status}>
      {/* A match with no team in it yet has nothing to open. */}
      {m.sides.length ? <MatchLink m={m} note={b.label} /> : null}
      <div className="bk-top flex items-center gap-2 whitespace-nowrap px-3 pb-0.5 pt-2 text-xs text-muted-foreground">
        {/* The name the empty slots of later matches use for this one. */}
        {b.name ? <span className="bk-l min-w-0 truncate font-medium text-foreground/80">{b.name}</span> : null}
        <span className={cn('bk-w flex flex-none items-center gap-1.5', b.name && 'ml-auto')}>{m.status === 'live' ? <span className="lv gap-1.5 font-semibold"><i className="pulse s" />Live</span> : null}{when}</span>
      </div>
      {[0, 1].map((i) => {
        const s = m.sides[i];
        return s ? (
          <div className={cn(SIDE, !hide && lost(m, i) ? 'lose font-normal text-muted-foreground' : 'font-medium')} key={i}>
            <Logo of={s.competitor} /><span className="nm">{s.competitor.name}</span>{played ? <b className="num font-display text-base font-bold leading-none">{s.score}</b> : null}
          </div>
        ) : (
          <div className={cn(SIDE, 'wait text-xs text-muted-foreground')} key={i}><Logo of={null} /><span className="nm">{waits[i - m.sides.length] ?? 'To be decided'}</span></div>
        );
      })}
    </div>
  );
}

function Bracket({ bracket, now }: { bracket: BracketMatch[]; now: Date }) {
  const sections = bracketSections(bracket);
  return (
    <div className="bk">
      {sections.map((s) => (
        <div className="bk-sec" data-half={s.title ?? 'all'} data-under={s.under || undefined} key={s.title ?? 'all'}>
          {s.title ? <h3 className="mb-2.5 text-xs font-medium text-muted-foreground">{s.title}</h3> : null}
          <div className="bk-rounds">
            {s.rounds.map((r, i) => {
              // "Best of 3" is said once, above the round, when all of its matches share it.
              const head = (x: typeof r) => {
                const formats = [...new Set(x.matches.map((b) => formatLabel(b.match)))];
                return <div className="bk-rh mb-1 mt-1.5 flex min-h-5 items-baseline justify-between gap-2.5 text-xs text-muted-foreground max-md:min-h-0 max-md:empty:hidden">{x.title ? <h4 className="text-sm font-semibold text-foreground">{x.title}</h4> : null}{formats.length === 1 ? <span>{formats[0]}</span> : null}</div>;
              };
              return (
                <div className="bk-round" key={i}>
                  {/* The line above a round is kept even when empty, so a lone grand final stays level with the columns beside it. */}
                  {head(r)}
                  <div className="bk-col" data-join={r.join ?? undefined}>
                    {r.matches.map((b) => <div className="bk-cell" key={b.match.id}><BracketBox b={b} all={bracket} now={now} /></div>)}
                  </div>
                  {/* The match for third place: at the foot of the final's column. It is played beside the final, not after it. */}
                  {r.below ? (
                    <div className="bk-below" data-below>
                      {head(r.below)}
                      {r.below.matches.map((b) => <BracketBox b={b} all={bracket} now={now} key={b.match.id} />)}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- the matches and the teams of a stage ---------- */

/**
 * One match of the stage's list, on two lines, one team a line, with full names and each team's score (Collin, 2026-12-17).
 * The day is the heading above, so the row starts with the time, or Live.
 */
function DayRow({ x, now }: { x: Match; now: Date }) {
  // With "Hide scores" on, a match that was played reads like one that was not: no score, nobody quieter.
  const hide = useHideScores();
  const live = x.status === 'live';
  const played = !hide && (live || x.status === 'finished');
  return (
    <div className="mrow relative grid grid-cols-[60px_minmax(0,1fr)] items-center gap-x-3 px-5 py-2.5 text-sm max-md:px-4 [&+&]:border-t [&+&]:border-border/60" data-match={x.id}>
      <MatchLink m={x} note={whenText(x, now)} />
      <span className={cn('mlead text-xs', live ? 'lv gap-1.5 font-semibold' : 'text-muted-foreground')}>{live ? <><i className="pulse s" />Live</> : x.startsAt ? fmtTime(x.startsAt) : 'To be set'}</span>
      <span className="grid gap-1.5">
        {([0, 1] as const).map((i) => {
          const side = x.sides[i];
          const quiet = !hide && lost(x, i);
          return (
            <span className={cn('mside flex min-w-0 items-center gap-2.5 font-semibold [&_.lg]:[--s:20px]', quiet && 'lose font-normal text-muted-foreground')} key={i}>
              <Logo of={side?.competitor} />
              <span className="nm min-w-0 flex-1 truncate">{side?.competitor.name ?? 'To be decided'}</span>
              {played ? <span className="num font-display text-base font-bold leading-none">{side?.score ?? 0}</span> : null}
            </span>
          );
        })}
      </span>
    </div>
  );
}

/** The stage's matches nearest to now, ten more at each "Show more", under a heading for each day (Collin, 2026-12-17). */
function StageMatches({ matches, now }: { matches: Match[]; now: Date }) {
  const [limit, setLimit] = useState(8);
  const shown = matches.length <= limit + 1 ? matches : nearNow(matches, now, limit);
  const more = shown.length < matches.length;
  return (
    <Card className={cn(CARD, !more && matches.length < 300 && 'pb-1.5')} data-part="matches">
      <CardHead title="Matches" />
      {matches.length ? byDay(shown).map((d) => (
        <section className="mday" key={d.key} data-day={d.key}>
          <h3 className="border-t border-border/60 px-5 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground max-md:px-4 [.card-h+*>&]:border-t-0 [.card-h+*>&]:pt-1">
            {d.first ? dayHeading(d.first, now) : 'Time to be set'}
          </h3>
          {d.matches.map((x) => <DayRow x={x} now={now} key={x.id} />)}
        </section>
      )) : <Quiet>No matches are listed for this stage yet.</Quiet>}
      {more ? <button className={MORE} type="button" onClick={() => setLimit((n) => n + 10)}>Show more</button> : null}
      {/* The data source is read up to 300 matches a stage. */}
      {!more && matches.length >= 300 ? <p className={cn(MORE, 'still text-muted-foreground/80 hover:bg-transparent hover:text-muted-foreground/80')}>This stage is long. Only its first 300 matches are listed.</p> : null}
    </Card>
  );
}

/**
 * The stage's teams, the first card under the stage tabs (Collin, 2026-12-11). Every team shows, however many there are,
 * and nothing is written under their names (Collin, 2026-12-17). Its name opens the team page; a tap anywhere else on the
 * row opens a small card with the players it entered with, over the page, so nothing moves (Collin, 2026-12-17:
 * "Pop-over card"). A tap outside or Esc closes it.
 */
function Teams({ lineups, following }: { lineups: Lineup[]; following: Following }) {
  if (!lineups.length) return null;
  return (
    <Card className={cn(CARD, 'pb-2')} data-part="teams">
      <CardHead title="Teams" />
      <div className="tgrid grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] max-md:grid-cols-1">
        {lineups.map((l) => {
          const n = l.players.length;
          return (
            <div className="tteam" key={l.team.id} data-team={l.team.id}>
              <Popover>
                <div className="trow relative flex items-center gap-3.5 px-5 py-2.5 max-md:px-4 [&>.lg]:[--s:36px] [&:has(>.mlink[data-popup-open])]:bg-accent/40 [&:has(>.mlink[data-popup-open])_.tchev_svg]:rotate-180">
                  {n ? <PopoverTrigger className="mlink" aria-label={`The players of ${l.team.name}`} /> : null}
                  <Logo of={l.team} />
                  <span className="tinfo min-w-0 flex-1 [&>b]:block [&>b]:truncate [&>b]:font-semibold">
                    <b><Link className="tname relative z-[2] decoration-1 underline-offset-4 hover:underline" href={pageOf(l.team)} prefetch={false}>{l.team.name}</Link>{starred(following, l.team) ? <Star /> : null}</b>
                  </span>
                  {n ? <span className="tchev grid place-items-center text-muted-foreground [&_svg]:transition-transform" aria-hidden="true"><DownIcon /></span> : null}
                </div>
                {n ? (
                  <PopoverContent align="start" sideOffset={6} data-lineup={l.team.id}
                    className="tplayers w-80 max-w-[calc(100vw-24px)] gap-0 overflow-y-auto p-0 max-h-(--available-height)">
                    <div className="flex items-center gap-3 border-b border-border/60 px-4 py-3 [&>.lg]:[--s:28px]">
                      <Logo of={l.team} />
                      <PopoverTitle className="min-w-0 flex-1 truncate font-display text-xl font-bold leading-none">{l.team.name}</PopoverTitle>
                      <Link className="flex-none text-xs font-medium text-muted-foreground hover:text-foreground hover:underline" href={pageOf(l.team)} prefetch={false}>Team page</Link>
                    </div>
                    <div className="pt-2"><Roster players={l.players} all /></div>
                  </PopoverContent>
                ) : null}
              </Popover>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// A stage: its Teams card, then its table and matches or its bracket, under the stage buttons.
const STAGE = 'stage mt-4 grid grid-cols-[minmax(0,1fr)] gap-6 max-md:gap-4';

/** One stage of the event: loaded when its tab is chosen, and again while the stage can still change (see `stageRefresh`). */
function StageBody({ eventId, stage, now, following }: { eventId: number; stage: Stage; now: Date; following: Following }) {
  const liveQ = useQuery(LIVE);
  const hide = useHideScores();
  const live = liveQ.data?.matches;
  const every = stageRefresh(stage, now, (live ?? []).some((m) => m.status === 'live' && m.stage.id === stage.id));
  const q = useQuery({
    queryKey: ['event-stage', eventId, stage.id],
    queryFn: ({ signal }) => getJson<StagePage>(`/api/event/${eventId}/stage/${stage.id}`, signal),
    refetchInterval: (x) => (missing(x.state.error) || every === null ? false : x.state.data ? every : 60_000),
    staleTime: every ?? Infinity,
    refetchOnWindowFocus: (x) => !missing(x.state.error) && every !== null,
    retry: (count, err) => count < 1 && !missing(err),
  });
  const page = q.data;

  // Live scores come from the live list. A match that has just ended is asked for by its number.
  const ended = useEnded(live, page?.matches ?? []);
  const fresh = [...ended, ...(live ?? [])];
  const matches = page?.matches ? overlay(page.matches, fresh) : null;
  const newer = new Map(fresh.map((m) => [m.id, m]));
  const bracket = page?.bracket ? page.bracket.map((b) => ({ ...b, match: newer.get(b.match.id) ?? b.match })) : null;

  // The teams come with the event, so they show at once, above the stage's placeholder: nothing above it moves when the stage loads.
  const teams = <Teams lineups={stage.lineups} following={following} />;

  if (!page) {
    return (
      <div className={STAGE}>
        {teams}
        {q.isError
          ? <div className={EMPTY}><b>This stage is unavailable right now</b>{missing(q.error) ? 'It is no longer part of this event.' : 'The page tries again every minute.'}</div>
          // Its own key, so React makes a new box for the stage instead of reusing this one. Reused, the shimmering
          // placeholder's box counted as moving from the top of its layer to the page (0.3 layout shift, 2026-12-17).
          : <div className="skel h-[420px] rounded-xl" aria-busy="true" key="wait" />}
      </div>
    );
  }

  if (stage.hasBracket) {
    return (
      <div className={STAGE} data-stage={stage.id}>
        {teams}
        <Card className={CARD} data-part="bracket">
          <CardHead title="Bracket" />
          {!bracket ? <Quiet>The bracket is unavailable right now.</Quiet>
            : bracket.length ? <Bracket bracket={bracket} now={now} />
            : <Quiet>The bracket has not been drawn yet.</Quiet>}
        </Card>
      </div>
    );
  }

  return (
    <div className={STAGE} data-stage={stage.id}>
      {teams}
      <div className={cn(GRID, 'mt-0 max-md:mt-0')}>
        <div className={`mcol ${COL}`}>
          <Card className={cn(CARD, 'pb-1.5')} data-part="standings">
            <CardHead title="Standings" />
            {/* A table with its numbers taken out would still give the results away by its order. */}
            {hide ? <Quiet>The standings are hidden while Hide scores is on.</Quiet>
              : !page.standings ? <Quiet>The standings are unavailable right now.</Quiet>
              : page.standings.length ? <Standings rows={page.standings} following={following} />
              : <Quiet>This stage has no standings table yet.</Quiet>}
          </Card>
        </div>
        <aside className={`mrail ${COL}`}>
          {matches ? <StageMatches matches={matches} now={now} /> : <Card className={CARD} data-part="matches"><CardHead title="Matches" /><Quiet>The matches are unavailable right now.</Quiet></Card>}
        </aside>
      </div>
    </div>
  );
}

/* ---------- the page ---------- */

export function EventView({ id }: { id: number }) {
  const clock = useNow();
  const following = useFollowing();
  const liveQ = useQuery(LIVE);
  const q = useQuery({ queryKey: ['event', id], queryFn: ({ signal }) => getJson<{ event: Event }>(`/api/event/${id}`, signal), ...PAGE_QUERY });
  const event = q.data?.event;
  // The stage whose tab was pressed. Until one is, the page shows the stage that is on now.
  const [picked, setPicked] = useState<number | null>(null);
  useTitle(event ? event.name : null);
  const league = event ? { name: event.league, logo: event.logo } : null;
  const wash = useWash(league, league);

  if (!event) return <PageFrame><Waiting error={q.error} what="event" /></PageFrame>;

  // A page is only ever drawn in the browser, after it has loaded, so the visitor's own clock can be read here.
  const now = clock ?? new Date();
  const stage = event.stages.find((s) => s.id === picked) ?? currentStage(event.stages, now);
  const liveIn = (s: Stage) => (liveQ.data?.matches ?? []).some((m) => m.status === 'live' && m.stage.id === s.id);
  const card = { id: event.id, name: event.name, league: event.league, logo: event.logo, game: event.game.name };

  return (
    <PageFrame>
      <div className={PAGE} data-event={event.id}>
        <nav className={CRUMBS} aria-label="Breadcrumb"><Back /><span className={EV}><span className={`tag ${GAME_BADGE}`}><GameMark game={event.game.name} />{gameLabel(event.game.name)}</span><span className={cn(DIM, 'kind')}>Event</span></span></nav>
        <article className={PHEAD} style={wash}>
          <Logo of={league} full />
          <div className={PH_MAIN}>
            <h1 className={PH_TITLE}>{event.name}</h1>
            <p className={PH_FACTS}>{factsOf(event).map((x) => <span key={x}>{x}</span>)}</p>
            <div className={PH_ACTS}>
              <FollowChip on={followsEvent(following, event.id)} name={event.name} onToggle={() => changeFollowing((f) => toggleEvent(f, card))} />
              <Liquipedia game={event.game.slug} name={event.name} />
            </div>
          </div>
        </article>

        {stage ? (
          <>
            <div className="stagebar mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 max-md:mt-4">
              <div className="days inline-flex h-10 max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-border bg-card p-1 text-sm font-medium shadow-none [scrollbar-width:none]" role="group" aria-label="Stage">
                {event.stages.map((s) => (
                  <button className="day inline-flex h-8 flex-none items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-muted-foreground shadow-none hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground aria-pressed:shadow-sm" type="button" key={s.id} aria-pressed={s.id === stage.id} onClick={() => setPicked(s.id)}>
                    {liveIn(s) ? <i className="pulse s" /> : null}{s.name}
                  </button>
                ))}
              </div>
              <span className="note text-sm text-muted-foreground">
                {stage.startsAt && stage.endsAt ? dateSpan(stage.startsAt, stage.endsAt) : null}
              </span>
            </div>
            <StageBody eventId={event.id} stage={stage} now={now} following={following} key={stage.id} />
          </>
        ) : (
          <div className={cn(EMPTY, 'mt-6')}><b>No stages are listed for this event yet</b>Its teams and matches will show here once they are.</div>
        )}
      </div>
    </PageFrame>
  );
}
