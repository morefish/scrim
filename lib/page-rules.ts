// The rules of the team, player, and event pages, worked out from plain data. No React, no network.

import { addDays, dayHeading, dayKey, dayOrDate } from './format';
import { isStale } from './pandascore/normalize';
import type { BracketMatch, Competitor, EventRef, Match } from './types';

/** The number of a team, a player, an event, or a stage, as it stands in an address. Null for anything that is not a plain number. */
export { parseMatchId as parseId } from './match-page';

/** A team or a solo player, as far as telling them apart goes. A team and a player can share a number. */
export type Who = Pick<Competitor, 'kind' | 'id'>;

/** The address of a team's page, or of a player's page for a solo player. */
export const pageOf = (c: Who): string => `/${c.kind}/${c.id}`;

const MINUTE = 60_000;
const DAY = 86_400_000;

const sideOf = (m: Match, who: Who): number => m.sides.findIndex((s) => s.competitor.id === who.id && s.competitor.kind === who.kind);
const start = (m: Match): string => m.startsAt ?? '';
const end = (m: Match): string => m.endedAt ?? m.startsAt ?? '';

/**
 * Splits a list of matches into what is still to come and what is over.
 * Coming: live matches first, then by start time, soonest first. A match with no start time goes last.
 * Over: latest first. Matches that were called off, and dead rows, are left out.
 */
export function splitMatches(matches: Match[], now: Date): { upcoming: Match[]; results: Match[] } {
  const seen = new Set<number>();
  const kept = matches.filter((m) => !seen.has(m.id) && !!seen.add(m.id) && m.status !== 'canceled' && m.status !== 'postponed' && !isStale(m, now));
  const live = (m: Match) => (m.status === 'live' ? 0 : 1);
  return {
    upcoming: kept
      .filter((m) => m.status === 'live' || m.status === 'upcoming')
      .sort((a, b) => live(a) - live(b) || (a.startsAt ?? '9').localeCompare(b.startsAt ?? '9') || a.id - b.id),
    results: kept.filter((m) => m.status === 'finished').sort((a, b) => end(b).localeCompare(end(a)) || b.id - a.id),
  };
}

export interface Facing {
  /** The other side. Null when it is not decided yet. */
  opponent: Competitor | null;
  own: number;
  their: number;
  /** Null while the match is not over, or when it ended with no winner. */
  won: boolean | null;
}

/**
 * A match as seen from one team or player: who they faced, the score their way round, and whether they won.
 * Null when they are not one of its sides. A player's old matches can be for a team they have since left.
 */
export function facing(m: Match, who: Who): Facing | null {
  const i = sideOf(m, who);
  if (i < 0) return null;
  const other = m.sides[i === 0 ? 1 : 0];
  return {
    opponent: other?.competitor ?? null,
    own: m.sides[i].score,
    their: other?.score ?? 0,
    won: m.status === 'finished' && m.winner !== null ? m.winner === i : null,
  };
}

/** A win or a loss for each of the latest results, latest first. Matches with no winner are skipped. Empty when the latest is over 60 days old. */
export function form(results: Match[], who: Who, now: Date, limit = 5): ('W' | 'L')[] {
  const played = results.filter((m) => facing(m, who)?.won != null);
  // Results that stopped two months ago are history, not form. Some players' lists do stop: see docs/DATA-NOTES.md.
  if (played[0] && end(played[0]) && now.getTime() - Date.parse(end(played[0])) > 60 * DAY) return [];
  return played.slice(0, limit).map((m) => (facing(m, who)?.won ? 'W' : 'L'));
}

/** The events a list of matches belongs to, each once, in the order they first appear. */
export function eventsOf(matches: Match[], limit = 4): { event: EventRef; stage: string; game: string }[] {
  const seen = new Set<number>();
  return matches.flatMap((m) => (seen.has(m.event.id) || !seen.add(m.event.id) ? [] : [{ event: m.event, stage: m.stage.name, game: m.game.name }])).slice(0, limit);
}

/**
 * The stage to open an event page on: the one being played now, else the next to start, else the last one.
 * A stage with no end date yet counts as being played for two weeks after it begins, as on the home page.
 */
export function currentStage<T extends { startsAt: string | null; endsAt: string | null }>(stages: T[], now: Date): T | null {
  const t = now.getTime();
  const at = (iso: string | null) => (iso ? Date.parse(iso) : NaN);
  const on = (s: T) => at(s.startsAt) <= t && (s.endsAt ? t <= at(s.endsAt) : t - at(s.startsAt) <= 14 * DAY);
  return stages.find(on) ?? stages.find((s) => at(s.startsAt) > t) ?? stages[stages.length - 1] ?? null;
}

/**
 * How long to wait before loading an open stage again, in milliseconds. Null: it is not loaded again.
 * A stage that is being played: 5 minutes. One that starts more than an hour from now: 30 minutes, since its bracket
 * fills in as the stage before it ends. One that ended over a day ago: never.
 * `live` says one of its matches is being played right now. That wins: a stage can run past the dates it was given.
 */
export function stageRefresh(stage: { startsAt: string | null; endsAt: string | null }, now: Date, live: boolean): number | null {
  const t = now.getTime();
  if (live) return 5 * MINUTE;
  if (stage.endsAt && t - Date.parse(stage.endsAt) > DAY) return null;
  if (stage.startsAt && Date.parse(stage.startsAt) - t > 60 * MINUTE) return 30 * MINUTE;
  return 5 * MINUTE;
}

/* ---------- a stage: its rounds, its days, and the match that matters now (Phase 12) ---------- */

/** One round for one team. `even`: over with no winner. `now`: being played. `next`: to come. `none`: no match in that round. */
export type RoundMark = 'won' | 'lost' | 'even' | 'now' | 'next' | 'none';

export interface Rounds {
  /** Whether the matches say which round they belong to. If not, each team's marks are its matches in the order played. */
  numbered: boolean;
  /** The round under way, or the next one to start. Null when none is left, or they are not numbered. */
  at: number | null;
  /** The last round listed. Null when they are not numbered. */
  last: number | null;
  /** Each team's marks, by `pageOf`. All lists are equally long, `limit` at most. */
  marks: Map<string, RoundMark[]>;
}

/** Each team's wins and losses in a stage, round by round. */
export function stageRounds(matches: Match[], limit = 8): Rounds {
  const list = [...matches].filter((m) => m.status !== 'canceled' && m.status !== 'postponed').sort((a, b) => (a.startsAt ?? '9').localeCompare(b.startsAt ?? '9') || a.id - b.id);
  const mark = (m: Match, i: number): RoundMark =>
    m.status === 'live' ? 'now' : m.status !== 'finished' ? 'next' : m.winner === null ? 'even' : m.winner === i ? 'won' : 'lost';
  const teams = new Map<string, { round: number | undefined; mark: RoundMark }[]>();
  for (const m of list) {
    m.sides.forEach((s, i) => {
      const key = pageOf(s.competitor);
      teams.set(key, [...(teams.get(key) ?? []), { round: m.round, mark: mark(m, i) }]);
    });
  }
  // Numbered only when every match says its round, and no team has two matches in one round.
  const numbered = list.length > 0 && list.every((m) => m.round) && [...teams.values()].every((r) => new Set(r.map((x) => x.round)).size === r.length);
  const marks = new Map<string, RoundMark[]>();
  if (!numbered) {
    const played = [...teams].map(([key, r]) => [key, r.filter((x) => x.mark !== 'next').map((x) => x.mark).slice(-limit)] as const);
    const most = Math.max(0, ...played.map(([, r]) => r.length));
    for (const [key, r] of played) marks.set(key, [...r, ...Array<RoundMark>(most - r.length).fill('none')]);
    return { numbered, at: null, last: null, marks };
  }
  const last = Math.max(...list.map((m) => m.round as number));
  const first = (status: Match['status']) => Math.min(...list.filter((m) => m.status === status).map((m) => m.round as number));
  const at = Math.min(...[first('live'), first('upcoming')].filter(Number.isFinite).slice(0, 1));
  // A long stage shows the rounds around the one being played.
  const from = Math.max(0, Math.min(last - limit, (Number.isFinite(at) ? at : last) - limit + 2));
  const shown = Array.from({ length: Math.min(limit, last) }, (_, i) => from + i + 1);
  for (const [key, r] of teams) marks.set(key, shown.map((n) => r.find((x) => x.round === n)?.mark ?? 'none'));
  return { numbered, at: Number.isFinite(at) ? at : null, last, marks };
}

/**
 * How far a stage is, for its button: "Starts Wednesday", "Round 5 of 6", "On now", "Finished". Empty when its dates are not known.
 * "of 6" only while a later round is listed: some stages list each round as it is drawn, and round 5 of 5 may not be the last.
 */
export function stageNote(stage: { startsAt: string | null; endsAt: string | null }, rounds: Rounds | null, live: boolean, now: Date): string {
  const t = now.getTime();
  if (!live && stage.startsAt && Date.parse(stage.startsAt) > t) {
    const day = dayOrDate(stage.startsAt, now);
    return `Starts ${/^To/.test(day) ? day.toLowerCase() : day}`;
  }
  if (!live && stage.endsAt && Date.parse(stage.endsAt) < t) return 'Finished';
  if (rounds?.at && rounds.last) return rounds.last > rounds.at ? `Round ${rounds.at} of ${rounds.last}` : `Round ${rounds.at}`;
  return live || stage.startsAt ? 'On now' : '';
}

export interface DayGroup { key: string; title: string; matches: Match[] }

/**
 * A stage's matches as the event page lists them. `ahead`: live now, earlier today, later today, then day by day; those with no
 * time last. `before`: the days that are over, latest first. A match that is over counts by the day it was played.
 */
export function stageDays(matches: Match[], now: Date): { ahead: DayGroup[]; before: DayGroup[] } {
  const today = dayKey(now);
  const sorted = [...matches].sort((a, b) => (a.startsAt ?? '9').localeCompare(b.startsAt ?? '9') || a.id - b.id);
  const group = (key: string, title: string, list: Match[]): DayGroup[] => (list.length ? [{ key, title, matches: list }] : []);
  const rest = sorted.filter((m) => m.status !== 'live');
  const on = (day: string) => rest.filter((m) => m.startsAt && dayKey(m.startsAt) === day);
  const days = [...new Set(rest.flatMap((m) => (m.startsAt ? [dayKey(m.startsAt)] : [])))].sort();
  const whole = (day: string) => group(day, dayHeading(on(day)[0].startsAt as string, now), on(day));
  return {
    ahead: [
      ...group('live', 'Live now', sorted.filter((m) => m.status === 'live')),
      ...group('earlier', 'Earlier today', on(today).filter((m) => m.status === 'finished')),
      ...group('later', 'Later today', on(today).filter((m) => m.status !== 'finished')),
      ...days.filter((d) => d > today).flatMap(whole),
      ...group('tbd', 'Time to be set', rest.filter((m) => !m.startsAt)),
    ],
    before: days.filter((d) => d < today).reverse().flatMap(whole),
  };
}

/** How many of these days to show: whole days, until at least `least` matches show. */
export function daysFor(groups: DayGroup[], least: number): number {
  let [n, sum] = [0, 0];
  while (n < groups.length && sum < least) sum += groups[n++].matches.length;
  return n;
}

/** What the button for more results says: "Results from yesterday" for one day, "Earlier results" for more. */
export function olderLabel(next: DayGroup[], now: Date): string {
  if (next.length !== 1) return 'Earlier results';
  return `Results from ${next[0].key === dayKey(addDays(now, -1)) ? 'yesterday' : next[0].title}`;
}

/** The match an event's header shows: one that is live (the first of `matches`), else the next with both teams known, else the latest result. */
export function eventMatch(matches: Match[]): Match | null {
  const both = matches.filter((m) => m.sides.length === 2);
  return both.find((m) => m.status === 'live')
    ?? both.filter((m) => m.status === 'upcoming' && m.startsAt).sort((a, b) => start(a).localeCompare(start(b)))[0]
    ?? both.filter((m) => m.status === 'finished').sort((a, b) => end(b).localeCompare(end(a)))[0]
    ?? null;
}

/**
 * How big a page's name is set in its header: the first of `sizes` at which it fits `width` in `lines` lines or fewer.
 * In the wide face a letter takes about 0.72 of the size.
 */
export function headSize(name: string, sizes: readonly number[], width: number, tall: number): number {
  return sizes.find((size) => {
    const room = width / (size * 0.72);
    let [lines, used] = [1, 0];
    for (const word of name.trim().split(/\s+/)) {
      if (word.length > room) return false;
      if (used && used + 1 + word.length > room) { lines++; used = word.length; } else used += (used ? 1 : 0) + word.length;
    }
    return lines * size <= tall;
  }) ?? sizes[sizes.length - 1];
}

/* ---------- brackets ---------- */

export interface BracketRound {
  title: string;
  /**
   * How this round hangs on the one before it, for drawing the lines between them.
   * 'pair': each match takes the winners of two, in order. 'line': of one. Null: neither, so no lines.
   */
  join: 'pair' | 'line' | null;
  /** `name` is what the empty slots of later matches call this match: "Quarterfinal 2". Empty when the round's title already says it. */
  matches: (BracketMatch & { name: string })[];
  /** A match for third place, drawn at the foot of the final's column. Only the last round of a tall enough bracket has one. */
  below?: BracketRound;
}

export interface BracketSection {
  /** "Upper bracket", "Lower bracket", "Grand final". Null when the bracket has only one part. */
  title: string | null;
  rounds: BracketRound[];
  /** True for a part that goes on a line of its own under the rest: a match for third place beside a small bracket. */
  under?: boolean;
}

const UPPER = /^upper bracket\s*/i;
const LOWER = /^lower bracket\s*/i;
/** "Upper Bracket Quarterfinal 2" → "Quarterfinal". "Lower Bracket Round 1 Match 2" → "Round 1". */
const plain = (label: string): string => own(label).replace(/\s+match\s+\d+$/i, '').replace(/(final|decider)\s+\d+$/i, '$1').trim();
const numberIn = (label: string): number => Number(label.match(/(\d+)$/)?.[1] ?? 0);
/**
 * "Upper Bracket Quarterfinal 2" → "Quarterfinal 2": a match's name inside its own half of the bracket.
 * Some events name their matches in small letters ("quarterfinal 1"). A name starts with a capital here.
 */
function own(label: string): string {
  const name = label.replace(UPPER, '').replace(LOWER, '').trim();
  return name.charAt(0).toUpperCase() + name.slice(1);
}
/** A bracket match's name in plain words: "Upper Bracket Quarterfinal 1" → "Upper quarterfinal 1", "Lower Bracket Round 1 Match 2" → "Lower round 1, match 2". */
export function matchName(label: string): string {
  const said = label.trim().toLowerCase().replace(/^(upper|lower) bracket\s*/, '$1 ').replace(/(\d)\s+match (\d+)$/, '$1, match $2').trim();
  return said.charAt(0).toUpperCase() + said.slice(1);
}
const losersOnly = (b: BracketMatch): boolean => b.from.length > 0 && b.from.every((f) => f.takes === 'loser');

function joinOf(round: BracketMatch[], before: BracketMatch[] | undefined): BracketRound['join'] {
  if (!before) return null;
  // For each match, the places in the round before of the matches whose winners it takes.
  const fed = round.map((b) => b.from.flatMap((f) => { const i = f.takes === 'winner' ? before.findIndex((p) => p.match.id === f.id) : -1; return i < 0 ? [] : [i]; }).sort((x, y) => x - y).join());
  if (before.length === round.length * 2 && fed.every((f, k) => f === `${2 * k},${2 * k + 1}`)) return 'pair';
  if (before.length === round.length && fed.every((f, k) => f === String(k))) return 'line';
  return null;
}

/**
 * Lays a bracket out as rounds, left to right. A match's round is how many matches lead up to it.
 * A double-elimination bracket comes back in three parts: upper bracket, lower bracket, and the grand final.
 * The data source names each match ("Upper Bracket Semifinal 1"). A round is titled by the name its matches share.
 */
export function bracketSections(bracket: BracketMatch[]): BracketSection[] {
  const byId = new Map(bracket.map((b) => [b.match.id, b]));
  const depths = new Map<number, number>();
  const depth = (b: BracketMatch, path: Set<number> = new Set()): number => {
    const known = depths.get(b.match.id);
    if (known !== undefined) return known;
    if (path.has(b.match.id)) return 0; // a loop in the data: stop here
    path.add(b.match.id);
    const d = b.from.reduce((most, f) => { const p = byId.get(f.id); return p ? Math.max(most, depth(p, path) + 1) : most; }, 0);
    depths.set(b.match.id, d);
    return d;
  };

  const double = bracket.some((b) => UPPER.test(b.label) || LOWER.test(b.label));
  const part = (b: BracketMatch): string | null => (!double ? null : UPPER.test(b.label) ? 'Upper bracket' : LOWER.test(b.label) ? 'Lower bracket' : 'Grand final');
  const parts = double ? ['Upper bracket', 'Lower bracket', 'Grand final'] : [null];

  return parts.flatMap((title) => {
    const mine = bracket.filter((b) => part(b) === title);
    if (!mine.length) return [];
    const depthsHere = [...new Set(mine.map((b) => depth(b)))].sort((a, b) => a - b);
    // A match for third place is played beside the final, not after it. It is taken out of the final's column here and placed below.
    let third: BracketMatch[] = [];
    const columns = depthsHere.map((d, i) => {
      // Matches fed only by winners come first.
      const order = (b: BracketMatch) => (b.from.some((f) => f.takes === 'loser') ? 1 : 0);
      const column = mine.filter((b) => depth(b) === d).sort((a, b) => order(a) - order(b) || numberIn(a.label) - numberIn(b.label) || start(a.match).localeCompare(start(b.match)) || a.match.id - b.match.id);
      const losers = i === depthsHere.length - 1 ? column.filter(losersOnly) : [];
      if (!losers.length || losers.length === column.length) return column;
      third = losers;
      return column.filter((b) => !losersOnly(b));
    });
    const toRound = (matches: BracketMatch[], i: number, before: BracketMatch[] | undefined, last: boolean, fallback = `Round ${i + 1}`): BracketRound => {
      const names = [...new Set(matches.map((b) => plain(b.label)))];
      const shared = names.length === 1 && names[0] !== '' ? names[0] : null;
      const roundTitle = shared
        ? shared + (matches.length > 1 && /final$/i.test(shared) ? 's' : '')
        : last && names.some((n) => /final/i.test(n)) ? 'Final' : fallback;
      // A part with one match is already titled by it.
      const solo = title === 'Grand final' && matches.length === 1;
      const name = (b: BracketMatch) => (solo || own(b.label).toLowerCase() === roundTitle.toLowerCase() ? '' : own(b.label));
      return { title: solo ? '' : roundTitle, join: joinOf(matches, before), matches: matches.map((b) => ({ ...b, name: name(b) })) };
    };
    const rounds = columns.map((matches, i) => toRound(matches, i, columns[i - 1], i === columns.length - 1));
    if (!third.length) return [{ title, rounds }];
    // It takes losers, so no line leads to it.
    const decider = toRound(third, columns.length, undefined, false, 'Third place');
    // Under the final there is room for one such match when the bracket is tall enough: four or more matches in the first round,
    // and a final alone in its column. A smaller bracket, or one that plays for more places, gets a line of its own underneath.
    const room = columns[0].length >= 4 && third.length === 1 && columns[columns.length - 1].length === 1;
    if (room) return [{ title, rounds: rounds.map((r, i) => (i === rounds.length - 1 ? { ...r, below: decider } : r)) }];
    return [{ title, rounds }, { title: decider.title, under: true, rounds: [{ ...decider, title: '' }] }];
  });
}

/** The same, as the page draws it: the grand final is the last round of the upper bracket's row, with a line to it. */
export function bracketRows(bracket: BracketMatch[]): BracketSection[] {
  const sections = bracketSections(bracket);
  const [upper, grand] = [sections.find((s) => s.title === 'Upper bracket'), sections.find((s) => s.title === 'Grand final')];
  if (!upper || !grand) return sections;
  const before = upper.rounds[upper.rounds.length - 1].matches;
  const joined = { ...upper, rounds: [...upper.rounds, ...grand.rounds.map((r, i) => (i ? r : { ...r, join: joinOf(r.matches, before) }))] };
  return sections.filter((s) => s !== grand).map((s) => (s === upper ? joined : s));
}

/**
 * What to write in the slots of a bracket match that have no team yet: "Winner of semifinal 1".
 * One text for each empty slot. A match fed by nothing reads "To be decided".
 */
export function waitingFor(b: BracketMatch, all: BracketMatch[]): string[] {
  const byId = new Map(all.map((x) => [x.match.id, x]));
  const text = (f: BracketMatch['from'][number] | undefined): string => {
    const feeder = f && byId.get(f.id);
    if (!f || !feeder) return 'To be decided';
    const sides = feeder.match.sides.map((s) => s.competitor.short ?? s.competitor.name);
    // The name that match has above its own box, in the middle of a sentence.
    const name = feeder.label
      ? matchName(feeder.label).toLowerCase()
      : sides.length === 2 ? sides.join(' vs ') : 'an earlier match';
    return `${f.takes === 'winner' ? 'Winner' : 'Loser'} of ${name}`;
  };
  // A feeder has sent its team on once one of its sides stands in this match. The others fill the empty slots.
  // Going by "finished" alone would name the wrong feeder after a walkover, or while a match that is over still reads as live.
  const here = new Set(b.match.sides.map((s) => pageOf(s.competitor)));
  const pending = b.from.filter((f) => !byId.get(f.id)?.match.sides.some((s) => here.has(pageOf(s.competitor))));
  return Array.from({ length: Math.max(0, 2 - b.match.sides.length) }, (_, i) => text(pending[i]));
}

/* ---------- words ---------- */

// Liquipedia's name for each game's wiki, by the data source's short name for the game.
// King of Glory and Wild Rift are left out: their wiki names were not confirmed, and a wrong one is a dead link.
const WIKI: Record<string, string> = {
  'dota-2': 'dota2', 'cs-go': 'counterstrike', valorant: 'valorant', 'league-of-legends': 'leagueoflegends', ow: 'overwatch',
  rl: 'rocketleague', 'r6-siege': 'rainbowsix', 'cod-mw': 'callofduty', 'starcraft-2': 'starcraft2', 'starcraft-brood-war': 'starcraft',
  mlbb: 'mobilelegends', pubg: 'pubg', fifa: 'easportsfc',
};

/**
 * A link to Liquipedia's search for a name, in the right game's wiki. Null for a game with no wiki we know.
 * We only link there. Liquipedia's own data is not used anywhere on this site.
 */
export function liquipedia(gameSlug: string | null | undefined, name: string): string | null {
  const wiki = gameSlug ? WIKI[gameSlug] : undefined;
  return wiki ? `https://liquipedia.net/${wiki}/index.php?search=${encodeURIComponent(name)}` : null;
}

/** "1" in Dota 2 is "Position 1". Other roles are shown as given, with a capital. */
export function roleName(role: string | null | undefined): string | null {
  if (!role) return null;
  return /^\d$/.test(role) ? `Position ${role}` : role.charAt(0).toUpperCase() + role.slice(1);
}

/** "UA" → "Ukraine". The code itself when the browser does not know it. */
export function countryName(code: string | null | undefined): string | null {
  if (!code) return null;
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code; } catch { return code; }
}

/**
 * A player's country as a flag (2026-12-08): the flag's file in flag-icons ("ua") and the country's name, for hover and
 * screen readers. Null when there is no flag for the code: then the name is shown as words, as before.
 * Every two-letter code the browser names has a flag in flag-icons except those in NO_FLAG (a test checks the files).
 */
export function flagOf(code: string | null | undefined): { code: string; name: string } | null {
  if (!code || !/^[a-z]{2}$/i.test(code) || NO_FLAG.has(code.toUpperCase())) return null;
  const name = countryName(code);
  return name && name.toUpperCase() !== code.toUpperCase() ? { code: code.toLowerCase(), name } : null;
}
// Codes the browser names but flag-icons does not draw: old ones (SU, YU, DD, ...), special ones (UK, EU's EZ, AC, TA, ...),
// and test codes (XA, XB, ZZ). Found by the test beside this file, which fails when a new one appears.
const NO_FLAG = new Set(['AC', 'AN', 'BU', 'CQ', 'CS', 'DD', 'DY', 'EA', 'EZ', 'FX', 'HV', 'NH', 'QO', 'RH', 'SU', 'TA', 'TP', 'UK', 'VD', 'XA', 'XB', 'YD', 'YU', 'ZR', 'ZZ']);

/** "750000 United States Dollar" → "$750,000". Other currencies keep their name: "500,000 Euro". */
export function prizeText(prize: string | null | undefined): string | null {
  const [, amount, currency] = prize?.match(/^(\d+)\s+(.+)$/) ?? [];
  if (!amount) return prize || null;
  const number = Number(amount).toLocaleString('en-US');
  return currency === 'United States Dollar' ? `$${number}` : `${number} ${currency}`;
}

/** An event's stages in the order they are played. Groups of one kind ("Group A", "Group B") stay together, by letter: they start hours apart. */
export function stageOrder<S extends { name: string; startsAt: string | null }>(stages: S[]): S[] {
  const kind = (s: S) => s.name.replace(/\s+\S$/, '').toLowerCase();
  const first = new Map<string, string>();
  for (const s of stages) {
    const at = s.startsAt ?? '';
    if (!first.has(kind(s)) || at < (first.get(kind(s)) as string)) first.set(kind(s), at);
  }
  return [...stages].sort((a, b) => (kind(a) === kind(b) ? a.name.localeCompare(b.name) : (first.get(kind(a)) as string).localeCompare(first.get(kind(b)) as string) || kind(a).localeCompare(kind(b))));
}
