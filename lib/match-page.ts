// The match page's rules, worked out from plain match data. No React, no network.

import { dayKey } from './format';
import { hostName, languageName, seriesLength, streamOn } from './home';
import type { GameDetails, Lineup, Match, MatchDetails, Stream } from './types';

/** A match number from a page address. Null unless it is a whole number of 1 to 9 digits. */
export function parseMatchId(text: string | null | undefined): number | null {
  return text && /^[1-9]\d{0,8}$/.test(text) ? Number(text) : null;
}

/**
 * The address of a stream's player, for showing it inside our page. Null when the stream can only be opened on its own site.
 * Only the three players we have checked are allowed: Twitch, YouTube, and Kick.
 * The address comes from the data source, so it is not trusted: it is taken apart, checked, and built again from its parts.
 * `pageHost` is our own host name. Twitch refuses to play unless it is told which site it is shown on.
 */
export function playerAddress(s: Stream, pageHost: string): string | null {
  if (!s.embedUrl) return null;
  let address: URL;
  try { address = new URL(s.embedUrl); } catch { return null; }
  if (address.protocol !== 'https:') return null;
  if (address.hostname === 'player.twitch.tv') {
    const channel = address.searchParams.get('channel') ?? '';
    return /^\w{1,40}$/.test(channel) ? `https://player.twitch.tv/?channel=${channel}&parent=${encodeURIComponent(pageHost)}&autoplay=true` : null;
  }
  if (address.hostname === 'www.youtube.com') {
    // A video number is 11 characters. "live_stream" and "videoseries" are 11 too, but they are other kinds of player
    // that need more than we pass on, and would show a dead player.
    const video = address.pathname.match(/^\/embed\/([\w-]{11})$/)?.[1];
    return video && video !== 'live_stream' && video !== 'videoseries' ? `https://www.youtube.com/embed/${video}?autoplay=1` : null;
  }
  if (address.hostname === 'player.kick.com') {
    const channel = address.pathname.match(/^\/([\w-]{1,40})$/)?.[1];
    return channel ? `https://player.kick.com/${channel}?autoplay=true` : null;
  }
  return null;
}

/**
 * True when this stream can be played inside the page for this match right now.
 * Live: any stream with one of the three players.
 * Finished: only YouTube, where the address is the recording. A Twitch or Kick address is the channel,
 * which is showing something else by then.
 * Not started: nothing yet. The page offers the links, and the player appears when the match goes live.
 * Around the match, while `now` is given (Collin, 2026-12-09): any stream from 15 minutes before the start, for the lead-up,
 * and for 10 minutes after the end, for the wrap-up (`streamOn`).
 */
export function playsHere(m: Match, s: Stream, now: Date | null = null): boolean {
  if (playerAddress(s, 'localhost') === null) return false;
  return m.status === 'live' || (!!now && streamOn(m, now)) || (m.status === 'finished' && s.host === 'youtube.com');
}

/** "pre" from 15 minutes before a match starts, "post" for 10 minutes after it ends, else null. Live is neither. */
export function aroundMatch(m: Match, now: Date | null): 'pre' | 'post' | null {
  if (!now || m.status === 'live' || !streamOn(m, now)) return null;
  return m.status === 'upcoming' ? 'pre' : 'post';
}

/** The channel a Twitch or Kick stream is on, read from its address. Null for other sites. */
function channelOf(s: Stream): string | null {
  if (s.host !== 'twitch.tv' && s.host !== 'kick.com') return null;
  try { return new URL(s.url).pathname.split('/').filter(Boolean)[0] ?? null; } catch { return null; }
}

/**
 * The words on each stream's button, in the order of the list: "Twitch · English".
 * An event can run several streams on one site in one language. Those would all read the same,
 * so each also gets its channel, or a number where the address has no channel name:
 * "Twitch · English · esl_dota2", "YouTube · English · 2".
 */
export function streamNames(streams: Stream[]): string[] {
  const plain = streams.map((s) => `${hostName(s.host)} · ${languageName(s.language)}`);
  const count = new Map<string, number>();
  return streams.map((s, i) => {
    if (plain.indexOf(plain[i]) === plain.lastIndexOf(plain[i])) return plain[i];
    const nth = (count.get(plain[i]) ?? 0) + 1;
    count.set(plain[i], nth);
    return `${plain[i]} · ${channelOf(s) ?? nth}`;
  });
}

/**
 * The words on the stream buttons (Collin, 2026-12-17): the site is shown by its icon, so a button says only the language,
 * with the channel (or a number) when the same site runs two streams in that language. `streamNames` stays the full name.
 */
export const streamLanguages = (streams: Stream[]): string[] => streamNames(streams).map((n) => n.split(' · ').slice(1).join(' · '));

export interface GameRow {
  number: number;
  /** `next` must still be played. `maybe` is played only if the series goes that far. */
  state: 'finished' | 'live' | 'next' | 'maybe';
  /** Index into Match.sides. */
  winner: 0 | 1 | null;
  minutes: number | null;
  startedAt: string | null;
}

/**
 * The rows of the Games table.
 * A finished match lists the games that were played. A live match lists every game the series can still need.
 * A match that has not started has no rows.
 */
export function gameRows(m: Match): GameRow[] {
  if (m.status !== 'live' && m.status !== 'finished') return [];
  const games = m.games.slice(0, seriesLength(m));
  // A row carries its game's own number, which the game's details are found by. A game still to play is numbered by its place.
  const row = (i: number, state: GameRow['state']): GameRow => ({ number: games[i]?.number ?? i + 1, state, winner: games[i]?.winner ?? null, minutes: games[i]?.minutes ?? null, startedAt: games[i]?.startedAt ?? null });
  if (m.status === 'finished') return games.flatMap((g, i) => (g.status === 'finished' ? [row(i, 'finished')] : []));

  // Wins that end the series. A best of 2 is never over early, so both of its games count as certain.
  const toWin = m.format.type === 'first_to' ? m.format.games : Math.floor(m.format.games / 2) + 1;
  const played = games.filter((g) => g.status === 'finished').length;
  const top = Math.max(0, ...m.sides.map((s) => s.score));
  const certain = played + toWin - top;
  const rows = Array.from({ length: seriesLength(m) }, (_, i) => {
    const g = games[i];
    return row(i, g?.status === 'finished' ? 'finished' : g?.status === 'live' ? 'live' : i < certain ? 'next' : 'maybe');
  });
  // A series can be decided a moment before the match is marked as over. The games it no longer needs are not listed.
  return top >= toWin ? rows.filter((r) => r.state === 'finished' || r.state === 'live') : rows;
}

/**
 * The games a finished series did not need: 3 for a best of three that ended 2-0. The match page shows them as empty blocks (Phase 12).
 * None for a forfeit, whose games stopped for another reason, or for a match with no games listed.
 */
export function gamesNotNeeded(m: Match): number[] {
  if (m.status !== 'finished' || m.forfeit) return [];
  const last = gameRows(m).at(-1)?.number;
  if (!last) return [];
  const length = m.format.type === 'first_to' ? m.format.games * 2 - 1 : m.format.games;
  return Array.from({ length: Math.max(0, length - last) }, (_, i) => last + 1 + i);
}

/**
 * How long to wait before asking for the match again, in milliseconds. False when it will not change any more.
 * Live: 30 seconds. That costs nothing extra, because live matches come from the list every visitor shares.
 * Not played yet: 10 minutes, which is enough to catch a new start time or a team being decided.
 * It does not need to be quicker near the start: the page watches the live list, and asks again the moment the match appears in it.
 */
export function refreshMs(m: Match | undefined): number | false {
  if (!m || m.status === 'finished' || m.status === 'canceled') return false;
  return m.status === 'live' ? 30_000 : 600_000;
}

/**
 * Whether the match could have in-game details: two teams, at least one finished game, and either Dota 2 (from OpenDota),
 * or a CS2 match of the top tier that is over (from Cito, whose free plan affords only those).
 */
export function mayHaveDetails(m: Match): boolean {
  const played = m.sides.length === 2
    && m.sides.every((s) => s.competitor.kind === 'team')
    && m.games.some((g) => g.status === 'finished' && !!g.startedAt && g.winner !== null);
  return played && (m.game.slug === 'dota-2' || isCs2Detailed(m));
}

/** A CS2 match whose maps the server looks for at Cito: the top tier, over, and not decided by forfeit. */
export function isCs2Detailed(m: Match): boolean {
  return m.game.slug === 'cs-go' && m.tier === 's' && m.status === 'finished' && !m.forfeit;
}

/**
 * How long to wait before asking for a match's in-game details again, in milliseconds. False when they will not change any more.
 * While the match is live: every 5 minutes, as its games end. Once it is over: every 5 minutes while a finished game still has none,
 * for 3 hours after the end. OpenDota had every game checked within an hour; one that is still missing after 3 hours never comes.
 */
export function detailsRefreshMs(m: Match, details: MatchDetails | undefined, now: Date): number | false {
  if (m.status === 'live') return 300_000;
  if (m.status !== 'finished') return false;
  // The games the server can look for: a game with no start time or no winner can never have details.
  const done = m.games.filter((g) => g.status === 'finished' && !!g.startedAt && g.winner !== null).length;
  if (details && details.games.length + (details.maps?.length ?? 0) >= done) return false;
  const ended = Date.parse(m.endedAt ?? '');
  return Number.isFinite(ended) && now.getTime() - ended < 3 * 3_600_000 ? 300_000 : false;
}

/** The side that made the first pick of a game's draft. Index into Match.sides. Null when the draft is not known. */
export function firstPick(d: GameDetails): 0 | 1 | null {
  return d.draft.find((s) => s.pick)?.side ?? null;
}

/**
 * Matches in start order, in runs by the visitor's day (Collin, 2026-12-17: the event's Matches card by day).
 * Matches with no start time come last, as their own run with the key "tbd".
 */
export function byDay(matches: Match[]): { key: string; first: string | null; matches: Match[] }[] {
  const runs = new Map<string, { key: string; first: string | null; matches: Match[] }>();
  const sorted = [...matches].sort((a, b) => (a.startsAt ?? '9').localeCompare(b.startsAt ?? '9') || a.id - b.id);
  for (const m of sorted) {
    const key = m.startsAt ? dayKey(m.startsAt) : 'tbd';
    if (!runs.has(key)) runs.set(key, { key, first: m.startsAt, matches: [] });
    runs.get(key)!.matches.push(m);
  }
  return [...runs.values()];
}

/** Up to `limit` matches: the ones that start nearest to now, in start order. A match with no start time counts as far away. */
export function nearNow(matches: Match[], now: Date, limit = 8): Match[] {
  const far = (m: Match) => (m.startsAt ? Math.abs(Date.parse(m.startsAt) - now.getTime()) : Infinity);
  return [...matches]
    .sort((a, b) => far(a) - far(b) || a.id - b.id)
    .slice(0, limit)
    .sort((a, b) => (a.startsAt ?? '9').localeCompare(b.startsAt ?? '9') || a.id - b.id);
}

/** The same match with its two sides swapped. */
function flipped(m: Match): Match {
  const flip = (w: 0 | 1 | null): 0 | 1 | null => (w === null ? null : w === 0 ? 1 : 0);
  return { ...m, sides: [m.sides[1], m.sides[0]], winner: flip(m.winner), games: m.games.map((g) => ({ ...g, winner: flip(g.winner) })) };
}

/**
 * Earlier matches between the two sides of `m`, latest first. `past` holds each side's own finished matches.
 * Every meeting comes back with its sides in the order of `m`, so a column of scores reads the same way down the list.
 */
export function meetingsOf(m: Match, past: Match[], limit = 5): Match[] {
  if (m.sides.length !== 2) return [];
  const [a, b] = m.sides.map((s) => s.competitor);
  const plays = (p: Match, i: number, c: typeof a) => p.sides[i]?.competitor.id === c.id && p.sides[i]?.competitor.kind === c.kind;
  const when = (p: Match) => p.endedAt ?? p.startsAt ?? '';
  return past
    .filter((p) => p.id !== m.id && p.status === 'finished' && p.sides.length === 2)
    .flatMap((p) => (plays(p, 0, a) && plays(p, 1, b) ? [p] : plays(p, 0, b) && plays(p, 1, a) ? [flipped(p)] : []))
    .sort((x, y) => when(y).localeCompare(when(x)) || y.id - x.id)
    .slice(0, limit);
}

/** The lineup of each side of the match, in side order. Null for a side with none listed, and for solo players. */
export function lineupsFor(m: Match, all: Lineup[]): (Lineup | null)[] {
  return m.sides.map((s) => (s.competitor.kind === 'team' ? all.find((l) => l.team.id === s.competitor.id && l.players.length > 0) ?? null : null));
}
