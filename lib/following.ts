// What a visitor follows: teams, players, events, and games.
// Plain functions only. Saving it in the browser is in lib/use-following.ts.

import type { Competitor, EventCard, Match, PlayerCard, TeamCard } from './types';

export interface Following {
  teams: TeamCard[];
  players: PlayerCard[];
  events: EventCard[];
  /** Game names, as the data source spells them ("Counter-Strike"). */
  games: string[];
}

export const NOTHING: Following = { teams: [], players: [], events: [], games: [] };

type Saved = Record<string, unknown>;
const text = (x: unknown): string | null => (typeof x === 'string' ? x : null);
/**
 * The entries of a saved list that have a usable number and a name.
 * The number must be one our own route accepts, or one bad entry would make it refuse the whole list.
 */
const named = (list: unknown): (Saved & { id: number; name: string })[] =>
  Array.isArray(list) ? list.filter((x) => x && Number.isInteger(x.id) && x.id > 0 && x.id < 1e9 && typeof x.name === 'string') : [];

/**
 * Reads a saved list. Anything missing or damaged is dropped, never thrown.
 * Every field is checked, because the page draws what it finds here: a saved value of the wrong kind must not break the page.
 */
export function parse(saved: string | null): Following {
  if (!saved) return NOTHING;
  try {
    const raw = JSON.parse(saved) as Saved | null;
    return {
      teams: named(raw?.teams).map((t) => ({ id: t.id, name: t.name, short: text(t.short), logo: text(t.logo), logoDark: text(t.logoDark), game: text(t.game) })),
      players: named(raw?.players).map((p) => {
        const [team] = named([p.team]);
        return { id: p.id, name: p.name, realName: text(p.realName), photo: text(p.photo), game: text(p.game), team: team ? { id: team.id, name: team.name } : null };
      }),
      events: named(raw?.events).map((e) => ({ id: e.id, name: e.name, league: text(e.league) ?? e.name, logo: text(e.logo), game: text(e.game) })),
      games: Array.isArray(raw?.games) ? raw.games.filter((g): g is string => typeof g === 'string') : [],
    };
  } catch {
    return NOTHING;
  }
}

/** Adds the item, or removes it when it is already there. */
const flip = <T extends { id: number }>(list: T[], item: T): T[] => (list.some((x) => x.id === item.id) ? list.filter((x) => x.id !== item.id) : [...list, item]);

export const toggleTeam = (f: Following, team: TeamCard): Following => ({ ...f, teams: flip(f.teams, team) });
export const togglePlayer = (f: Following, player: PlayerCard): Following => ({ ...f, players: flip(f.players, player) });
export const toggleEvent = (f: Following, event: EventCard): Following => ({ ...f, events: flip(f.events, event) });
export const toggleGame = (f: Following, game: string): Following => ({ ...f, games: f.games.includes(game) ? f.games.filter((g) => g !== game) : [...f.games, game] });

/**
 * The follow list with a followed player's team brought up to date, as their own page last showed it.
 * A followed player's matches are found through their team, so an old team would show the wrong matches after a transfer.
 * The very same list comes back when the player is not followed, or their team has not changed.
 */
export function refreshPlayerTeam(f: Following, id: number, team: { id: number; name: string } | null): Following {
  const saved = f.players.find((p) => p.id === id);
  if (!saved || (saved.team?.id ?? null) === (team?.id ?? null)) return f;
  return { ...f, players: f.players.map((p) => (p.id === id ? { ...p, team: team && { id: team.id, name: team.name } } : p)) };
}

export const followsTeam = (f: Following, id: number): boolean => f.teams.some((t) => t.id === id);
export const followsPlayer = (f: Following, id: number): boolean => f.players.some((p) => p.id === id);
export const followsEvent = (f: Following, id: number): boolean => f.events.some((e) => e.id === id);
/** True when the visitor picked this game themselves. */
export const followsGame = (f: Following, game: string): boolean => f.games.includes(game);
/** True when the game is one of the visitor's: they picked it, or they follow a team, a player, or an event in it. */
export const likesGame = (f: Following, game: string): boolean =>
  followsGame(f, game) || [...f.teams, ...f.players, ...f.events].some((x) => x.game === game);

/** A team as the follow list keeps it, made from one side of a match. */
export const teamCard = (c: Competitor, game: string): TeamCard => ({ id: c.id, name: c.name, short: c.short, logo: c.logo, logoDark: c.logoDark, game });

/**
 * Every number to look matches up by: followed teams, the teams of followed players,
 * and followed players with no team, who play under their own number (one-on-one games). Sorted.
 * A team and a player can share a number. The rows that use these matches tell them apart by kind.
 */
export function teamIds(f: Following): number[] {
  return [...new Set([...f.teams.map((t) => t.id), ...f.players.map((p) => p.team?.id ?? p.id)])].sort((a, b) => a - b);
}

/** True when this side gets a star: a followed team, or a followed player in a one-on-one game. */
export function starred(f: Following, c: Competitor | null | undefined): boolean {
  if (!c) return false;
  return c.kind === 'team' ? followsTeam(f, c.id) : followsPlayer(f, c.id);
}

/** True when this side is the visitor's: a followed team, a followed player, or the team a followed player is on. */
export const followsSide = (f: Following, c: Competitor): boolean =>
  starred(f, c) || (c.kind === 'team' && f.players.some((p) => p.team?.id === c.id));

/** True when the match has a followed team, a followed player or their team, or belongs to a followed event. */
export function followsMatch(f: Following, m: Match): boolean {
  if (followsEvent(f, m.event.id)) return true;
  return m.sides.some((s) => followsSide(f, s.competitor));
}

/** 0 for a match the visitor follows, 1 for a match in one of their games, 2 for the rest. Lower comes first. */
export const interest = (f: Following, m: Match): number => (followsMatch(f, m) ? 0 : likesGame(f, m.game.name) ? 1 : 2);
