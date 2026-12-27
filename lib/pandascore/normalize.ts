// Turns PandaScore responses into our own shapes (lib/types.ts). Pure functions, no network.

import type { BracketMatch, Competitor, Event, EventSummary, Game, Lineup, Match, MatchStatus, Player, PlayerProfile, SeriesGame, Stage, StandingRow, Stream, Team, Tier } from '../types';
import HUES from '../team-hues.json';
import type { RawBracketMatch, RawGame, RawLeague, RawMatch, RawOpponent, RawPlayer, RawSerieFull, RawStanding, RawStream, RawTeam, RawTournament } from './raw';

const HOUR = 3_600_000;
const TIERS: readonly string[] = ['s', 'a', 'b', 'c', 'd'];
const STATUS: Record<string, MatchStatus> = { not_started: 'upcoming', running: 'live', finished: 'finished', canceled: 'canceled', postponed: 'postponed' };
const SETTING: Record<string, Event['setting']> = { online: 'online', offline: 'in_person', 'online/offline': 'mixed' };

const toTier = (t: string | null | undefined): Tier | null => (t && TIERS.includes(t) ? (t as Tier) : null);
const toGame = (g: RawGame): Game => ({ id: g.id, slug: g.slug, name: g.name });

/** Leagues run by ESL: PandaScore has no logo for any of them (checked 2026-12-08), so they get ESL's mark. */
const ESL_RUN = /\bESL\b|^(IEM|Intel Extreme Masters|DreamLeague)\b/;
export const leagueLogo = (l: RawLeague): string | null => l.image_url ?? (ESL_RUN.test(l.name) ? '/logos/esl.svg' : null);

/** Each known team's colour (scripts/team-hues.mjs), sent along with it so the page is painted right at once. */
const SAVED: Record<string, number | null> = HUES;

function teamAsCompetitor(t: RawTeam): Competitor {
  return { kind: 'team', id: t.id, name: t.name, short: t.acronym ?? null, logo: t.image_url ?? null, logoDark: t.dark_mode_image_url ?? null, country: t.location ?? null, ...(t.id in SAVED ? { hue: SAVED[t.id] } : {}) };
}

function toCompetitor(o: RawOpponent): Competitor {
  if (o.type === 'Team') return teamAsCompetitor(o.opponent);
  return { kind: 'player', id: o.opponent.id, name: o.opponent.name, short: null, logo: o.opponent.image_url ?? null, logoDark: null, country: o.opponent.nationality ?? null };
}

/**
 * Every listed stream. The official one first, then English, then the rest.
 * PandaScore marks one stream per match as official. The others are the same event on another site,
 * broadcasts in other languages, and some community streams. The data does not say which is which.
 * A stream whose address is missing, broken, or not a web address is left out, so one bad row cannot break the whole list.
 */
function toStreams(list: RawStream[]): Stream[] {
  const rank = (s: RawStream) => (s.official ? 0 : 4) + (s.language === 'en' ? 0 : 2) + (s.main ? 0 : 1);
  const streams: Stream[] = [];
  for (const s of [...list].sort((a, b) => rank(a) - rank(b))) {
    let address: URL;
    try { address = new URL(s.raw_url); } catch { continue; }
    if (address.protocol !== 'https:' && address.protocol !== 'http:') continue;
    // The same stream listed twice. An address with and without a closing "/" is one stream.
    const bare = (url: string) => url.replace(/\/+$/, '');
    if (streams.some((x) => bare(x.url) === bare(s.raw_url))) continue;
    streams.push({ host: address.hostname.replace(/^www\./, ''), language: s.language, url: s.raw_url, embedUrl: s.embed_url ?? null, official: s.official });
  }
  return streams;
}

const side = (index: number): 0 | 1 | null => (index === 0 || index === 1 ? index : null);

/** "Round 5: NAVI vs XG" is a match of round 5. Most stages name their matches in another way, and then there is no round. */
const roundOf = (name: string | null | undefined): { round?: number } => {
  const n = Number(name?.match(/^round (\d{1,2})(?=\s*:|\s*$)/i)?.[1]);
  return n > 0 ? { round: n } : {};
};

export function toMatch(m: RawMatch): Match {
  const ids = m.opponents.map((o) => o.opponent.id);
  const games: SeriesGame[] = [...m.games]
    .sort((a, b) => a.position - b.position)
    .map((g) => ({
      number: g.position,
      status: g.status === 'finished' ? 'finished' : g.status === 'running' ? 'live' : 'upcoming',
      winner: g.winner?.id == null ? null : side(ids.indexOf(g.winner.id)),
      minutes: g.length ? Math.round(g.length / 60) : null,
      startedAt: g.begin_at ?? null,
    }));
  return {
    id: m.id,
    game: toGame(m.videogame),
    event: { id: m.serie.id, name: `${m.league.name} ${m.serie.full_name}`, league: m.league.name, logo: leagueLogo(m.league) },
    stage: { id: m.tournament.id, name: m.tournament.name },
    ...roundOf(m.name),
    tier: toTier(m.tournament.tier),
    status: STATUS[m.status] ?? 'upcoming',
    format: { type: m.match_type === 'first_to' ? 'first_to' : 'best_of', games: m.number_of_games },
    startsAt: m.begin_at ?? m.scheduled_at ?? null,
    endedAt: m.end_at ?? null,
    sides: m.opponents.map((o) => ({
      competitor: toCompetitor(o),
      score: m.results.find((r) => (r.team_id ?? r.player_id) === o.opponent.id)?.score ?? 0,
    })),
    winner: m.winner_id == null ? null : side(ids.indexOf(m.winner_id)),
    forfeit: m.forfeit ?? false,
    games,
    streams: toStreams(m.streams_list),
  };
}

/**
 * PandaScore keeps some dead rows around. An "upcoming" match that should have started over 12 hours ago,
 * or a "live" match that started over 24 hours ago, is treated as stale and hidden.
 */
export function isStale(m: Match, now: Date): boolean {
  if (!m.startsAt) return false;
  const late = now.getTime() - new Date(m.startsAt).getTime();
  return (m.status === 'upcoming' && late > 12 * HOUR) || (m.status === 'live' && late > 24 * HOUR);
}

export function toPlayer(p: RawPlayer): Player {
  return {
    id: p.id,
    handle: p.name,
    firstName: p.first_name ?? null,
    lastName: p.last_name ?? null,
    country: p.nationality ?? null,
    role: p.role ?? null,
    age: p.age ?? null,
    birthday: p.birthday ?? null,
    photo: p.image_url ?? null,
    active: p.active ?? true,
  };
}

export function toPlayerProfile(p: RawPlayer): PlayerProfile {
  return { ...toPlayer(p), team: p.current_team ? teamAsCompetitor(p.current_team) : null, game: p.current_videogame ? toGame(p.current_videogame) : null };
}

export function toTeam(t: RawTeam): Team {
  return { ...teamAsCompetitor(t), game: t.current_videogame ? toGame(t.current_videogame) : null, players: (t.players ?? []).map(toPlayer) };
}

/**
 * Whole events from PandaScore's "running series" list.
 * A series stays in that list between its stages (a major between its group stage and its playoffs).
 * The "running tournaments" list drops it for those days.
 * Kept: events with a stage that is running, still to come, or ended within the last day.
 * Region and setting come from the stage that is on now, or else the next one.
 */
export function seriesToEvents(series: RawSerieFull[], now: Date): EventSummary[] {
  const t = now.getTime();
  const at = (iso: string | null | undefined) => (iso ? Date.parse(iso) : NaN);
  const events: EventSummary[] = [];
  for (const s of series) {
    const stages = stagesOf(s);
    // A stage with no end date yet counts as open if it is still to come or began within the last two weeks.
    const alive = stages.filter((x) => (x.end_at ? t - at(x.end_at) <= 24 * HOUR : at(x.begin_at) > t - 14 * 24 * HOUR));
    if (!alive.length) continue;
    const current = alive.find((x) => at(x.begin_at) <= t && !(t > at(x.end_at))) ?? alive.find((x) => at(x.begin_at) > t) ?? alive[alive.length - 1];
    events.push(serieToEvent(s, stages, current));
  }
  return events;
}

/** A series' stages in the order they are played. */
const stagesOf = (s: RawSerieFull) => [...s.tournaments].sort((a, b) => (a.begin_at ?? '').localeCompare(b.begin_at ?? '') || a.name.localeCompare(b.name));

/** One event in our shape. `stages` in order (`stagesOf`), and `current`, the stage that gives the region and setting. */
function serieToEvent(s: RawSerieFull, stages: RawSerieFull['tournaments'], current: RawSerieFull['tournaments'][number]): EventSummary {
  const tiers = stages.map((x) => toTier(x.tier)).filter((x): x is Tier => x !== null);
  return {
    id: s.id,
    name: `${s.league.name} ${s.full_name}`,
    league: s.league.name,
    logo: leagueLogo(s.league),
    game: toGame(s.videogame),
    tier: tiers.sort((a, b) => TIERS.indexOf(a) - TIERS.indexOf(b))[0] ?? null,
    startsAt: s.begin_at ?? stages[0].begin_at ?? null,
    endsAt: s.end_at ?? stages[stages.length - 1].end_at ?? null,
    region: current.region ?? null,
    country: current.country ?? null,
    setting: SETTING[current.type ?? ''] ?? null,
    teamCount: 0,
    stages: stages.map((x) => ({ id: x.id, name: x.name, startsAt: x.begin_at ?? null, endsAt: x.end_at ?? null })),
  };
}

/** The players each team entered for one stage. This is the lineup for a match in that stage. */
export function toLineups(t: RawTournament): Lineup[] {
  return (t.expected_roster ?? []).map((r) => ({ team: teamAsCompetitor(r.team), players: r.players.map(toPlayer) }));
}

/**
 * The standings table of a stage. Only rows with a win and loss count are kept:
 * a bracket stage's "standings" are final places with no counts, and are not a table worth showing.
 */
export function toStandings(rows: RawStanding[]): StandingRow[] {
  return rows.flatMap((r) => {
    const competitor = r.team ? teamAsCompetitor(r.team) : r.player ? toCompetitor({ type: 'Player', opponent: r.player }) : null;
    if (!competitor || typeof r.wins !== 'number' || typeof r.losses !== 'number') return [];
    return [{ rank: r.rank, competitor, wins: r.wins, losses: r.losses, gameWins: r.game_wins ?? 0, gameLosses: r.game_losses ?? 0 }];
  });
}

/**
 * The matches of a bracket. A bracket match does not say which game, league, event, or stage it belongs to,
 * so those are taken from the stage it was asked for.
 */
export function toBracket(rows: RawBracketMatch[], stage: RawTournament): BracketMatch[] {
  const ids = new Set(rows.map((r) => r.id));
  return rows.map((r) => ({
    match: toMatch({ ...r, videogame: stage.videogame, league: stage.league, serie: stage.serie, tournament: stage }),
    // "Upper Bracket Semifinal 1: TBD vs TBD" names the match before the colon. "TOR vs GMP" has no name of its own.
    label: r.name.includes(':') ? r.name.slice(0, r.name.indexOf(':')).trim() : '',
    from: (r.previous_matches ?? []).flatMap((p) => (ids.has(p.match_id) && (p.type === 'winner' || p.type === 'loser') ? [{ id: p.match_id, takes: p.type }] : [])),
  }));
}

const earliest = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : a ?? b);
const latest = (a: string | null, b: string | null) => (a && b ? (a > b ? a : b) : a ?? b);

/**
 * Groups PandaScore's "tournaments" (stages) into whole events.
 * A running stage with no end date, or one that ended over a day ago, is stale and skipped.
 * `all` keeps every stage instead. An event page asks for the stages of one event, finished ones included.
 */
export function toEvents(tournaments: RawTournament[], now: Date, all = false): Event[] {
  const events = new Map<number, Event>();
  const teams = new Map<number, Set<number>>();
  for (const t of tournaments) {
    if (!all && (!t.end_at || now.getTime() - new Date(t.end_at).getTime() > 24 * HOUR)) continue;
    const seen = teams.get(t.serie_id) ?? new Set<number>();
    teams.set(t.serie_id, seen);
    for (const team of t.teams ?? []) seen.add(team.id);
    const stage: Stage = {
      id: t.id,
      name: t.name,
      startsAt: t.begin_at ?? null,
      endsAt: t.end_at ?? null,
      teamCount: t.teams?.length ?? 0,
      hasBracket: t.has_bracket ?? false,
      prizePool: t.prizepool ?? null,
      lineups: toLineups(t),
    };
    const tier = toTier(t.tier);
    const e = events.get(t.serie_id);
    if (!e) {
      events.set(t.serie_id, {
        id: t.serie_id,
        name: `${t.league.name} ${t.serie.full_name}`,
        league: t.league.name,
        logo: leagueLogo(t.league),
        game: toGame(t.videogame),
        tier,
        startsAt: stage.startsAt,
        endsAt: stage.endsAt,
        region: t.region ?? null,
        country: t.country ?? null,
        setting: SETTING[t.type ?? ''] ?? null,
        teamCount: 0,
        stages: [stage],
      });
      continue;
    }
    e.stages.push(stage);
    e.startsAt = earliest(e.startsAt, stage.startsAt);
    e.endsAt = latest(e.endsAt, stage.endsAt);
    if (tier && (!e.tier || TIERS.indexOf(tier) < TIERS.indexOf(e.tier))) e.tier = tier;
  }
  for (const e of events.values()) {
    e.teamCount = teams.get(e.id)?.size ?? 0;
    e.stages.sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? '') || a.name.localeCompare(b.name));
  }
  return [...events.values()];
}
