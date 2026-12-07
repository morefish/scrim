// Search for teams, players, and events.
// PandaScore finds names that contain the text. It has no idea which result is the famous one,
// so the ranking here is ours: the closest name first, then teams that have players, then the most recently changed.

import { remember } from './cache';
import { GAMES } from './home';
import { fetchRunningSeries, fetchSearch, fetchTeamsNamed, fetchUpcomingSeries } from './pandascore/client';
import { seriesToEvents } from './pandascore/normalize';
import type { RawPlayer, RawTeam } from './pandascore/raw';
import type { EventCard, EventSummary, PlayerCard, SearchResults, TeamCard, Tier } from './types';

/** Tidies what was typed: lower case, single spaces. Null when it is too short or too long to search for. */
export function cleanQuery(text: string): string | null {
  const q = text.toLowerCase().replace(/\s+/g, ' ').trim();
  return q.length >= 2 && q.length <= 40 ? q : null;
}

/** "Team Spirit" and "Spirit" are the same name to someone typing "spirit". */
const core = (name: string): string => name.toLowerCase().replace(/^(team|the) | (esports?|e-sports|gaming|team|club)$/g, '').trim();

/**
 * What to look for in team names. PandaScore calls the same club "Team Spirit" in one game and "Spirit" in another,
 * so "team spirit" looks for "spirit" and finds both.
 */
export function teamQuery(q: string): string {
  const bare = core(q);
  return bare.length >= 2 ? bare : q;
}

/** The games in the tabs, in tab order. Used to settle ties: a club's team in a bigger game comes first. */
const gameRank = (name: string | null | undefined): number => {
  const i = GAMES.findIndex((g) => g.name === name);
  return i < 0 ? GAMES.length : i;
};

/** Letters and digits only, lower case. PandaScore writes one club's short name as "NAVI", "Navi" and "Na`Vi". */
const plain = (text: string | null | undefined): string => (text ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * The club a short name stands for: "navi" gives "Natus Vincere". Null when there is none,
 * or when the club's name has the text in it, so the search by name found its teams already.
 * A club has one team per game and their short names are not always spelled alike, so the full name finds the rest.
 */
export function clubName(teams: RawTeam[], q: string): string | null {
  const counts = new Map<string, number>();
  for (const t of teams) if (plain(t.acronym) === plain(q)) counts.set(t.name, (counts.get(t.name) ?? 0) + 1);
  const name = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  return name && !name.toLowerCase().includes(q) ? name : null;
}

/** 0: the name is what was typed. 1: the name starts with it. 2: a word in the name starts with it. 3: it is somewhere inside. */
function closeness(name: string, short: string | null | undefined, q: string): number {
  const n = name.toLowerCase();
  if (n === q || core(name) === q || (short && plain(short) === plain(q))) return 0;
  if (n.startsWith(q) || core(name).startsWith(q)) return 1;
  if (n.split(/[\s.\-_]+/).some((word) => word.startsWith(q))) return 2;
  return 3;
}

const newest = (a: { modified_at?: string | null; id: number }, b: { modified_at?: string | null; id: number }): number =>
  (b.modified_at ?? '').localeCompare(a.modified_at ?? '') || a.id - b.id;

/** `q` is what was looked for in team names: see teamQuery. */
export function rankTeams(teams: RawTeam[], q: string, limit = 8): TeamCard[] {
  const key = (t: RawTeam) => closeness(t.name, t.acronym, q) * 2 + (t.players?.length ? 0 : 1);
  return [...teams]
    .sort((a, b) => key(a) - key(b) || gameRank(a.current_videogame?.name) - gameRank(b.current_videogame?.name) || newest(a, b))
    .slice(0, limit)
    .map((t) => ({ id: t.id, name: t.name, short: t.acronym ?? null, logo: t.image_url ?? null, logoDark: t.dark_mode_image_url ?? null, game: t.current_videogame?.name ?? null }));
}

export function rankPlayers(players: RawPlayer[], q: string, limit = 6): PlayerCard[] {
  const key = (p: RawPlayer) => closeness(p.name, null, q) * 4 + (p.current_team ? 0 : 2) + (p.image_url ? 0 : 1);
  return [...players]
    .sort((a, b) => key(a) - key(b) || newest(a, b))
    .slice(0, limit)
    .map((p) => ({
      id: p.id,
      name: p.name,
      realName: [p.first_name, p.last_name].map((x) => x?.trim()).filter(Boolean).join(' ') || null,
      photo: p.image_url ?? null,
      game: p.current_videogame?.name ?? null,
      team: p.current_team ? { id: p.current_team.id, name: p.current_team.name } : null,
    }));
}

const TIERS = 'sabcd';
const tierRank = (t: Tier | null): number => (t ? TIERS.indexOf(t) : 9);

/** Events whose name has every word that was typed. Bigger events first. */
export function findEvents(events: EventSummary[], q: string, limit = 5): EventCard[] {
  const words = q.split(' ');
  const seen = new Set<number>();
  return events
    .filter((e) => !seen.has(e.id) && seen.add(e.id) && words.every((w) => e.name.toLowerCase().includes(w)))
    .sort((a, b) => tierRank(a.tier) - tierRank(b.tier) || (a.startsAt ?? '').localeCompare(b.startsAt ?? '') || a.id - b.id)
    .slice(0, limit)
    .map((e) => ({ id: e.id, name: e.name, league: e.league, logo: e.logo, game: e.game.name }));
}

/**
 * Null when the text is too short or too long.
 * Teams and players cost two to four PandaScore calls, so each search is kept for a day.
 * Events cost nothing extra: they come from the lists of running and coming events the site already holds.
 */
export async function search(text: string, now: Date = new Date()): Promise<SearchResults | null> {
  const q = cleanQuery(text);
  if (!q) return null;
  const teamQ = teamQuery(q);
  const [found, running, coming] = await Promise.all([
    remember(`search:${q}`, 86_400, async () => {
      const raw = await fetchSearch(q, teamQ);
      const club = clubName(raw.teams, teamQ);
      // One more call when a short name was typed. If it fails, the whole search fails and is tried again soon.
      // Keeping half an answer for a day would be worse.
      const rest = club ? await fetchTeamsNamed(club) : [];
      const teams = new Map([...raw.teams, ...rest].map((t) => [t.id, t]));
      return { teams: rankTeams([...teams.values()], teamQ), players: rankPlayers(raw.players, q) };
    }),
    fetchRunningSeries().catch(() => []),
    fetchUpcomingSeries().catch(() => []),
  ]);
  return { ...found, events: findEvents(seriesToEvents([...running, ...coming], now), q) };
}
