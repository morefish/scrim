'use client';

// The event page: what the event is, its stages, and for the chosen stage a standings table or a bracket,
// its matches, and the teams with the lineups they entered.

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { LIVE, getJson } from '../lib/fetch-json';
import { followsEvent, starred, toggleEvent, type Following } from '../lib/following';
import { dateSpan } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { formatLabel, gameLabel, liveGame, lost, overlay, regionName } from '../lib/home';
import { nearNow } from '../lib/match-page';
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
import { Mini, leadOf } from './Mini';
import { Back, Liquipedia, PAGE_QUERY, PageFrame, Waiting, missing, whenText } from './PageParts';
import { DownIcon } from './icons';
import { Roster } from './TeamView';

const SETTING = { online: 'Online', in_person: 'LAN', mixed: 'Online and LAN' } as const;

/** The facts under an event's name: dates, where, prize, teams. Only what the data has. The tier is not shown (Collin, 2026-12-09). */
function factsOf(e: Event): string[] {
  const place = e.country ? countryName(e.country) : e.region ? regionName(e.region) : null;
  const prize = prizeText(e.stages.map((s) => s.prizePool).find(Boolean));
  return [
    e.startsAt && e.endsAt ? dateSpan(e.startsAt, e.endsAt) : null,
    [e.setting ? SETTING[e.setting] : null, place].filter(Boolean).join(', ') || null,
    prize ? `${prize} prize pool` : null,
    e.teamCount ? `${e.teamCount} teams` : null,
  ].filter((x): x is string => !!x);
}

/* ---------- standings ---------- */

function Standings({ rows, following }: { rows: StandingRow[]; following: Following }) {
  return (
    <table className="stab">
      <thead>
        <tr>
          <th scope="col" className="c"><span className="vh">Place</span></th>
          <th scope="col">Team</th>
          <th scope="col" className="r">Matches</th>
          <th scope="col" className="r">Games</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={`${r.competitor.kind}${r.competitor.id}`} data-team={r.competitor.id}>
            <td className="c num">{r.rank}</td>
            <td>
              <span className="st-t">
                <Link href={pageOf(r.competitor)} prefetch={false}><Logo of={r.competitor} /><span className="nm">{r.competitor.name}</span></Link>
                {starred(following, r.competitor) ? <Star /> : null}
              </span>
            </td>
            <td className="r num"><b>{r.wins} – {r.losses}</b></td>
            <td className="r num">{r.gameWins} – {r.gameLosses}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ---------- bracket ---------- */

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
    <div className="bk-m" data-match={m.id} data-status={m.status}>
      {/* A match with no team in it yet has nothing to open. */}
      {m.sides.length ? <MatchLink m={m} note={b.label} /> : null}
      <div className="bk-top">
        {/* The name the empty slots of later matches use for this one. */}
        {b.name ? <span className="bk-l">{b.name}</span> : null}
        <span className="bk-w">{m.status === 'live' ? <span className="lv"><i className="pulse s" />Live</span> : null}{when}</span>
      </div>
      {[0, 1].map((i) => {
        const s = m.sides[i];
        return s ? (
          <div className={`bk-s${!hide && lost(m, i) ? ' lose' : ''}`} key={i}>
            <Logo of={s.competitor} /><span className="nm">{s.competitor.name}</span>{played ? <b className="num">{s.score}</b> : null}
          </div>
        ) : (
          <div className="bk-s wait" key={i}><Logo of={null} /><span className="nm">{waits[i - m.sides.length] ?? 'To be decided'}</span></div>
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
          {s.title ? <h3>{s.title}</h3> : null}
          <div className="bk-rounds">
            {s.rounds.map((r, i) => {
              // "Best of 3" is said once, above the round, when all of its matches share it.
              const head = (x: typeof r) => {
                const formats = [...new Set(x.matches.map((b) => formatLabel(b.match)))];
                return <div className="bk-rh">{x.title ? <h4>{x.title}</h4> : null}{formats.length === 1 ? <span>{formats[0]}</span> : null}</div>;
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

function StageMatches({ matches, now }: { matches: Match[]; now: Date }) {
  const [all, setAll] = useState(false);
  const shown = all || matches.length <= 9 ? matches : nearNow(matches, now, 8);
  return (
    <section className="card" data-part="matches">
      <header className="card-h"><h2>Matches</h2><span>{shown.length < matches.length ? `${shown.length} of ${matches.length}, nearest to now` : `${matches.length} ${matches.length === 1 ? 'match' : 'matches'}`}</span></header>
      {matches.length ? shown.map((x) => <Mini x={x} lead={leadOf(x, now)} key={x.id} />) : <p className="quiet">No matches are listed for this stage yet.</p>}
      {shown.length < matches.length ? <button className="more" type="button" onClick={() => setAll(true)}>Show all {matches.length} matches</button> : null}
      {/* The data source is read up to 300 matches a stage. */}
      {all && matches.length >= 300 ? <p className="more still">This stage is long. Only its first 300 matches are listed.</p> : null}
    </section>
  );
}

/**
 * The stage's teams, the first card under the stage tabs (Collin, 2026-12-11). A tap on a team opens the players it
 * entered with, under it; its name opens the team page. All start closed, and several can be open.
 */
function Teams({ lineups, following }: { lineups: Lineup[]; following: Following }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<number[]>([]);
  if (!lineups.length) return null;
  const shown = all || lineups.length <= 9 ? lineups : lineups.slice(0, 8);
  return (
    <section className="card" data-part="teams">
      <header className="card-h"><h2>Teams</h2><span>{lineups.length}, with the lineup each entered</span></header>
      <div className="tgrid">
        {shown.map((l) => {
          const isOpen = open.includes(l.team.id);
          const n = l.players.length;
          const id = `lineup-${l.team.id}`;
          return (
            <div className="tteam" key={l.team.id} data-team={l.team.id}>
              <div className={`trow${isOpen ? ' open' : ''}`}>
                {n ? (
                  <button type="button" className="mlink" aria-expanded={isOpen} aria-controls={isOpen ? id : undefined} aria-label={`${l.team.name}: ${n} ${n === 1 ? 'player' : 'players'}`}
                    onClick={() => setOpen((o) => (o.includes(l.team.id) ? o.filter((x) => x !== l.team.id) : [...o, l.team.id]))} />
                ) : null}
                <Logo of={l.team} />
                <span className="tinfo">
                  <b><Link className="tname" href={pageOf(l.team)} prefetch={false}>{l.team.name}</Link>{starred(following, l.team) ? <Star /> : null}</b>
                  <span>{n ? `${n} ${n === 1 ? 'player' : 'players'}` : 'Lineup not listed'}</span>
                </span>
                {n ? <span className="tchev" aria-hidden="true"><DownIcon /></span> : null}
              </div>
              {isOpen ? <div className="tplayers" id={id}><Roster players={l.players} all /></div> : null}
            </div>
          );
        })}
      </div>
      {shown.length < lineups.length ? <button className="more" type="button" onClick={() => setAll(true)}>Show all {lineups.length} teams</button> : null}
    </section>
  );
}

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
      <div className="stage">
        {teams}
        {q.isError
          ? <div className="empty"><b>This stage is unavailable right now</b>{missing(q.error) ? 'It is no longer part of this event.' : 'The page tries again every minute.'}</div>
          : <div className="skel" style={{ height: 420 }} aria-busy="true" />}
      </div>
    );
  }

  if (stage.hasBracket) {
    return (
      <div className="stage" data-stage={stage.id}>
        {teams}
        <section className="card" data-part="bracket">
          <header className="card-h"><h2>Bracket</h2><span>{bracket ? `${bracket.length} ${bracket.length === 1 ? 'match' : 'matches'}` : ''}</span></header>
          {!bracket ? <p className="quiet">The bracket is unavailable right now.</p>
            : bracket.length ? <Bracket bracket={bracket} now={now} />
            : <p className="quiet">The bracket has not been drawn yet.</p>}
        </section>
      </div>
    );
  }

  return (
    <div className="stage" data-stage={stage.id}>
      {teams}
      <div className="mgrid">
        <div className="mcol">
          <section className="card" data-part="standings">
            <header className="card-h"><h2>Standings</h2><span>{page.standings?.length && !hide ? 'Won – lost' : ''}</span></header>
            {/* A table with its numbers taken out would still give the results away by its order. */}
            {hide ? <p className="quiet">The standings are hidden while Hide scores is on.</p>
              : !page.standings ? <p className="quiet">The standings are unavailable right now.</p>
              : page.standings.length ? <Standings rows={page.standings} following={following} />
              : <p className="quiet">This stage has no standings table yet.</p>}
          </section>
        </div>
        <aside className="mrail">
          {matches ? <StageMatches matches={matches} now={now} /> : <section className="card"><header className="card-h"><h2>Matches</h2></header><p className="quiet">The matches are unavailable right now.</p></section>}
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
      <div className="wrap mp" data-event={event.id}>
        <nav className="crumbs" aria-label="Breadcrumb"><Back /><span className="ev"><span className="tag"><GameMark game={event.game.name} />{gameLabel(event.game.name)}</span><span className="dim kind">Event</span></span></nav>
        <article className="phead wash" style={wash}>
          <Logo of={league} full />
          <div className="ph-main">
            <h1>{event.name}</h1>
            <p className="ph-facts">{factsOf(event).map((x) => <span key={x}>{x}</span>)}</p>
            <div className="ph-acts">
              <FollowChip on={followsEvent(following, event.id)} name={event.name} onToggle={() => changeFollowing((f) => toggleEvent(f, card))} />
              <Liquipedia game={event.game.slug} name={event.name} />
            </div>
          </div>
        </article>

        {stage ? (
          <>
            <div className="stagebar">
              <div className="days" role="group" aria-label="Stage">
                {event.stages.map((s) => (
                  <button className="day" type="button" key={s.id} aria-pressed={s.id === stage.id} onClick={() => setPicked(s.id)}>
                    {liveIn(s) ? <i className="pulse s" /> : null}{s.name}
                  </button>
                ))}
              </div>
              <span className="note">
                {[stage.startsAt && stage.endsAt ? dateSpan(stage.startsAt, stage.endsAt) : null, stage.teamCount ? `${stage.teamCount} teams` : null].filter(Boolean).join(' · ')}
              </span>
            </div>
            <StageBody eventId={event.id} stage={stage} now={now} following={following} key={stage.id} />
          </>
        ) : (
          <div className="empty"><b>No stages are listed for this event yet</b>Its teams and matches will show here once they are.</div>
        )}
      </div>
    </PageFrame>
  );
}
