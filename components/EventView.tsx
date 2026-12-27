'use client';

// The event page: what the event is, the match that matters now, its stages, and for the chosen stage a standings table or a
// bracket, and its matches. The table names every team: its row opens the players the team entered with, over the page.

import { useQuery } from '@tanstack/react-query';
import { useRef, useState, type CSSProperties, type FocusEvent, type PointerEvent, type ReactNode } from 'react';
import { LIVE, getJson } from '../lib/fetch-json';
import { followsEvent, starred, toggleEvent, type Following } from '../lib/following';
import { dateSpan, fmtTime } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { liveGame, lost, overlay, regionName } from '../lib/home';
import { bracketRows, countryName, currentStage, daysFor, eventMatch, matchName, olderLabel, pageOf, prizeText, stageDays, stageNote, stageOrder, stageRefresh, stageRounds, waitingFor, type BracketRound, type DayGroup, type RoundMark, type Rounds } from '../lib/page-rules';
import type { BracketMatch, Competitor, Event, Lineup, Match, Side, Stage, StagePage, StandingRow } from '../lib/types';
import { useEnded } from '../lib/use-ended';
import { changeFollowing, useFollowing } from '../lib/use-following';
import { useNow } from '../lib/use-now';
import { useTitle } from '../lib/use-title';
import { cn } from '../lib/utils';
import { Flag } from './Flag';
import { FollowChip, Star } from './Follow';
import { leavePage } from './grow';
import { DownIcon } from './icons';
import { Logo, Portrait, useTeamColor } from './Logo';
import { MatchLink } from './MatchLink';
import { LiveDot } from './MatchRow';
import { Mini } from './Mini';
import { Glide, pageArrival, useGlide } from './Motion';
import { PageLink, playerStub, teamStub } from './PageLink';
import { Back, HeadLogo, HeadMatch, Liquipedia, PAGE_QUERY, PageFrame, PageHead, Part, Quiet, Waiting, missing, pagePressed, whenText } from './PageParts';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from './ui/popover';

const SETTING = { online: 'Online', in_person: 'LAN', mixed: 'Online and LAN' } as const;

/** "Dec 2 to 13". */
const span = (a: string, b: string) => dateSpan(a, b).replace(/\s*–\s*/, ' to ');

/**
 * The facts under an event's name: dates, where, prize. Only what the data has. The tier is not shown (Collin, 2026-12-09),
 * nor the number of teams (Collin, 2026-12-17).
 */
function factsOf(e: Event): string[] {
  const place = e.country ? countryName(e.country) : e.region ? regionName(e.region) : null;
  const prize = prizeText(e.stages.map((s) => s.prizePool).find(Boolean));
  return [
    e.startsAt && e.endsAt ? span(e.startsAt, e.endsAt) : null,
    [e.setting ? SETTING[e.setting] : null, place].filter(Boolean).join(', ') || null,
    prize ? `${prize} prize pool` : null,
  ].filter((x): x is string => !!x);
}

/** One stage of an event: asked for when it is chosen, and again while it can still change (see `stageRefresh`). */
function useStage(eventId: number, stage: Stage | null, now: Date) {
  const liveQ = useQuery(LIVE);
  const live = liveQ.data?.matches;
  const every = stage ? stageRefresh(stage, now, (live ?? []).some((m) => m.status === 'live' && m.stage.id === stage.id)) : null;
  const q = useQuery({
    queryKey: ['event-stage', eventId, stage?.id],
    queryFn: ({ signal }) => getJson<StagePage>(`/api/event/${eventId}/stage/${stage?.id}`, signal),
    enabled: !!stage,
    refetchInterval: (x) => (missing(x.state.error) || every === null ? false : x.state.data ? every : 60_000),
    staleTime: every ?? Infinity,
    refetchOnWindowFocus: (x) => !missing(x.state.error) && every !== null,
    retry: (count, err) => count < 1 && !missing(err),
  });
  const page = q.data;
  // Live scores come from the live list. A match that has just ended is asked for by its number.
  const ended = useEnded(live, page?.matches ?? []);
  const fresh = [...ended, ...(live ?? [])];
  const newer = new Map(fresh.map((m) => [m.id, m]));
  return {
    page,
    error: q.error,
    live,
    matches: page?.matches ? overlay(page.matches, fresh) : null,
    bracket: page?.bracket ? page.bracket.map((b) => ({ ...b, match: newer.get(b.match.id) ?? b.match })) : null,
  };
}

/* ---------- a team and the players it entered with ---------- */

/**
 * What a team's row opens: its players, on its colour, over the page (Collin, 2026-12-17: "Pop-over card"), so nothing moves.
 * A tap outside or Esc closes it. The trigger is laid over the row; the team's name is a link above it.
 */
function LineupCard({ lineup, children }: { lineup: Lineup; children: ReactNode }) {
  const { team, players } = lineup;
  const color = useTeamColor(team);
  const order = (p: { role: string | null }) => (p.role && /^\d$/.test(p.role) ? Number(p.role) : 9);
  const list = [...players].sort((a, b) => order(a) - order(b) || a.handle.localeCompare(b.handle));
  return (
    <Popover>
      <PopoverTrigger className="mlink" aria-label={`The players of ${team.name}`} />
      {children}
      <PopoverContent className="tpop" align="start" sideOffset={4} data-lineup={team.id} style={{ '--team': color } as CSSProperties}>
        <PopoverTitle className="vh">{team.name}</PopoverTitle>
        <ul className="five">
          {list.map((p, i) => {
            const real = [p.firstName, p.lastName].filter(Boolean).join(' ');
            return (
              <li key={p.id} style={{ '--i': i } as CSSProperties}>
                <PageLink className="pf" to={playerStub(p, team)}>
                  <Portrait of={p} />
                  <span className="pt"><b data-g="name">{p.handle}</b>{real || p.country ? <small><Flag code={p.country} /><span>{real}</span></small> : null}</span>
                </PageLink>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

/** The teams of a stage whose table does not name them: a bracket, or a stage with no table yet. */
function Teams({ lineups, following, moves }: { lineups: Lineup[]; following: Following; moves: boolean }) {
  if (!lineups.length) return null;
  const row = (l: Lineup) => (
    <><Logo of={l.team} /><span className="tn"><PageLink to={teamStub(l.team)}><b data-g="name">{l.team.name}</b></PageLink>{starred(following, l.team) ? <Star /> : null}</span></>
  );
  return (
    <Part name="teams" title="Teams" moves={moves}>
      <ul className="teams">
        {lineups.map((l, i) => (
          <li className="trow tm" key={l.team.id} data-team={l.team.id} data-grow style={{ '--i': i } as CSSProperties}>
            {l.players.length ? <LineupCard lineup={l}>{row(l)}<span className="tchev" aria-hidden="true"><DownIcon /></span></LineupCard> : row(l)}
          </li>
        ))}
      </ul>
    </Part>
  );
}

/* ---------- standings ---------- */

const SAID: Record<RoundMark, string> = { won: 'won', lost: 'lost', even: 'drawn', now: 'playing now', next: 'to come', none: 'no match' };

function StandingsRow({ r, i, marks, numbered, lineup, following }: { r: StandingRow; i: number; marks: RoundMark[] | undefined; numbered: boolean; lineup: Lineup | undefined; following: Following }) {
  const color = useTeamColor(r.competitor);
  const cells = (
    <>
      <span className="rk fig">{r.rank}</span>
      <Logo of={r.competitor} />
      <span className="tn"><PageLink to={teamStub(r.competitor)}><b className="nm" data-g="name">{r.competitor.name}</b></PageLink>{starred(following, r.competitor) ? <Star /> : null}</span>
    </>
  );
  return (
    <tr className="sr" data-team={r.competitor.id} data-grow style={{ '--c1': color, '--c2': color, '--i': i } as CSSProperties}>
      <td className="st-t">
        <span className="ro" aria-hidden="true"><b /><b /></span>
        {lineup?.players.length ? <LineupCard lineup={lineup}>{cells}</LineupCard> : cells}
      </td>
      <td className="rd">
        {marks?.length ? <span role="img" aria-label={`${numbered ? 'Round by round' : 'In the order played'}: ${marks.filter((x) => x !== 'none').map((x) => SAID[x]).join(', ')}`}>{marks.map((x, n) => <i className={x} key={n} />)}</span> : null}
      </td>
      <td className="gs fig">{r.gameWins}<i className="dash" aria-hidden="true" /><span className="vh"> – </span>{r.gameLosses}</td>
      <td className="rc fig">{r.wins}<i className="dash" aria-hidden="true" /><span className="vh"> – </span>{r.losses}</td>
      <td className="tchev" aria-hidden="true">{lineup?.players.length ? <DownIcon /> : null}</td>
    </tr>
  );
}

function Standings({ rows, rounds, lineups, following }: { rows: StandingRow[]; rounds: Rounds | null; lineups: Lineup[]; following: Following }) {
  const any = !!rounds && [...rounds.marks.values()].some((r) => r.length);
  return (
    <table className="stab">
      <thead>
        <tr className="sr">
          <th scope="col">Team</th>
          <th scope="col">{any ? rounds.numbered ? 'Rounds' : 'Played' : ''}</th>
          <th scope="col">Games</th>
          <th scope="col">Matches</th>
          <th><span className="vh">Players</span></th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <StandingsRow r={r} i={i} following={following} numbered={!!rounds?.numbered} marks={rounds?.marks.get(pageOf(r.competitor))}
            lineup={r.competitor.kind === 'team' ? lineups.find((l) => l.team.id === r.competitor.id) : undefined} key={`${r.competitor.kind}${r.competitor.id}`} />
        ))}
      </tbody>
    </table>
  );
}

/* ---------- the matches of a stage ---------- */

const Days = ({ groups, now }: { groups: DayGroup[]; now: Date }) => groups.map((d) => (
  <section className="mday" key={d.key} data-day={d.key}>
    <h3>{d.key === 'live' ? <LiveDot still /> : null}{d.title}</h3>
    {d.matches.map((x, i) => <Mini x={x} i={i} bare lead={x.status === 'live' ? 'Live' : x.status === 'finished' ? 'Final' : x.startsAt ? fmtTime(x.startsAt) : 'To be set'} key={x.id} />)}
  </section>
));

/** The stage's matches: what is on, what is next, and behind a button a day at a time what has been. */
function StageMatches({ matches, now }: { matches: Match[]; now: Date }) {
  const [more, setMore] = useState(0);
  const [older, setOlder] = useState(0);
  const { ahead, before } = stageDays(matches, now);
  const shown = ahead.slice(0, daysFor(ahead, 16 + more * 16));
  // A stage that is over opens with its last matches.
  const open = ahead.length ? 0 : daysFor(before, 10);
  const past = before.slice(0, open + older);
  const left = before.slice(past.length);
  return (
    <>
      {matches.length ? null : <Quiet>No matches are listed for this stage yet.</Quiet>}
      <Days groups={shown} now={now} />
      {shown.length < ahead.length ? <button className="more" type="button" onClick={() => setMore((n) => n + 1)}><DownIcon />Later matches</button> : null}
      <Days groups={past} now={now} />
      {left.length ? <button className="more" type="button" onClick={() => setOlder((n) => n + 1)}><DownIcon />{olderLabel(left.slice(0, 1), now)}</button> : null}
      {/* The data source is read up to 300 matches a stage. */}
      {matches.length >= 300 ? <p className="quiet still">This stage is long. Only its first 300 matches are listed.</p> : null}
    </>
  );
}

/* ---------- bracket ---------- */

function BracketSide({ s, m, i, played, waits }: { s: Side | undefined; m: Match; i: number; played: boolean; waits: string }) {
  const color = useTeamColor(s?.competitor);
  if (!s) return <div className="bk-s wait"><span className="nm">{waits}</span></div>;
  const out = played && lost(m, i);
  return (
    <div className={cn('bk-s', out && 'lose')} data-bt={pageOf(s.competitor)} data-grow style={{ '--tc': color } as CSSProperties}>
      <Logo of={s.competitor} />
      <span className="nm"><PageLink to={teamStub(s.competitor)}><b data-g="name">{s.competitor.name}</b></PageLink></span>
      {played ? <b className={cn('fig', m.status === 'finished' && m.winner === i && 'won')}>{s.score}</b> : null}
    </div>
  );
}

function BracketBox({ b, all, title, now }: { b: BracketMatch; all: BracketMatch[]; title: string; now: Date }) {
  const m = b.match;
  // With "Hide scores" on, a bracket still shows who plays whom, as the schedule does. It shows no score and dims nobody.
  const hide = useHideScores();
  const played = !hide && (m.status === 'live' || m.status === 'finished');
  const waits = waitingFor(b, all);
  // A bracket keeps a match that was called off, so the tree stays whole. It says so in place of the old start time.
  const when = m.status === 'live' ? <><LiveDot still />{hide ? 'Live' : `Live, game ${liveGame(m)}`}</> : m.status === 'finished' ? (m.forfeit && !hide ? 'Forfeit' : 'Final')
    : m.status === 'canceled' ? 'Canceled' : m.status === 'postponed' ? 'Postponed' : whenText(m, now).replace(/ (?=\d+:\d\d)/, ', ');
  return (
    <div className="bk-m" data-match={m.id} data-status={m.status}>
      {/* The name the empty slots of later matches use for this one. */}
      <p className="bk-top"><b className="bk-l">{matchName(b.label) || title}</b><span className="bk-w">{when}</span></p>
      <div className="bb">
        {/* A match with no team in it yet has nothing to open. */}
        {m.sides.length ? <MatchLink m={m} note={b.label} /> : null}
        {[0, 1].map((i) => <BracketSide s={m.sides[i]} m={m} i={i} played={played} waits={waits[i - m.sides.length] ?? 'To be decided'} key={i} />)}
      </div>
    </div>
  );
}

/** Under the mouse, or the keyboard, a team's whole way through the bracket lights up: its boxes, and the lines it went along. */
const light = (e: { currentTarget: HTMLElement }, team: string | null) => {
  if (e.currentTarget.dataset.lit === (team ?? '')) return;
  e.currentTarget.dataset.lit = team ?? '';
  for (const el of e.currentTarget.querySelectorAll('[data-bt]')) el.classList.toggle('hot', !!team && (el as HTMLElement).dataset.bt!.split(' ').includes(team));
};
const trace = {
  onPointerMove: (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    // The link laid over a box takes the mouse, so the team is found by the height the mouse is at.
    const sides = [...((e.target as HTMLElement).closest('.bb')?.querySelectorAll<HTMLElement>('.bk-s') ?? [])];
    light(e, sides.find((s) => e.clientY < s.getBoundingClientRect().bottom)?.dataset.bt ?? null);
  },
  onPointerLeave: (e: PointerEvent<HTMLElement>) => light(e, null),
  onFocus: (e: FocusEvent<HTMLElement>) => light(e, (e.target as HTMLElement).closest<HTMLElement>('.bk-s')?.dataset.bt ?? null),
  onBlur: (e: FocusEvent<HTMLElement>) => light(e, null),
};

function Bracket({ bracket, now, moves }: { bracket: BracketMatch[]; now: Date; moves: boolean }) {
  const hide = useHideScores();
  const teams = (list: Side[]) => list.map((s) => pageOf(s.competitor)).join(' ');
  return (
    <div className="bk" data-part="bracket" {...trace}>
      {bracketRows(bracket).map((s) => (
        <Part name={`bracket-${s.title ?? 'all'}`} title={s.title ?? 'Bracket'} moves={moves} key={s.title ?? 'all'}>
          <div className="bk-sec" data-half={s.title ?? 'all'}>
            <div className="bk-rounds" style={{ '--n': s.rounds.length } as CSSProperties}>
              {s.rounds.map((r, i) => {
                const next = s.rounds[i + 1] as BracketRound | undefined;
                return (
                  <div className="bk-round" key={i} style={{ '--i': i } as CSSProperties}>
                    <div className="bk-col" data-join={r.join ?? undefined}>
                      {r.matches.map((b) => {
                        const m = b.match;
                        const winner = !hide && m.status === 'finished' && m.winner !== null ? m.sides[m.winner] : null;
                        return (
                          <div className="bk-cell" key={m.id}>
                            {r.join ? <i className="ln in" data-bt={teams(m.sides)} /> : null}
                            <BracketBox b={b} all={bracket} title={r.title} now={now} />
                            {next?.join ? <i className={`ln out ${next.join}`} data-bt={winner ? teams([winner]) : ''} /> : null}
                          </div>
                        );
                      })}
                    </div>
                    {/* The match for third place: at the foot of the final's column. It is played beside the final, not after it. */}
                    {r.below ? <div className="bk-below" data-below>{r.below.matches.map((b) => <BracketBox b={b} all={bracket} title={r.below?.title ?? ''} now={now} key={b.match.id} />)}</div> : null}
                  </div>
                );
              })}
            </div>
          </div>
        </Part>
      ))}
    </div>
  );
}

/* ---------- a stage ---------- */

function StageBody({ eventId, stage, now, following, moves }: { eventId: number; stage: Stage; now: Date; following: Following; moves: boolean }) {
  const hide = useHideScores();
  const { page, error, matches, bracket } = useStage(eventId, stage, now);
  const teams = <Teams lineups={stage.lineups} following={following} moves={moves} />;

  if (!page) {
    return error
      ? <div className="stage"><div className="empty"><b>This stage is unavailable right now</b>{missing(error) ? 'It is no longer part of this event.' : 'The page tries again every minute.'}</div></div>
      // Rows of dashes where the teams will be. Its own key, so React makes a new box for the stage instead of reusing this one:
      // reused, the placeholder's box counted as moving (0.3 layout shift, 2026-12-17).
      : <div className="skel stskel" aria-busy="true" key="wait" style={{ '--rows': Math.max(6, stage.lineups.length) } as CSSProperties} />;
  }

  if (stage.hasBracket) {
    return (
      <div className="stage" data-stage={stage.id}>
        {bracket?.length ? <Bracket bracket={bracket} now={now} moves={moves} />
          : <Part name="bracket" title="Bracket" moves={moves}><Quiet>{bracket ? 'The bracket has not been drawn yet.' : 'The bracket is unavailable right now.'}</Quiet></Part>}
        {teams}
      </div>
    );
  }

  const table = !hide && page.standings?.length ? page.standings : null;
  return (
    <div className="stage" data-stage={stage.id}>
      <div className="mgrid">
        <div className="mcol">
          <Part name="standings" title="Standings" moves={moves}>
            {table ? <Standings rows={table} rounds={matches ? stageRounds(matches, 7) : null} lineups={stage.lineups} following={following} />
              // A table with its numbers taken out would still give the results away by its order.
              : <Quiet>{hide ? 'The standings are hidden while Hide scores is on.' : page.standings ? 'This stage has no standings table yet.' : 'The standings are unavailable right now.'}</Quiet>}
          </Part>
          {table ? null : teams}
        </div>
        <aside className="mrail">
          <Part name="matches" title="Matches" moves={moves}>
            {matches ? <StageMatches matches={matches} now={now} /> : <Quiet>The matches are unavailable right now.</Quiet>}
          </Part>
        </aside>
      </div>
    </div>
  );
}

/** The stages as blocks under the header, as a match has its games. */
function Stages({ stages, on, live, rounds, now, onPick }: { stages: Stage[]; on: Stage; live: Match[]; rounds: Rounds | null; now: Date; onPick: (id: number) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const glide = useGlide(row, `${on.id}|${stages.length}`, '.gp-at:has([aria-pressed="true"])');
  return (
    <div ref={row} className={cn('strip stg', glide && 'glided')} role="group" aria-label="Stage" data-n={Math.min(stages.length, 5)} style={{ '--n': stages.length === 5 || stages.length === 6 ? 3 : Math.min(stages.length, 4) } as CSSProperties}>
      {stageOrder(stages).map((s, i) => {
        const isLive = live.some((m) => m.status === 'live' && m.stage.id === s.id);
        return (
          <div className="gp-at" key={s.id} style={{ '--i': Math.min(i, 4) } as CSSProperties}>
            <button className="gp" type="button" aria-pressed={s.id === on.id} onClick={() => onPick(s.id)}>
              <span className="g-t"><b>{s.name}</b><small>{s.startsAt && s.endsAt ? span(s.startsAt, s.endsAt) : ''}</small></span>
              <small className="sn">{isLive ? <LiveDot still /> : null}{stageNote(s, s.id === on.id ? rounds : null, isLive, now)}</small>
            </button>
          </div>
        );
      })}
      <Glide at={glide} below={7} />
    </div>
  );
}

/* ---------- the page ---------- */

export function EventView({ id }: { id: number }) {
  const clock = useNow();
  const following = useFollowing();
  const q = useQuery({ queryKey: ['event', id], queryFn: ({ signal }) => getJson<{ event: Event }>(`/api/event/${id}`, signal), ...PAGE_QUERY });
  const event = q.data?.event;
  const href = `/event/${id}`;
  // The row that was pressed knows the event's name and logo: the header is drawn from them while the page loads.
  const [stub] = useState(() => pagePressed(href));
  const [moves] = useState(() => pageArrival(href) !== null);
  const head = useRef<HTMLElement>(null);
  // The stage whose block was pressed. Until one is, the page shows the stage that is on now.
  const [picked, setPicked] = useState<number | null>(null);
  useTitle(event ? event.name : null);

  // A page is only ever drawn in the browser, after it has loaded, so the visitor's own clock can be read here.
  const now = clock ?? new Date();
  const current = event ? currentStage(event.stages, now) ?? null : null;
  const stage = event?.stages.find((s) => s.id === picked) ?? current;
  // The header's match is live, or from the stage that is on now, whichever stage is being looked at.
  const on = useStage(id, current, now);
  const chosen = useStage(id, stage, now);

  const name = event?.name ?? (q.isError ? null : stub?.name);
  const league = event ? { name: event.league, logo: event.logo } : stub?.league ?? null;
  if (!name) return <PageFrame><div className="wrap mp match"><nav aria-label="Breadcrumb"><Back /></nav><Waiting error={q.error} what="event" /></div></PageFrame>;

  const live = (on.live ?? []).filter((m) => m.event.id === id);
  const all: Match[] = [...live, ...(on.matches ?? on.bracket?.map((b) => b.match) ?? [])];
  const shown = eventMatch(all);
  const known = !!event && (!current || !!shown || !!on.page || !!on.error);
  const card = event && { id, name, league: event.league, logo: event.logo, game: event.game.name };

  return (
    <PageFrame>
      <div className="wrap mp match" data-event={id}>
        <nav aria-label="Breadcrumb"><Back onLeave={() => leavePage(href, head.current)} /></nav>
        <PageHead
          kind="event" href={href} name={name} box={head}
          mark={league?.logo ? <HeadLogo of={league} /> : null}
          facts={event ? factsOf(event).map((x) => <span key={x}>{x}</span>) : null}
          foot={event && card ? (
            <>
              <FollowChip on={followsEvent(following, id)} name={name} onToggle={() => changeFollowing((f) => toggleEvent(f, card))} />
              <Liquipedia game={event.game.slug} name={name} />
            </>
          ) : null}
          match={!known ? undefined : shown ? <HeadMatch m={shown} mine={null} now={now} key={shown.id} /> : null}
        />
        {event && stage ? (
          <>
            <Stages stages={event.stages} on={stage} live={live} rounds={chosen.matches ? stageRounds(chosen.matches) : null} now={now} onPick={setPicked} />
            <StageBody eventId={id} stage={stage} now={now} following={following} moves={moves || picked !== null} key={stage.id} />
          </>
        ) : event ? (
          <div className="empty stage"><b>No stages are listed for this event yet</b>Its teams and matches will show here once they are.</div>
        ) : null}
      </div>
    </PageFrame>
  );
}
