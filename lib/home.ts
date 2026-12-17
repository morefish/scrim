// What the home page shows, worked out from plain match and event data. No React, no network.

import { NOTHING, followsEvent, followsMatch, followsSide, interest, likesGame, teamCard, type Following } from './following';
import type { Competitor, EventSummary, Match, Stream, TeamCard, Tier } from './types';

/** The game tabs, in order. `name` is the data source's name for the game. */
// The games the site shows, in tab order. PandaScore covers 15; Collin chose these nine in Phase 9b
// (King of Glory, MLBB, StarCraft II, Wild Rift, EA FC, and Brood War left out).
// `tile` is the game's colour class for its tile (.gi in globals.css; "lite" marks a light tile with a dark mark).
// `logo` names the game's drawing in components/GameMark.tsx; the others show their code.
export const GAMES: { name: string; label: string; code: string; tile: string; logo?: string }[] = [
  { name: 'Counter-Strike', label: 'CS2', code: 'CS2', tile: 'cs2', logo: 'cs2' },
  { name: 'LoL', label: 'LoL', code: 'LoL', tile: 'lol', logo: 'lol' },
  { name: 'Dota 2', label: 'Dota 2', code: 'Dota 2', tile: 'dota2', logo: 'dota2' },
  { name: 'Valorant', label: 'Valorant', code: 'VAL', tile: 'val lite', logo: 'valorant' },
  { name: 'Call of Duty', label: 'Call of Duty', code: 'CoD', tile: 'cod lite', logo: 'cod' },
  { name: 'Overwatch', label: 'Overwatch', code: 'OW', tile: 'ow lite', logo: 'ow' },
  { name: 'Rocket League', label: 'Rocket League', code: 'RL', tile: 'rl lite', logo: 'rl' },
  { name: 'Rainbow 6 Siege', label: 'R6 Siege', code: 'R6', tile: 'r6 lite' },
  { name: 'PUBG', label: 'PUBG', code: 'PUBG', tile: 'pubg', logo: 'pubg' },
];
const GAME = new Map(GAMES.map((g) => [g.name, g]));
/** True for a game the site shows, and for something with no game. The data routes leave out the rest. */
export const shownGame = (name: string | null | undefined): boolean => !name || GAME.has(name);
export const gameLabel = (name: string): string => GAME.get(name)?.label ?? name;
export const gameCode = (name: string): string => GAME.get(name)?.code ?? name;
/** What a game's tile shows, or null for a game the site does not know. */
export const gameMark = (name: string): { tile: string; logo?: string; code: string } | null => GAME.get(name) ?? null;

const HOST: Record<string, string> = { 'youtube.com': 'YouTube', 'twitch.tv': 'Twitch', 'kick.com': 'Kick', 'live.bilibili.com': 'Bilibili' };
const REGION: Record<string, string> = { ASIA: 'Asia', WEU: 'Western Europe', EEU: 'Eastern Europe', NA: 'North America', SA: 'South America', OCE: 'Oceania', ME: 'Middle East', AF: 'Africa' };
export const hostName = (host: string): string => HOST[host] ?? host;
export const regionName = (region: string): string => REGION[region] ?? region;
/** "English" for "en". An unknown code is shown as it is. */
export function languageName(code: string): string {
  try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code; } catch { return code; }
}
/** "Twitch · English" for the best stream, or "" when there is none. */
export const streamText = (m: Match): string => (m.streams[0] ? `${hostName(m.streams[0].host)} · ${languageName(m.streams[0].language)}` : '');

/**
 * The streams to offer for a match. `main` is the official one when there is one.
 * `more` is the same language on other sites (the YouTube copy of a Twitch broadcast), one per site.
 * Other languages are in `m.streams` and are not offered here yet.
 */
export function watchLinks(m: Match): { main: Stream | null; more: Stream[] } {
  const main = m.streams[0] ?? null;
  if (!main) return { main: null, more: [] };
  const sites = new Set([main.host]);
  const more = m.streams.slice(1).filter((s) => s.language === main.language && !sites.has(s.host) && sites.add(s.host));
  return { main, more };
}

const TIERS = 'sabcd';
const tierRank = (t: Tier | null): number => (t ? TIERS.indexOf(t) : 9);
/** Tiers s, a, and b are shown by default. */
export const isTop = (m: { tier: Tier | null }): boolean => tierRank(m.tier) <= 2;
const inGame = (name: string, game: string | null): boolean => !game || name === game;
const byStart = (a: Match, b: Match): number => (a.startsAt ?? '').localeCompare(b.startsAt ?? '') || a.id - b.id;

export const shortName = (c: Competitor | null | undefined): string => (c ? c.short ?? c.name : 'TBD');
export const formatLabel = (m: Match): string => (m.format.type === 'first_to' ? `First to ${m.format.games}` : `Best of ${m.format.games}`);
/** True for the side that lost a finished match. */
export const lost = (m: Match, i: number): boolean => m.status === 'finished' && m.winner !== null && m.winner !== i;

/** The game number being played now. Between games, the one that comes next. */
export function liveGame(m: Match): number {
  const now = m.games.find((g) => g.status === 'live');
  return now ? now.number : m.games.filter((g) => g.status === 'finished').length + 1;
}

/**
 * How many games to show for a series. PandaScore lists spare games for "first to" series
 * (7 rows for a first to 3), so this stops at what the format can need, unless more have been played.
 */
export function seriesLength(m: Match): number {
  const need = m.format.type === 'first_to' ? m.format.games * 2 - 1 : m.format.games;
  const played = m.games.reduce((n, g, i) => (g.status === 'upcoming' ? n : i + 1), 0);
  return Math.max(Math.min(m.games.length || need, need), played);
}

/**
 * Only the stage, in as few words as the data allows (Collin, 2026-12-16): "Playoffs", "Group D".
 * Several groups at once are "Group Stage". Different stages are each named, in order: "Group Stage · Playoffs".
 */
export function stageLabel(stages: string[]): string {
  const groups = stages.filter((s) => /^group\b/i.test(s));
  const names = stages.map((s) => (groups.length > 1 && groups.includes(s) ? 'Group Stage' : s));
  return [...new Set(names)].join(' · ');
}

/** How many matches are live in each game, by game name. */
export function liveCounts(live: Match[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const m of live) if (m.status === 'live') counts[m.game.name] = (counts[m.game.name] ?? 0) + 1;
  return counts;
}

/** The game tabs in order: the visitor's games first, then the rest as they were. */
export function tabOrder(names: string[], f: Following): string[] {
  return [...names.filter((n) => likesGame(f, n)), ...names.filter((n) => !likesGame(f, n))];
}

/**
 * Live matches for the Live now section.
 * `top` are the bigger matches with both teams known, plus any match the visitor follows, whatever its size.
 * The first is the featured card, the rest get a card each. `low` go in the compact "Also live" list.
 * Order: matches the visitor follows, then their games, then by tier, then by start time.
 * The start time keeps the featured match from jumping around between refreshes.
 * The featured card goes to the visitor's games whenever one of them has a match on, even a small one.
 * Only that one small match is moved up. A card for every small match would bury the rest of the page.
 */
export function splitLive(live: Match[], game: string | null, f: Following = NOTHING): { count: number; top: Match[]; low: Match[] } {
  // `live` can hold pre-shows and post-shows too (`onAir`). They count as on, not as live. A post-show goes after every match still to be played.
  const mine = live.filter((m) => (m.status === 'live' || m.status === 'upcoming' || m.status === 'finished') && inGame(m.game.name, game));
  const order = (a: Match, b: Match) => Number(a.status === 'finished') - Number(b.status === 'finished') || interest(f, a) - interest(f, b) || tierRank(a.tier) - tierRank(b.tier) || byStart(a, b);
  const pairs = mine.filter((m) => m.sides.length === 2).sort(order);
  // One smaller match is moved up to the featured card: the best in the visitor's games, or, when nothing bigger is live
  // at all, the best of the lower tiers (Collin, Phase 9b: the card should not wait on the next big match while something is live).
  // A post-show does not count as bigger here: a smaller match being played comes before it.
  const best = pairs[0] && (interest(f, pairs[0]) < 2 || !pairs.some((m) => isTop(m) && m.status !== 'finished')) ? pairs[0] : null;
  const top = pairs.filter((m) => isTop(m) || followsMatch(f, m) || m === best);
  const low = mine.filter((m) => !top.includes(m)).sort(order);
  return { count: mine.filter((m) => m.status === 'live').length, top, low };
}

/** A match joins Live now this long before its start, for the lead-up on its stream (Collin, 2026-12-09: "like 15 minutes or so"). */
export const PRE_SHOW = 15 * 60_000;
/** A match that has not started stays at most this long past its start time. Later than that it is held up, or put off. */
const LATE = 60 * 60_000;
/** A match stays this long after it ends, for the wrap-up, when nothing follows it on its stream (Collin: "like 10 minutes"). */
export const POST_SHOW = 10 * 60_000;

/**
 * True while a match's stream is on: while it is live, from 15 minutes before its start (until an hour late),
 * and for 10 minutes after its end. A forfeit is never played, so nothing is shown around it.
 */
export function streamOn(m: Match, now: Date): boolean {
  if (m.status === 'live') return true;
  const t = now.getTime();
  if (m.status === 'upcoming' && m.startsAt) {
    const start = Date.parse(m.startsAt);
    return t >= start - PRE_SHOW && t <= start + LATE;
  }
  if (m.status === 'finished' && m.endedAt && !m.forfeit) return t < Date.parse(m.endedAt) + POST_SHOW;
  return false;
}

/** The address of a match's main stream, to tell when two matches share one. Null when it has none. */
const channel = (m: Match): string | null => m.streams[0]?.url.replace(/\/+$/, '').toLowerCase() ?? null;

/**
 * The live list, with the stream around each match (Collin, 2026-12-09). `others` are the other matches the page knows:
 * today's schedule and the fresh copies of matches that just ended. A later copy of a match wins.
 * Added, for bigger and followed matches with both sides known and a stream:
 * - a pre-show: a match that starts within 15 minutes, until it goes live (at most an hour late). Not while another match
 *   is live on its stream, which is showing that one. One per stream: the earliest.
 * - a post-show: a match that ended under 10 minutes ago. Not when another match is live or in its pre-show on its stream:
 *   the stream has moved on. So in practice it is the last match of a day, or the last before a long break.
 * They keep their status ("upcoming", "finished"), so what counts as live is unchanged.
 * Also kept: a match still live in `others` but gone from the live list. It has just ended, and its fresh copy is on its way
 * (`useEnded`). Without it, its card would go for a second and come back as a post-show.
 */
export function onAir(live: Match[], others: Match[], now: Date, f: Following = NOTHING): Match[] {
  const liveIds = new Set(live.map((m) => m.id));
  const byId = new Map<number, Match>();
  for (const m of others) if (!liveIds.has(m.id)) byId.set(m.id, m);
  const shown = [...byId.values()].filter((m) => (isTop(m) || followsMatch(f, m)) && m.sides.length === 2 && channel(m) !== null && streamOn(m, now));
  const held = shown.filter((m) => m.status === 'live');
  const taken = new Set([...live, ...held].map(channel));
  // One per stream: a match whose stream is already taken is left out.
  const pick = (list: Match[]) => list.filter((m) => !taken.has(channel(m)) && !!taken.add(channel(m)));
  const pre = pick(shown.filter((m) => m.status === 'upcoming').sort(byStart));
  const post = pick(shown.filter((m) => m.status === 'finished').sort((a, b) => (b.endedAt ?? '').localeCompare(a.endedAt ?? '')));
  return [...live, ...held, ...pre, ...post];
}

/** How many of the other live matches show before the "more live" line: as cards, and as "Also live" rows. */
export const LIVE_ROOM = { wide: { cards: 2, rows: 3 }, narrow: { cards: 0, rows: 0 } } as const;

/**
 * How much of Live now shows at once (Phase 7c). The live matches arrive after the page has loaded, and at a busy hour
 * their cards pushed the rest of the page far down. So only a fixed amount shows. The rest waits behind one line.
 * `top` and `low` are from `splitLive`; `top[0]` is the featured card and always shows. `narrow` is a phone screen.
 * A match the visitor follows always shows, whatever the room. `byGame` counts what is behind the line, most first.
 */
export function liveRoom(top: Match[], low: Match[], f: Following, narrow: boolean) {
  const room = narrow ? LIVE_ROOM.narrow : LIVE_ROOM.wide;
  // Followed matches are first in both lists (see `splitLive`), so they are never the ones cut.
  const keep = (list: Match[], n: number) => list.filter((m, i) => i < n || followsMatch(f, m));
  const others = top.slice(1);
  const cards = keep(others, room.cards);
  const rows = keep(low, room.rows);
  const moreCards = others.filter((m) => !cards.includes(m));
  const moreRows = low.filter((m) => !rows.includes(m));
  const counts = new Map<string, number>();
  for (const m of [...moreCards, ...moreRows]) counts.set(m.game.name, (counts.get(m.game.name) ?? 0) + 1);
  const tab = (name: string) => { const i = GAMES.findIndex((g) => g.name === name); return i < 0 ? GAMES.length : i; };
  const byGame = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || tab(a.name) - tab(b.name));
  return { cards, rows, moreCards, moreRows, byGame };
}

/**
 * The match for the "Up next" card, which takes the place of the featured live match when no bigger match is live.
 * It is the next match that has not started, with both sides known. A match the visitor follows comes first,
 * whatever its size. Then the bigger matches. In each group the earliest start wins, and the higher tier when two start together.
 * A match that should have started over half an hour ago is passed over: it is late, postponed, or about to show as live.
 */
export function nextUp(matches: Match[], game: string | null, now: Date, f: Following = NOTHING): Match | null {
  const soon = now.getTime() - 30 * 60_000;
  const coming = matches
    .filter((m) => m.status === 'upcoming' && m.sides.length === 2 && inGame(m.game.name, game))
    .filter((m) => m.startsAt !== null && Date.parse(m.startsAt) > soon)
    .sort((a, b) => (a.startsAt as string).localeCompare(b.startsAt as string) || tierRank(a.tier) - tierRank(b.tier) || a.id - b.id);
  return coming.find((m) => followsMatch(f, m)) ?? coming.find(isTop) ?? null;
}

/** Puts the freshest copy of each live match into a day's list. */
export function overlay(day: Match[], live: Match[]): Match[] {
  const fresh = new Map(live.map((m) => [m.id, m]));
  return day.map((m) => fresh.get(m.id) ?? m);
}

/**
 * Matches that have just ended, by number. A match leaves the live list as it ends. The lists that are refreshed
 * less often (`slower`: a day of the schedule, the followed teams' matches) can go on showing it as live,
 * or as about to start, for a minute or more. `wasLive` holds every match this page has seen live.
 */
export function justEnded(live: Match[], slower: Match[], wasLive: ReadonlySet<number>, limit = 10): number[] {
  const now = new Set(live.map((m) => m.id));
  const behind = slower.filter((m) => !now.has(m.id) && (m.status === 'live' || (m.status === 'upcoming' && wasLive.has(m.id))));
  return [...new Set(behind.map((m) => m.id))].slice(0, limit);
}

export interface ScheduleGroup {
  id: number;
  name: string;
  league: string;
  logo: string | null;
  game: string;
  tier: Tier | null;
  stages: string[];
  startsAt: string;
  live: boolean;
  /** 0 when the visitor follows the event or a team in it, 1 when it is in one of their games, 2 otherwise. */
  interest: number;
  /** Matches with at least one team known, in start order. */
  matches: Match[];
  /** Matches where neither team is known yet. They are counted, not listed. */
  undecided: number;
}

/**
 * One group per event for a day's schedule.
 * Order: what the visitor follows, then their games, then the rest.
 * Within each of those: events with a live match first, then by tier, then by first start time.
 * Every tier is listed (Collin, 2026-12-08: no Tier 2 switch, "just one less button to press"), so the order does the sorting:
 * when a bigger and a smaller event are both on, the bigger one is higher.
 * Canceled and postponed matches are left out.
 */
export function scheduleGroups(matches: Match[], opts: { game: string | null; following?: Following }): ScheduleGroup[] {
  const f = opts.following ?? NOTHING;
  const groups = new Map<number, ScheduleGroup>();
  const pool = matches
    .filter((m) => m.status !== 'canceled' && m.status !== 'postponed')
    .filter((m) => inGame(m.game.name, opts.game))
    .sort(byStart);
  for (const m of pool) {
    let g = groups.get(m.event.id);
    if (!g) {
      g = { id: m.event.id, name: m.event.name, league: m.event.league, logo: m.event.logo, game: m.game.name, tier: m.tier, stages: [], startsAt: m.startsAt ?? '', live: false, interest: 2, matches: [], undecided: 0 };
      groups.set(g.id, g);
    }
    if (!g.stages.includes(m.stage.name)) g.stages.push(m.stage.name);
    if (tierRank(m.tier) < tierRank(g.tier)) g.tier = m.tier;
    g.interest = Math.min(g.interest, interest(f, m));
    if (m.sides.length === 0) { g.undecided++; continue; }
    g.matches.push(m);
    if (m.status === 'live') g.live = true;
  }
  return [...groups.values()].sort(
    (a, b) => a.interest - b.interest || Number(b.live) - Number(a.live) || tierRank(a.tier) - tierRank(b.tier) || a.startsAt.localeCompare(b.startsAt) || a.id - b.id,
  );
}

/** A long event shows its unfinished matches and the last few results until it is opened. */
export function visibleRows(matches: Match[], open: boolean): Match[] {
  if (open || matches.length <= 7) return matches;
  const done = matches.filter((m) => m.status === 'finished');
  const rest = matches.length - done.length;
  const keep = new Set(done.slice(-Math.max(6 - rest, 2)));
  return matches.filter((m) => m.status !== 'finished' || keep.has(m));
}

/** Where an event is right now: "4 groups", "Group Stage", or "Playoffs from Thu, Dec 10" when it is between stages. */
export function eventStage(e: EventSummary, now: Date): string {
  const t = now.getTime();
  const at = (iso: string | null) => (iso ? Date.parse(iso) : NaN);
  // A stage with no end date yet counts as on now for two weeks after it begins.
  const current = e.stages.filter((s) => at(s.startsAt) <= t && (s.endsAt ? t <= at(s.endsAt) : t - at(s.startsAt) <= 14 * 86_400_000));
  if (current.length) return stageLabel(current.map((s) => s.name));
  const next = e.stages.find((s) => at(s.startsAt) > t);
  if (next?.startsAt) return `${next.name} from ${new Date(next.startsAt).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}`;
  return e.stages[e.stages.length - 1]?.name ?? '';
}

export interface EventRow extends EventSummary {
  live: number;
  followed: boolean;
  /** How many of the visitor's teams and players are seen playing in it. */
  mine: number;
}

/**
 * The Events card's Ongoing tab (it was "Big events" until 2026-12-16), the trending list in the side column: events that are under way.
 * Shown: the bigger ones (tier s, a, b), any event the visitor follows, and any event one of their teams is seen playing in.
 * The order, each line breaking ties in the one before:
 *   1. events the visitor follows;
 *   2. events with more of the visitor's teams and players in them;
 *   3. events in the visitor's games;
 *   4. the higher tier;
 *   5. more matches live right now;
 *   6. the earlier start date.
 * `known` is the matches the page has at hand for this: the live ones, and the followed teams' own next and last matches.
 * A followed team, a followed player, or a followed player's team counts for an event when it is a side of one of those matches.
 * The day picked in the schedule is left out on purpose, so that looking at another day does not reorder this list.
 * The list of events itself does not say which teams are in an event, and asking would cost a call per event.
 */
export function eventRows(events: EventSummary[], live: Match[], game: string | null, f: Following = NOTHING, known: Match[] = live): EventRow[] {
  const mine = new Map<number, Set<string>>();
  for (const m of known) {
    for (const s of m.sides) {
      if (!followsSide(f, s.competitor)) continue;
      const seen = mine.get(m.event.id) ?? new Set<string>();
      mine.set(m.event.id, seen.add(`${s.competitor.kind}${s.competitor.id}`));
    }
  }
  const rank = (e: EventRow) => (e.followed ? 0 : e.mine ? 1 : likesGame(f, e.game.name) ? 2 : 3);
  return events
    .map((e) => ({ ...e, live: live.filter((m) => m.status === 'live' && m.event.id === e.id).length, followed: followsEvent(f, e.id), mine: mine.get(e.id)?.size ?? 0 }))
    .filter((e) => inGame(e.game.name, game) && (isTop(e) || e.followed || e.mine > 0))
    .sort((a, b) => rank(a) - rank(b) || b.mine - a.mine || tierRank(a.tier) - tierRank(b.tier) || b.live - a.live || (a.startsAt ?? '9').localeCompare(b.startsAt ?? '9') || a.id - b.id);
}

/** The Events card's tabs (Collin, 2026-12-16). Ongoing is `eventRows`. */
export type EventsTab = 'ongoing' | 'upcoming' | 'finished';

/** How far ahead Upcoming looks, and how long Finished keeps an event (Collin, 2026-12-16: "a week or two out", "a couple few days"). */
export const UPCOMING_DAYS = 14;
export const FINISHED_DAYS = 3;
const DAY = 86_400_000;

/** Upcoming: only the biggest events (tier s), starting within `UPCOMING_DAYS`, soonest first. */
export function upcomingEvents(events: EventSummary[], now: Date): EventSummary[] {
  const t = now.getTime();
  return events
    .filter((e) => e.tier === 's' && !!e.startsAt && Date.parse(e.startsAt) - t <= UPCOMING_DAYS * DAY)
    .sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? '') || a.id - b.id);
}

/** Finished: the bigger events Ongoing shows (tiers s, a, b), for `FINISHED_DAYS` after they end, the most recently ended first. */
export function finishedEvents(events: EventSummary[], now: Date): EventSummary[] {
  const t = now.getTime();
  const ended = (e: EventSummary) => (e.endsAt ? Date.parse(e.endsAt) : NaN);
  return events
    .filter((e) => isTop(e) && ended(e) <= t && t - ended(e) <= FINISHED_DAYS * DAY)
    .sort((a, b) => (b.endsAt ?? '').localeCompare(a.endsAt ?? '') || a.id - b.id);
}

/** One line of "Your teams": a followed team or player, and the one match worth showing for it. */
export interface FollowRow {
  kind: 'team' | 'player';
  id: number;
  name: string;
  /** For a team, its logos. For a player, their photo. */
  logo: string | null;
  logoDark: string | null;
  short: string | null;
  game: string | null;
  /** A player's team name. Null for teams. */
  team: string | null;
  /** The live match, else the next one, else the last result. Null when none is known. */
  match: Match | null;
  /** Which side of the match this row is. */
  me: 0 | 1;
}

/**
 * "Your teams": one row per followed team and player.
 * Each shows its live match, else its next match, else its last result.
 * Rows with a live match come first, then by how soon they play, then by how recently they played.
 */
export function followRows(f: Following, matches: Match[], game: string | null): FollowRow[] {
  const end = (m: Match) => m.endedAt ?? m.startsAt ?? '';
  const pick = (isMine: (c: Competitor) => boolean): { match: Match | null; me: 0 | 1 } => {
    const mine = matches.filter((m) => m.sides.some((s) => isMine(s.competitor)));
    const match =
      mine.find((m) => m.status === 'live') ??
      // A match with no start time yet comes after the ones that have one.
      mine.filter((m) => m.status === 'upcoming').sort((a, b) => Number(!a.startsAt) - Number(!b.startsAt) || byStart(a, b))[0] ??
      mine.filter((m) => m.status === 'finished').sort((a, b) => end(b).localeCompare(end(a)))[0] ??
      null;
    return { match, me: match && isMine(match.sides[0].competitor) ? 0 : match ? 1 : 0 };
  };
  const rows: FollowRow[] = [
    ...f.teams.map((t) => ({ kind: 'team' as const, id: t.id, name: t.name, logo: t.logo, logoDark: t.logoDark, short: t.short, game: t.game, team: null, ...pick((c) => c.kind === 'team' && c.id === t.id) })),
    ...f.players.map((p) => ({
      kind: 'player' as const, id: p.id, name: p.name, logo: p.photo, logoDark: null, short: null, game: p.game, team: p.team?.name ?? null,
      ...pick((c) => (c.kind === 'player' ? c.id === p.id : c.id === p.team?.id)),
    })),
  ];
  const group = (r: FollowRow) => (!r.match ? 3 : r.match.status === 'live' ? 0 : r.match.status === 'upcoming' ? 1 : 2);
  const when = (r: FollowRow) => (r.match ? (r.match.status === 'finished' ? end(r.match) : r.match.startsAt ?? '') : '');
  return rows
    .filter((r) => !game || r.game === game)
    .sort((a, b) => group(a) - group(b) || (group(a) === 2 ? when(b).localeCompare(when(a)) : when(a).localeCompare(when(b))) || a.name.localeCompare(b.name));
}

/**
 * Teams to suggest to someone who follows nothing yet: teams in today's bigger matches,
 * the visitor's games first, then live ones, then by tier. Teams already followed are left out.
 */
export function suggestTeams(matches: Match[], f: Following, game: string | null, limit = 6): TeamCard[] {
  const seen = new Set<number>(f.teams.map((t) => t.id));
  const out: TeamCard[] = [];
  const pool = matches
    .filter((m) => isTop(m) && inGame(m.game.name, game) && (m.status === 'live' || m.status === 'upcoming'))
    .sort((a, b) => Number(likesGame(f, b.game.name)) - Number(likesGame(f, a.game.name)) || Number(b.status === 'live') - Number(a.status === 'live') || tierRank(a.tier) - tierRank(b.tier) || byStart(a, b));
  for (const m of pool) {
    for (const s of m.sides) {
      if (s.competitor.kind !== 'team' || seen.has(s.competitor.id)) continue;
      seen.add(s.competitor.id);
      out.push(teamCard(s.competitor, m.game.name));
    }
  }
  return out.slice(0, limit);
}
