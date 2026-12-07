'use client';

// "Your teams", at the top of the side column: one line per followed team or player, with the match that matters now.
// With nothing followed yet, and while editing, it offers games and teams to follow.

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { followsGame, toggleEvent, toggleGame, toggleTeam, type Following } from '../lib/following';
import { dayKey, dayOrDate, fmtTime, until } from '../lib/format';
import { useHideScores } from '../lib/hide-scores';
import { GAMES, followRows, gameLabel, type FollowRow } from '../lib/home';
import { pageOf } from '../lib/page-rules';
import type { Match, TeamCard } from '../lib/types';
import { changeFollowing } from '../lib/use-following';
import { FollowChip, StarButton } from './Follow';
import { DownIcon, StarIcon } from './icons';
import { Face, Logo } from './Logo';
import { MatchLink } from './MatchLink';

/** The right-hand side of a row: the score, the start time, or the last result. */
function Stat({ r, now }: { r: FollowRow; now: Date }) {
  const m = r.match;
  const hide = useHideScores();
  if (!m) return null;
  const mine = m.sides[r.me]?.score ?? 0;
  const theirs = m.sides[1 - r.me]?.score ?? 0;
  if (m.status === 'live') {
    return <span className="tstat"><b className="s num">{hide ? 'Playing' : `${mine} – ${theirs}`}</b><span className="lv"><i className="pulse s" />Live</span></span>;
  }
  if (m.status === 'finished') {
    const result = m.winner === null ? '' : m.winner === r.me ? 'W ' : 'L ';
    const at = m.endedAt ?? m.startsAt;
    return <span className="tstat"><b className="s num">{hide ? 'Played' : `${result}${mine} – ${theirs}`}</b>{at ? <span>{dayOrDate(at, now)}</span> : null}</span>;
  }
  if (!m.startsAt) return <span className="tstat"><span>Time to be set</span></span>;
  const today = dayKey(m.startsAt) === dayKey(now);
  return <span className="tstat"><b className="num">{fmtTime(m.startsAt)}</b><span>{today ? until(m.startsAt, now) : dayOrDate(m.startsAt, now)}</span></span>;
}

/** The line under the name: "CS2 · vs Vitality". */
function about(r: FollowRow, state: Props['state']): string {
  // A player with no team (a one-on-one game, or between teams) is named by their game.
  const lead = r.kind === 'player' && r.team ? r.team : r.game ? gameLabel(r.game) : null;
  const unknown = state === 'loading';
  const rest = r.match
    ? `vs ${r.match.sides[1 - r.me]?.competitor.name ?? 'to be decided'}`
    : unknown ? '' : state === 'failed' ? 'Matches are unavailable right now' : 'No match scheduled';
  return [lead, rest].filter(Boolean).join(' · ');
}

/** What the card says to someone who follows no team yet. */
const INTRO = 'Follow a team and its next match is pinned here. Its matches, and then its game, move to the top of the page.';

const unfollow = (r: FollowRow) =>
  changeFollowing((f) => (r.kind === 'team' ? { ...f, teams: f.teams.filter((t) => t.id !== r.id) } : { ...f, players: f.players.filter((p) => p.id !== r.id) }));

interface Props {
  following: Following;
  /** Every match the page knows about: live ones, the chosen day, and the followed teams' own next and last matches. */
  matches: Match[];
  /** Whether the followed teams' own matches have arrived. */
  state: 'loading' | 'failed' | 'ready';
  /** Teams playing today that are not followed yet. Undefined while they are still being looked for. */
  suggestions: TeamCard[] | undefined;
  game: string | null;
  now: Date | null;
}

export function YourTeams({ following, matches, state, suggestions, game, now }: Props) {
  const [editing, setEditing] = useState(false);
  const [all, setAll] = useState(false);
  const [allGames, setAllGames] = useState(false);

  // A row that is followed or unfollowed leaves its list, and the keyboard focus would be left on nothing.
  // After such a tap, focus goes to the row that took its place, or to the one before it, or to the Done button.
  const card = useRef<HTMLElement>(null);
  const moved = useRef<{ list: string; at: number } | null>(null);
  useEffect(() => {
    const was = moved.current;
    if (!was) return;
    moved.current = null;
    const button = (at: number) => card.current?.querySelector<HTMLElement>(`[data-at="${was.list}${at}"] button`);
    (button(was.at) ?? button(was.at - 1) ?? card.current?.querySelector<HTMLElement>('.lnk'))?.focus();
  });

  // The saved list is not known until the page is running in the browser. Until then a new visitor sees the first-visit text, and anyone else an empty space.
  if (!now) {
    return (
      <section className="s-teams card early">
        <header className="card-h"><h2>Your teams</h2></header>
        {/* The first-visit text is drawn at once, where it will stay, so a new visitor is not shown an empty card while the page starts.
            It is the same element as the one further down, so the page does not draw it twice.
            A visitor who follows a team never sees it: <html> is marked before the first paint (app/layout.tsx) and kept
            marked after (lib/use-following.ts), and the styles hide it. */}
        <p className="quiet">{INTRO}</p>
        {/* Only the part still to come is marked as busy. The text above is real, and a screen reader may read it. */}
        <div className="tph" aria-busy="true" />
      </section>
    );
  }

  const none = !following.teams.length && !following.players.length;
  const picking = editing || none;
  const rows = followRows(following, matches, picking ? null : game);
  const shown = all || picking || rows.length <= 7 ? rows : rows.slice(0, 6);
  // The six biggest games, and any game already followed. The rest are one tap away.
  const games = allGames ? GAMES : GAMES.filter((g, i) => i < 6 || followsGame(following, g.name));

  return (
    <section className={`s-teams card${editing ? ' editing' : ''}`} ref={card}>
      <header className="card-h">
        <h2>Your teams</h2>
        {none && !editing ? null : <button className="lnk" type="button" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>}
      </header>

      {none ? <p className="quiet">{INTRO}</p> : null}
      {/* On a narrow screen the list of things to follow stays closed until asked for, so the schedule is not pushed down. */}
      {none && !editing ? <button className="more pickbtn" type="button" onClick={() => setEditing(true)}>Choose teams and games</button> : null}

      {shown.map((r, i) => (
        <div className="trow" key={`${r.kind}${r.id}`} data-follow={`${r.kind}-${r.id}`} data-at={`row${i}`}>
          {/* The row opens its match. While editing, the row is for unfollowing instead. */}
          {r.match && !editing ? <MatchLink m={r.match} /> : null}
          {r.kind === 'player' ? <Face name={r.name} photo={r.logo} /> : <Logo of={r} />}
          {/* The name opens the team's or the player's own page. The rest of the row opens the match. */}
          <span className="tinfo"><b><Link className="nlink" href={pageOf(r)} prefetch={false}>{r.name}</Link></b><span>{about(r, state)}</span></span>
          {editing ? <StarButton on name={r.name} onToggle={() => { moved.current = { list: 'row', at: i }; unfollow(r); }} /> : <Stat r={r} now={now} />}
        </div>
      ))}
      {!picking && !rows.length && game ? <p className="quiet">None of your teams play {gameLabel(game)}.</p> : null}
      {shown.length < rows.length ? (
        <button className="more" type="button" onClick={() => setAll(true)}>Show all {rows.length}</button>
      ) : null}

      {picking ? (
        <div className="pick">
          {following.events.length ? <h3 className="res-h">Events you follow</h3> : null}
          {following.events.map((e, i) => (
            <div className="trow" key={e.id} data-at={`event${i}`}>
              <Logo of={{ name: e.league, logo: e.logo }} />
              <span className="tinfo"><b><Link className="nlink" href={`/event/${e.id}`} prefetch={false}>{e.name}</Link></b><span>{e.game ? gameLabel(e.game) : 'Event'}</span></span>
              <StarButton on name={e.name} onToggle={() => { moved.current = { list: 'event', at: i }; changeFollowing((f) => toggleEvent(f, e)); }} />
            </div>
          ))}

          <h3 className="res-h">Put these games first</h3>
          <div className="chips">
            {games.map((g) => {
              const on = followsGame(following, g.name);
              return (
                <button className={`chip${on ? ' on' : ''}`} type="button" key={g.name} aria-pressed={on} aria-label={`Follow ${g.label}`} onClick={() => changeFollowing((f) => toggleGame(f, g.name))}>
                  <StarIcon on={on} />{g.label}
                </button>
              );
            })}
            {games.length < GAMES.length ? <button className="chip" type="button" onClick={() => setAllGames(true)}>More games<DownIcon /></button> : null}
          </div>

          {/* Most of the day four teams are suggested. Their room is held while they are looked for, so Big events is not pushed down. */}
          {suggestions ? null : <div className="tps" aria-busy="true" />}
          {suggestions?.length ? <h3 className="res-h">Playing today</h3> : null}
          {suggestions?.map((t, i) => (
            <div className="trow" key={t.id} data-suggest={t.id} data-at={`pick${i}`}>
              <Logo of={t} />
              <span className="tinfo"><b><Link className="nlink" href={`/team/${t.id}`} prefetch={false}>{t.name}</Link></b><span>{t.game ? gameLabel(t.game) : 'Team'}</span></span>
              {/* Following from here keeps the list open, so several teams can be picked in a row. */}
              <FollowChip on={false} name={t.name} onToggle={() => { moved.current = { list: 'pick', at: i }; setEditing(true); changeFollowing((f) => toggleTeam(f, t)); }} />
            </div>
          ))}

          <p className="quiet hint">Looking for another team, a player, or an event? Search for it at the top of the page.</p>
        </div>
      ) : null}
    </section>
  );
}
