// Tests the home page logic against the saved PandaScore samples.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NOTHING, teamCard, toggleEvent, togglePlayer, toggleTeam, type Following } from './following';
import { addDays, dayKey, dayName, dayOrDate, dayRange, shortDate, until } from './format';
import { GAMES, eventRows, eventStage, finishedEvents, followRows, formatLabel, gameCode, gameLabel, gameMark, isTop, justEnded, languageName, liveCounts, liveGame, liveRoom, lost, nextUp, onAir, overlay, scheduleGroups, seriesLength, shownGame, splitLive, stageLabel, streamOn, streamText, suggestTeams, tabOrder, upcomingEvents, visibleRows, watchLinks } from './home';
import { pastSeriesToEvents, seriesToEvents, toMatch } from './pandascore/normalize';
import type { RawMatch, RawSerieFull } from './pandascore/raw';
import type { EventSummary, Match } from './types';

/**
 * Makes `game` one of the visitor's, as following a team in it does (games are not followed directly since Phase 9b).
 * The team plays in none of the sample matches, so only its game counts.
 */
const fanOf = (game: string, f: Following = NOTHING): Following =>
  toggleTeam(f, { id: 999_000_000 + f.teams.length, name: `A ${game} team`, short: null, logo: null, logoDark: null, game });
const load = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../fixtures/pandascore/${name}`, import.meta.url), 'utf8')) as T;

const CAPTURED = new Date('2026-12-06T00:33:00Z');
const running = load<RawMatch[]>('matches-running.json').map(toMatch);
const upcoming = load<RawMatch[]>('matches-upcoming.json').map(toMatch);
const past = load<RawMatch[]>('matches-past.json').map(toMatch);
const day = load<RawMatch[]>('matches-day.json').map(toMatch);
/** When the running-events sample was captured. */
const EVENTS_AT = new Date('2026-12-06T19:08:00Z');
/** Events of every size. The page shows the bigger ones, and any the visitor follows. */
const events = seriesToEvents(load<RawSerieFull[]>('series-running.json'), EVENTS_AT);
const event = (league: string) => events.find((e) => e.league === league) as EventSummary;
/** Coming matches and latest results of two Call of Duty teams: Cloud9 New York and Vancouver Surge. */
const teamNext = load<RawMatch[]>('teams-upcoming.json').map(toMatch);
const teamLast = load<RawMatch[]>('teams-past.json').map(toMatch);

describe('labels', () => {
  it('names games the way the tabs do, and leaves unknown games alone', () => {
    expect(gameLabel('Counter-Strike')).toBe('CS2');
    expect(gameCode('Call of Duty')).toBe('CoD');
    expect(gameLabel('Some New Game')).toBe('Some New Game');
  });

  it('describes stages', () => {
    expect(stageLabel(['Playoffs'])).toBe('Playoffs');
    expect(stageLabel(['Group D'])).toBe('Group D');
    expect(stageLabel(['Group A', 'Group B', 'Group C'])).toBe('Group Stage');
    expect(stageLabel(['Group A', 'Playoffs'])).toBe('Group A · Playoffs');
    expect(stageLabel(['Group A', 'Group B', 'Playoffs'])).toBe('Group Stage · Playoffs');
    expect(stageLabel(['Group Stage', 'Group A', 'Group B'])).toBe('Group Stage');
  });

  it('names languages, and leaves an unknown code alone', () => {
    expect(languageName('en')).toBe('English');
    expect(languageName('uk')).toBe('Ukrainian');
    expect(languageName('??')).toBe('??');
  });

  it('offers the official stream, plus the same language on other sites', () => {
    // The CS2 major: official on Twitch, also listed on YouTube in English, and in Russian, Portuguese, and Turkish.
    const major = [...past, ...day].find((m) => m.event.league === 'PGL Major' && m.streams.length > 3) as Match;
    const { main, more } = watchLinks(major);
    expect(main).toMatchObject({ official: true, host: 'twitch.tv', language: 'en' });
    expect(more.map((s) => [s.host, s.language])).toEqual([['youtube.com', 'en']]);
    expect(streamText(major)).toBe('Twitch · English');
    // Several English channels on one site are not repeated.
    const many = [...upcoming, ...day].find((m) => m.streams.filter((s) => s.host === 'twitch.tv' && s.language === 'en').length > 2) as Match;
    expect(watchLinks(many).more.some((s) => s.host === 'twitch.tv')).toBe(false);
    expect(watchLinks({ ...major, streams: [] })).toEqual({ main: null, more: [] });
  });

  it('links each other site once, and leaves other languages out', () => {
    const major = [...past, ...day].find((m) => m.event.league === 'PGL Major' && m.streams.length > 3) as Match;
    const [official] = major.streams;
    const on = (host: string, language: string, n: number) => ({ ...official, official: false, host, language, url: `https://${host}/channel${n}` });
    const streams = [official, on('youtube.com', 'en', 1), on('youtube.com', 'en', 2), on('kick.com', 'ru', 3), on('kick.com', 'en', 4), on('twitch.tv', 'en', 5)];
    const { more } = watchLinks({ ...major, streams });
    expect(more.map((s) => s.url)).toEqual(['https://youtube.com/channel1', 'https://kick.com/channel4']);
  });

  it('describes formats', () => {
    const m = running[0];
    expect(formatLabel({ ...m, format: { type: 'best_of', games: 5 } })).toBe('Best of 5');
    expect(formatLabel({ ...m, format: { type: 'first_to', games: 3 } })).toBe('First to 3');
  });
});

describe('live matches', () => {
  it('counts live matches per game', () => {
    const counts = liveCounts(running);
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(running.length);
    expect(counts['Call of Duty']).toBe(2);
    expect(counts['Valorant']).toBe(3);
  });

  it('splits live matches into featured, cards, and the compact list', () => {
    const { count, top, low } = splitLive(running, null);
    expect(count).toBe(running.length);
    expect(top.length + low.length).toBe(count);
    expect(top.every((m) => isTop(m) && m.sides.length === 2)).toBe(true);
    expect(low.every((m) => !isTop(m) || m.sides.length < 2)).toBe(true);
    const ranks = top.map((m) => 'sab'.indexOf(m.tier as string));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('keeps the same order when the list arrives shuffled', () => {
    const a = splitLive(running, null).top.map((m) => m.id);
    const b = splitLive([...running].reverse(), null).top.map((m) => m.id);
    expect(b).toEqual(a);
  });

  it('narrows to one game', () => {
    const { count, top } = splitLive(running, 'Call of Duty');
    expect(count).toBe(2);
    expect(top.map((m) => m.id).sort()).toEqual([1834890, 1834891]);
    expect(splitLive(running, 'PUBG').count).toBe(0);
  });

  it('knows which game of a series is being played', () => {
    const cod = running.find((m) => m.id === 1834890) as Match;
    expect(liveGame(cod)).toBe(4);
    const between = { ...cod, games: cod.games.map((g) => (g.status === 'live' ? { ...g, status: 'upcoming' as const } : g)) };
    expect(liveGame(between)).toBe(4);
  });

  it('shows only the games a series can need', () => {
    // PandaScore lists 7 rows for this "first to 3", and 9 for this "first to 4".
    const ft3 = upcoming.find((m) => m.id === 1834953) as Match;
    const ft4 = upcoming.find((m) => m.id === 1834964) as Match;
    expect([ft3.format, ft3.games.length]).toEqual([{ type: 'first_to', games: 3 }, 7]);
    expect(seriesLength(ft3)).toBe(5);
    expect(seriesLength(ft4)).toBe(7);
    // More than that only when more have been played (a drawn game does not count toward the target).
    const long = { ...ft3, games: ft3.games.map((g, i) => (i < 6 ? { ...g, status: 'finished' as const } : g)) };
    expect(seriesLength(long)).toBe(6);
    const bo5 = running.find((m) => m.id === 1834890) as Match;
    expect(seriesLength(bo5)).toBe(5);
    expect(seriesLength({ ...bo5, games: [] })).toBe(5);
  });

  it('finds the next bigger match', () => {
    const next = nextUp(upcoming, null, CAPTURED);
    expect(next).not.toBeNull();
    expect(next?.status).toBe('upcoming');
    expect(isTop(next as Match)).toBe(true);
    expect(Date.parse(next?.startsAt as string)).toBeGreaterThan(CAPTURED.getTime() - 30 * 60_000);
    expect(nextUp(upcoming, 'No Such Game', CAPTURED)).toBeNull();
  });

  it('picks the match for the "Up next" card: followed first, then the earliest bigger match with both sides known', () => {
    const base = upcoming.find((m) => m.sides.length === 2 && m.sides.every((s) => s.competitor.kind === 'team')) as Match;
    const at = (minutes: number) => new Date(CAPTURED.getTime() + minutes * 60_000).toISOString();
    const make = (id: number, minutes: number, tier: Match['tier'], more: Partial<Match> = {}): Match => ({ ...base, id, status: 'upcoming', startsAt: at(minutes), tier, ...more });
    const small = make(1, 20, 'd');
    const later = make(2, 90, 's');
    const sooner = make(3, 60, 'b');
    // The earliest bigger match, not the biggest one. A small match is passed over.
    expect(nextUp([later, small, sooner], null, CAPTURED)?.id).toBe(3);
    // Two that start together: the higher tier.
    expect(nextUp([make(4, 60, 'b'), make(5, 60, 's')], null, CAPTURED)?.id).toBe(5);
    // A followed team's match wins, even a small and later one.
    const own = { ...base.sides[0].competitor, id: 987_654_321, name: 'Followed Team' };
    const mine = make(6, 300, 'd', { sides: [{ ...base.sides[0], competitor: own }, base.sides[1]] });
    const f = toggleTeam(NOTHING, teamCard(own, mine.game.name));
    expect(nextUp([later, sooner, mine], null, CAPTURED, f)?.id).toBe(6);
    // One side still to be decided: there is no card to draw. Over half an hour late: passed over. Up to that, still shown.
    expect(nextUp([make(7, 60, 's', { sides: base.sides.slice(0, 1) })], null, CAPTURED)).toBeNull();
    expect(nextUp([make(8, -31, 's')], null, CAPTURED)).toBeNull();
    expect(nextUp([make(9, -29, 's')], null, CAPTURED)?.id).toBe(9);
    // Live and finished matches never count, and nothing but small matches means no card.
    expect(nextUp([make(10, 5, 's', { status: 'live' }), make(11, 5, 's', { status: 'finished' }), small], null, CAPTURED)).toBeNull();
  });

  describe('a match that has just ended', () => {
    const [a, b, c] = running;
    const as = (m: Match, status: Match['status']): Match => ({ ...m, status });
    const none = new Set<number>();

    it('is one that a slower list still shows as live after it has left the live list', () => {
      // The day's list still has all three as live. The live list has moved on without the first.
      expect(justEnded([b, c], [a, b, c], none)).toEqual([a.id]);
      expect(justEnded([a, b, c], [a, b, c], none)).toEqual([]);
    });

    it('is also one this page saw live that a slower list still shows as not started', () => {
      const stale = as(a, 'upcoming');
      expect(justEnded([b], [stale], new Set([a.id]))).toEqual([a.id]);
      // A match that has simply not started yet is left alone.
      expect(justEnded([b], [stale], none)).toEqual([]);
    });

    it('is not asked for once the slower list has caught up, and never twice', () => {
      expect(justEnded([b], [as(a, 'finished')], new Set([a.id]))).toEqual([]);
      expect(justEnded([b], [as(a, 'canceled')], new Set([a.id]))).toEqual([]);
      // The same match can be in the day's list and in the followed teams' list.
      expect(justEnded([], [a, a, b, b], none)).toEqual([a.id, b.id]);
    });

    it('stops at ten, so a live list that comes back empty by mistake cannot start a burst of requests', () => {
      const fifteen = Array.from({ length: 15 }, (_, i) => ({ ...a, id: 9000 + i }));
      expect(justEnded([], fifteen, none)).toEqual(fifteen.slice(0, 10).map((m) => m.id));
      expect(justEnded([], fifteen, none, 3)).toHaveLength(3);
    });

    it('puts its final result over the slower list, and a live copy over both', () => {
      const final = as(a, 'finished');
      expect(overlay([a, b], [final]).map((m) => m.status)).toEqual(['finished', 'live']);
      // If the match shows up in the live list again, the live copy wins: it is listed last.
      expect(overlay([as(a, 'upcoming')], [final, a])[0].status).toBe('live');
    });
  });
});

describe('schedule', () => {
  it('marks the loser of a finished match by the winner, not the score', () => {
    const done = past.find((m) => m.status === 'finished' && m.winner === 1) as Match;
    expect(lost(done, 0)).toBe(true);
    expect(lost(done, 1)).toBe(false);
    expect(lost(running[0], 0)).toBe(false);
  });

  it('groups a day by event, every tier included', () => {
    const groups = scheduleGroups(day, { game: null });
    expect(groups.length).toBeGreaterThan(2);
    const listed = groups.flatMap((g) => g.matches);
    // Smaller events are listed too (Collin, 2026-12-08: no Tier 2 switch).
    expect(listed.some((m) => !isTop(m))).toBe(true);
    expect(listed.every((m) => m.sides.length > 0)).toBe(true);
    expect(new Set(groups.map((g) => g.id)).size).toBe(groups.length);
    expect(listed.length + groups.reduce((n, g) => n + g.undecided, 0)).toBe(day.length);
    for (const g of groups) expect(g.matches.map((m) => m.startsAt)).toEqual([...g.matches.map((m) => m.startsAt)].sort());
  });

  it('puts events with a live match first, then orders by tier', () => {
    const groups = scheduleGroups(day, { game: null });
    const liveFlags = groups.map((g) => g.live);
    expect(liveFlags).toEqual([...liveFlags].sort((a, b) => Number(b) - Number(a)));
    const quiet = groups.filter((g) => !g.live).map((g) => 'sabcd'.indexOf(g.tier as string));
    expect(quiet).toEqual([...quiet].sort((a, b) => a - b));
  });

  it('puts a bigger event above a smaller one when both are on at once, but a smaller live one above a bigger one still to come', () => {
    const base = day.find((m) => m.sides.length === 2) as Match;
    const one = (id: number, status: Match['status'], tier: Match['tier'], startsAt: string): Match =>
      ({ ...base, id, status, tier, startsAt, game: { ...base.game, name: 'Dota 2' }, event: { ...base.event, id } });
    const order = (list: Match[]) => scheduleGroups(list, { game: null }).map((g) => g.id);
    // Both live: the tier 1 event leads, though the tier 2 one began first.
    expect(order([one(1, 'live', 'c', '2026-12-08T12:00:00Z'), one(2, 'live', 'a', '2026-12-08T13:00:00Z')])).toEqual([2, 1]);
    // Neither started yet: the same.
    expect(order([one(1, 'upcoming', 'd', '2026-12-08T12:00:00Z'), one(2, 'upcoming', 's', '2026-12-08T18:00:00Z')])).toEqual([2, 1]);
    // Only the smaller one is on now: it leads until the bigger one starts.
    expect(order([one(1, 'live', 'c', '2026-12-08T12:00:00Z'), one(2, 'upcoming', 'a', '2026-12-08T18:00:00Z')])).toEqual([1, 2]);
  });

  it('lists every match of the day, and only one game\'s when a tab is chosen', () => {
    const count = (game: string | null) => scheduleGroups(day, { game }).reduce((n, g) => n + g.matches.length + g.undecided, 0);
    expect(count(null)).toBe(day.length);
    expect(count('Dota 2')).toBe(day.filter((m) => m.game.name === 'Dota 2').length);
    expect(count('Dota 2')).toBeLessThan(count(null));
  });

  it('leaves out canceled and postponed matches', () => {
    const off = [{ ...day[0], id: 1, status: 'canceled' as const }, { ...day[0], id: 2, status: 'postponed' as const }];
    expect(scheduleGroups(off, { game: null })).toEqual([]);
  });

  it('counts matches with no teams yet, without listing them', () => {
    const open = upcoming.filter((m) => m.sides.length === 0);
    expect(open.length).toBeGreaterThan(0);
    const groups = scheduleGroups(open, { game: null });
    expect(groups.every((g) => g.matches.length === 0)).toBe(true);
    expect(groups.reduce((n, g) => n + g.undecided, 0)).toBe(open.length);
  });

  it('shortens a long event to its unfinished matches and the last results', () => {
    const base = past.find((m) => m.status === 'finished') as Match;
    const make = (id: number, status: Match['status']): Match => ({ ...base, id, status, startsAt: new Date(CAPTURED.getTime() + id * 60_000).toISOString() });
    const long = [...Array.from({ length: 8 }, (_, i) => make(i, 'finished')), make(8, 'live'), make(9, 'upcoming'), make(10, 'upcoming')];
    const shown = visibleRows(long, false);
    expect(shown.map((m) => m.id)).toEqual([5, 6, 7, 8, 9, 10]);
    expect(visibleRows(long, true)).toHaveLength(11);
    expect(visibleRows(long.slice(0, 7), false)).toHaveLength(7);
  });

  it('prefers the live copy of a match', () => {
    const live = running.find((m) => m.id === 1834890) as Match;
    const stale = { ...live, sides: live.sides.map((s) => ({ ...s, score: 0 })) };
    const merged = overlay([stale, past[0]], [live]);
    expect(merged[0].sides.map((s) => s.score)).toEqual([1, 2]);
    expect(merged[1]).toBe(past[0]);
  });
});

describe('big events', () => {
  it('says where each event is right now', () => {
    expect(eventStage(event('Call of Duty League'), EVENTS_AT)).toBe('Group Stage');
    expect(eventStage(event('DreamLeague'), EVENTS_AT)).toBe('Group Stage');
    // The major is between its last group stage and its playoffs.
    expect(eventStage(event('PGL Major'), EVENTS_AT)).toMatch(/^Playoffs from .*10/);
    // Once the last stage is over, it just names that stage.
    expect(eventStage(event('PGL Major'), new Date('2026-12-20T00:00:00Z'))).toBe('Playoffs');
  });

  it('treats a stage with no end date as on now, but not forever', () => {
    const dl = event('DreamLeague');
    const open = { ...dl, stages: dl.stages.map((s) => (s.name === 'Group Stage' ? { ...s, endsAt: null } : s)) };
    expect(eventStage(open, EVENTS_AT)).toBe('Group Stage');
    const alone = { ...open, stages: open.stages.filter((s) => s.name === 'Group Stage') };
    // Months later it no longer counts as on now. The label falls back to the last stage's name.
    expect(eventStage(alone, new Date('2027-03-01T00:00:00Z'))).toBe('Group Stage');
    expect(eventStage({ ...open, stages: [...alone.stages, { id: 1, name: 'Finals', startsAt: '2027-03-05T10:00:00Z', endsAt: null }] }, new Date('2027-03-01T00:00:00Z'))).toMatch(/^Finals from /);
  });

  it('shows only the bigger events to someone who follows nothing', () => {
    expect(events.some((e) => !isTop(e))).toBe(true);
    expect(eventRows(events, running, null).every(isTop)).toBe(true);
  });

  it('orders by tier and counts live matches', () => {
    const rows = eventRows(events, running, null);
    const ranks = rows.map((e) => 'sabcd'.indexOf(e.tier as string));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(rows.find((e) => e.league === 'Call of Duty League')?.live).toBe(2);
    expect(eventRows(events, running, 'Call of Duty').every((e) => e.game.name === 'Call of Duty')).toBe(true);
  });
});

describe('the Events card: Upcoming and Finished (2026-12-16)', () => {
  /** When the past-events sample was captured (scripts/verify-events.mjs). */
  const PAST_AT = new Date('2026-12-16T09:30:00Z');
  const ended = pastSeriesToEvents(load<RawSerieFull[]>('series-past.json'));
  const coming = seriesToEvents(load<RawSerieFull[]>('series-upcoming.json'), EVENTS_AT);

  it('shows only the biggest events starting in the next two weeks, soonest first', () => {
    expect(coming.some((e) => e.tier !== 's')).toBe(true);
    expect(upcomingEvents(coming, EVENTS_AT).map((e) => e.name)).toEqual(['RLCS Club Championship Kick-Off 2027', 'Call of Duty League Major 1 Qualifiers 2027']);
    // The Call of Duty League Championship is tier s too, but seven months away.
    expect(coming.some((e) => e.name.startsWith('Call of Duty League Championship') && e.tier === 's')).toBe(true);
    // Two weeks, to the minute.
    const at = (iso: string) => ({ ...coming[0], tier: 's' as const, startsAt: iso });
    expect(upcomingEvents([at('2026-12-20T19:08:00Z')], EVENTS_AT)).toHaveLength(1);
    expect(upcomingEvents([at('2026-12-20T19:09:00Z')], EVENTS_AT)).toHaveLength(0);
  });

  it('shows the bigger events that ended in the last three days, the most recently ended first', () => {
    expect(ended.some((e) => !isTop(e))).toBe(true);
    expect(finishedEvents(ended, PAST_AT).map((e) => e.name)).toEqual([
      'Red Bull Home Ground 2026',
      'Call of Duty League Kickoff Classic 2027',
      'DreamLeague Season 30 2026',
      'RLCS Club Championship Kick-Off 2027',
      'PGL Major Singapore 2026',
      'IntoTheTV x SOOP SC2 League Premier #2 2026',
    ]);
    // At 22:00 on Dec 16 DreamLeague (ended 22:18 on Dec 13) is still in its three days; RLCS (21:34) is not.
    expect(finishedEvents(ended, new Date('2026-12-16T22:00:00Z')).map((e) => e.name)).toEqual(['Red Bull Home Ground 2026', 'Call of Duty League Kickoff Classic 2027', 'DreamLeague Season 30 2026']);
    // An event that has not ended yet is not finished.
    expect(finishedEvents([{ ...ended[0], tier: 's', endsAt: '2026-12-16T10:00:00Z' }], PAST_AT)).toEqual([]);
  });
});

describe('with a follow list', () => {
  /** A smaller live Valorant match: Elevate against Mafiosos. Hidden in "Also live" for everyone else. */
  const small = running.find((m) => m.id === 1830773) as Match;
  const elevate = teamCard(small.sides[0].competitor, small.game.name);

  it('puts followed games first in the tabs', () => {
    const tabs = ['Counter-Strike', 'LoL', 'Dota 2', 'Valorant'];
    expect(tabOrder(tabs, fanOf('Counter-Strike', fanOf('Dota 2')))).toEqual(['Counter-Strike', 'Dota 2', 'LoL', 'Valorant']);
    expect(tabOrder(tabs, NOTHING)).toEqual(tabs);
    // Following a team puts its game first too.
    expect(tabOrder(tabs, toggleTeam(NOTHING, { ...elevate, game: 'Dota 2' }))).toEqual(['Dota 2', 'Counter-Strike', 'LoL', 'Valorant']);
  });

  it('features a followed team that is live, even in a small event', () => {
    expect(splitLive(running, null).top.map((m) => m.id)).not.toContain(small.id);
    const { top, low, count } = splitLive(running, null, toggleTeam(NOTHING, elevate));
    expect(top[0].id).toBe(small.id);
    expect(low.map((m) => m.id)).not.toContain(small.id);
    expect(top.length + low.length).toBe(count);
  });

  it('puts a followed game ahead of a bigger event in another game', () => {
    const cs = { ...small, id: 1, game: { ...small.game, name: 'Counter-Strike' }, tier: 'b' as const };
    const dota = { ...small, id: 2, game: { ...small.game, name: 'Dota 2' }, tier: 's' as const };
    expect(splitLive([cs, dota], null).top.map((m) => m.id)).toEqual([2, 1]);
    expect(splitLive([cs, dota], null, fanOf('Counter-Strike')).top.map((m) => m.id)).toEqual([1, 2]);
  });

  describe('the featured card', () => {
    const live = (id: number, game: string, tier: Match['tier']): Match => ({ ...small, id, tier, game: { ...small.game, name: game } });
    const codBig = live(1, 'Call of Duty', 's');
    const csSmall = live(2, 'Counter-Strike', 'c');
    const csSmaller = live(3, 'Counter-Strike', 'd');
    const all = [csSmaller, codBig, csSmall];
    const cs = fanOf('Counter-Strike');
    const ids = (list: Match[]) => list.map((m) => m.id);

    it('goes to a small match in the visitor\'s game when their games have nothing bigger on', () => {
      // Someone who follows nothing sees the big match featured, and the small ones under "Also live".
      const plain = splitLive(all, null);
      expect([ids(plain.top), ids(plain.low)]).toEqual([[1], [2, 3]]);
      // Only the best small match is moved up. The big match in the other game keeps a card, below it.
      const mine = splitLive(all, null, cs);
      expect([ids(mine.top), ids(mine.low)]).toEqual([[2, 1], [3]]);
    });

    it('stays with a bigger match in the visitor\'s game, and then no small match is moved up', () => {
      const mine = splitLive([...all, live(4, 'Counter-Strike', 'b')], null, cs);
      expect([ids(mine.top), ids(mine.low)]).toEqual([[4, 1], [2, 3]]);
    });

    it('is filled by another game when the visitor\'s games have nothing on', () => {
      expect(ids(splitLive([codBig], null, cs).top)).toEqual([1]);
      // A match with only one team known cannot be featured.
      const half = { ...csSmall, id: 5, sides: [csSmall.sides[0]] };
      const mine = splitLive([codBig, half], null, cs);
      expect([ids(mine.top), ids(mine.low)]).toEqual([[1], [5]]);
    });

    it('counts the game of a followed team, with no game picked', () => {
      const team = { id: 999, name: 'Some Team', short: null, logo: null, logoDark: null, game: 'Counter-Strike' };
      expect(ids(splitLive(all, null, toggleTeam(NOTHING, team)).top)).toEqual([2, 1]);
    });

    it('goes to the best lower-tier match when nothing bigger is live, so it is never left to the next big match (Phase 9b)', () => {
      // Only lower tiers live: the C-tier match takes the card, the D-tier one stays under "Also live".
      const lower = splitLive([csSmaller, csSmall], null);
      expect([ids(lower.top), ids(lower.low)]).toEqual([[2], [3]]);
      // In a game tab too.
      expect(ids(splitLive([csSmaller, csSmall], 'Counter-Strike').top)).toEqual([2]);
      // Once a bigger match is live, it has the card, and no lower-tier match is moved up.
      expect([ids(splitLive(all, null).top), ids(splitLive(all, null).low)]).toEqual([[1], [2, 3]]);
      // A match with only one team known still cannot be featured.
      const half = { ...csSmall, id: 5, sides: [csSmall.sides[0]] };
      expect([ids(splitLive([half], null).top), ids(splitLive([half], null).low)]).toEqual([[], [5]]);
    });
  });

  describe('the room for live matches (Phase 7c)', () => {
    // Each made-up match has its own two teams and its own event, so following one follows nothing else.
    const side = (s: Match['sides'][number], id: number) => ({ ...s, competitor: { ...s.competitor, id, name: `Team ${id}` } });
    const make = (id: number, game: string, tier: Match['tier']): Match => ({
      ...small, id, status: 'live', tier, startsAt: `2026-12-07T10:${String(id).padStart(2, '0')}:00Z`,
      game: { ...small.game, name: game }, event: { ...small.event, id: 1000 + id },
      sides: [side(small.sides[0], id * 10), side(small.sides[1], id * 10 + 1)],
    });
    /** 2026-12-07 at 11:20: 19 live. CS2 12, Dota 2 5, Valorant 2. Eight bigger matches and eleven lower-tier ones. */
    const busy = [
      ...[1, 2, 3, 4, 5].map((id) => make(id, 'Counter-Strike', 'b')),
      ...[6, 7, 8, 9, 10, 11, 12].map((id) => make(id, 'Counter-Strike', 'c')),
      make(13, 'Dota 2', 'a'), make(14, 'Dota 2', 'a'),
      ...[15, 16, 17].map((id) => make(id, 'Dota 2', 'd')),
      make(18, 'Valorant', 's'), make(19, 'Valorant', 'c'),
    ];
    const room = (live: Match[], narrow: boolean, f = NOTHING, game: string | null = null) => {
      const { top, low } = splitLive(live, game, f);
      return liveRoom(top, low, f, narrow);
    };
    const behind = (r: ReturnType<typeof room>) => r.moreCards.length + r.moreRows.length;

    it('shows everything on a desktop when little is live, as before', () => {
      // The featured card, two more cards, and three lower-tier rows: all of it fits, and there is no line.
      const few = [make(1, 'Counter-Strike', 's'), make(2, 'Counter-Strike', 'a'), make(3, 'Dota 2', 'b'), ...[4, 5, 6].map((id) => make(id, 'Dota 2', 'c'))];
      const r = room(few, false);
      expect([r.cards.map((m) => m.id), r.rows.map((m) => m.id), behind(r), r.byGame]).toEqual([[2, 3], [4, 5, 6], 0, []]);
      expect(behind(room(few.slice(0, 1), false))).toBe(0);
      expect(behind(room(few.slice(0, 1), true))).toBe(0);
    });

    it('puts every other match behind the line on a phone, even one', () => {
      const r = room([make(1, 'Counter-Strike', 's'), make(2, 'Dota 2', 'c')], true);
      expect([r.cards, r.rows, r.moreRows.map((m) => m.id)]).toEqual([[], [], [2]]);
    });

    it('caps a busy hour at two cards and three rows on a desktop, and none on a phone', () => {
      const wide = room(busy, false);
      expect([wide.cards.length, wide.rows.length, behind(wide)]).toEqual([2, 3, 13]);
      // The featured card is the Valorant s-tier match; the cards are the next biggest, the two Dota 2 a-tier matches.
      expect(wide.cards.map((m) => m.id)).toEqual([13, 14]);
      expect(wide.byGame.reduce((n, g) => n + g.count, 0)).toBe(13);
      const narrow = room(busy, true);
      expect([narrow.cards.length, narrow.rows.length, behind(narrow)]).toEqual([0, 0, 18]);
      expect(narrow.byGame).toEqual([{ name: 'Counter-Strike', count: 12 }, { name: 'Dota 2', count: 5 }, { name: 'Valorant', count: 1 }]);
    });

    it('never hides a followed match behind the line', () => {
      // Two followed matches: one gets the featured card, the other a card of its own, on a phone too.
      const f = toggleTeam(toggleTeam(NOTHING, teamCard(busy[8].sides[0].competitor, 'Counter-Strike')), teamCard(busy[16].sides[1].competitor, 'Dota 2'));
      for (const narrow of [true, false]) {
        const { top, low } = splitLive(busy, null, f);
        const r = liveRoom(top, low, f, narrow);
        expect(top[0].id).toBe(9);
        expect(r.cards.map((m) => m.id)).toContain(17);
        expect([...r.moreCards, ...r.moreRows].map((m) => m.id)).not.toContain(17);
        expect(r.cards.length + r.rows.length + behind(r)).toBe(18);
      }
    });

    it('with a game tab chosen, counts only that game', () => {
      const r = room(busy, true, NOTHING, 'Dota 2');
      expect(r.byGame).toEqual([{ name: 'Dota 2', count: 4 }]);
    });

    it('lists games with the same count in tab order', () => {
      const r = room([make(1, 'Valorant', 's'), make(2, 'Valorant', 'c'), make(3, 'Dota 2', 'c')], true);
      expect(r.byGame.map((g) => g.name)).toEqual(['Dota 2', 'Valorant']);
    });
  });

  it('puts the visitor\'s games ahead of a live event in another game', () => {
    const one = (id: number, game: string, status: Match['status'], tier: Match['tier']): Match =>
      ({ ...small, id, status, tier, game: { ...small.game, name: game }, event: { ...small.event, id } });
    const all = [one(1, 'Call of Duty', 'live', 's'), one(2, 'Dota 2', 'upcoming', 'b'), one(3, 'Dota 2', 'live', 'b'), one(4, 'LoL', 'upcoming', 'a')];
    const order = (following = NOTHING) => scheduleGroups(all, { game: null, following }).map((g) => g.id);
    // Someone who follows nothing: live events first, then by size.
    expect(order()).toEqual([1, 3, 4, 2]);
    // Dota 2 first, its live event leading. Then the rest, live first.
    expect(order(fanOf('Dota 2'))).toEqual([3, 2, 1, 4]);
    // Following a Dota 2 team does the same.
    expect(order(toggleTeam(NOTHING, { id: 999, name: 'Some Team', short: null, logo: null, logoDark: null, game: 'Dota 2' }))).toEqual([3, 2, 1, 4]);
  });

  it('moves a followed team\'s smaller event to the top of the schedule', () => {
    // A small Counter-Strike match from the day sample: Iowa Stormboar against Desi Boyz.
    const low = day.find((m) => m.id === 1848679) as Match;
    expect(isTop(low)).toBe(false);
    // Without a follow it is listed, below the bigger events.
    const plain = scheduleGroups(day, { game: null }).map((g) => g.id);
    expect(plain.indexOf(low.event.id)).toBeGreaterThan(0);
    const following = toggleTeam(NOTHING, teamCard(low.sides[0].competitor, low.game.name));
    const groups = scheduleGroups(day, { game: null, following });
    const mine = groups.find((g) => g.id === low.event.id);
    // The whole event is listed, the followed match among the rest (nothing is hidden any more).
    expect(mine?.matches.map((m) => m.id)).toContain(low.id);
    expect(mine?.matches.length).toBe(day.filter((m) => m.event.id === low.event.id && m.sides.length > 0).length);
    expect(mine?.interest).toBe(0);
    // It comes first. Then the other Counter-Strike events, because following the team makes that game the visitor's.
    expect(groups[0].id).toBe(low.event.id);
    const levels = groups.map((g) => g.interest);
    expect(levels).toEqual([...levels].sort());
    expect(groups.filter((g) => g.interest === 1).length).toBeGreaterThan(0);
    expect(groups.every((g) => (g.interest === 1) === (g.game === 'Counter-Strike' && g.id !== low.event.id))).toBe(true);
    // Everyone else still sees the same schedule as before.
    expect(scheduleGroups(day, { game: null, following: NOTHING })).toEqual(scheduleGroups(day, { game: null }));
  });

  it('adds a followed smaller event to Big events, at the top', () => {
    const smallEvent = events.find((e) => !isTop(e)) as EventSummary;
    expect(eventRows(events, running, null).every(isTop)).toBe(true);
    const rows = eventRows(events, running, null, toggleEvent(NOTHING, { id: smallEvent.id, name: smallEvent.name, league: smallEvent.league, logo: null, game: smallEvent.game.name }));
    expect(rows[0]).toMatchObject({ id: smallEvent.id, followed: true });
    expect(rows.slice(1).every((e) => isTop(e) && !e.followed)).toBe(true);
  });

  it('moves an event up when the visitor\'s teams play in it, the more of them the higher', () => {
    const plain = eventRows(events, running, null);
    const last = plain[plain.length - 1];
    const smallEvent = events.find((e) => !isTop(e)) as EventSummary;
    const at = (m: Match, e: EventSummary): Match => ({ ...m, event: { ...m.event, id: e.id } });
    const both = toggleTeam(toggleTeam(NOTHING, elevate), teamCard(small.sides[1].competitor, small.game.name));
    // Both teams play in the last of the big events, twice. One of them also plays in a small event.
    const known = [at(small, last), at({ ...small, id: 1 }, last), at({ ...small, id: 2, sides: [small.sides[0]] }, smallEvent)];
    const rows = eventRows(events, running, null, both, known);
    // A team that plays two matches in an event counts once. The small event shows because a followed team is in it.
    expect(rows.slice(0, 2).map((e) => [e.id, e.mine])).toEqual([[last.id, 2], [smallEvent.id, 1]]);
    expect(rows.slice(2).every((e) => e.mine === 0 && isTop(e))).toBe(true);
    expect(rows.map((e) => e.id).sort()).toEqual([...plain.map((e) => e.id), smallEvent.id].sort());
    // An event the visitor follows still comes before all of that.
    const first = plain[0];
    const starredToo = toggleEvent(both, { id: first.id, name: first.name, league: first.league, logo: null, game: first.game.name });
    expect(eventRows(events, running, null, starredToo, known).slice(0, 3).map((e) => e.id)).toEqual([first.id, last.id, smallEvent.id]);
    // With nothing known about where they play, following a team changes only the order by game.
    expect(eventRows(events, running, null, both, []).every((e) => e.mine === 0 && isTop(e))).toBe(true);
  });

  it('counts the team of a followed player for Big events, the same as the schedule does', () => {
    const smallEvent = events.find((e) => !isTop(e)) as EventSummary;
    const team = small.sides[0].competitor;
    // Only a player is followed. Their team is a side of a match in a small event.
    const fan = togglePlayer(NOTHING, { id: 77, name: 'someone', realName: null, photo: null, game: small.game.name, team: { id: team.id, name: team.name } });
    const known = [{ ...small, event: { ...small.event, id: smallEvent.id } }];
    expect(eventRows(events, running, null, fan, known).find((e) => e.id === smallEvent.id)).toMatchObject({ mine: 1 });
    // A player on some other team changes nothing.
    const other = togglePlayer(NOTHING, { id: 78, name: 'another', realName: null, photo: null, game: small.game.name, team: { id: 999999, name: 'Elsewhere' } });
    expect(eventRows(events, running, null, other, known).some((e) => e.id === smallEvent.id)).toBe(false);
  });

  it('puts a big event with no start date after the ones that have one', () => {
    const plain = eventRows(events, running, null);
    // Two neighbours that only the start date tells apart.
    const at = plain.findIndex((e, i) => i > 0 && e.tier === plain[i - 1].tier && e.live === plain[i - 1].live);
    expect(at).toBeGreaterThan(0);
    const [early, late] = [plain[at - 1], plain[at]];
    const undated = eventRows(events.map((e) => (e.id === early.id ? { ...e, startsAt: null } : e)), running, null).map((e) => e.id);
    expect(undated.indexOf(early.id)).toBeGreaterThan(undated.indexOf(late.id));
  });

  it('puts events in a followed game ahead of bigger events in other games', () => {
    const rows = eventRows(events, running, null, fanOf('Call of Duty'));
    expect(rows[0].game.name).toBe('Call of Duty');
    expect(rows.map((e) => e.id).sort()).toEqual(eventRows(events, running, null).map((e) => e.id).sort());
  });
});

describe('your teams', () => {
  const c9 = { id: 135904, name: 'Cloud9 New York', short: 'C9', logo: null, logoDark: null, game: 'Call of Duty' };
  const surge = { id: 135970, name: 'Vancouver Surge', short: 'VAN', logo: null, logoDark: null, game: 'Call of Duty' };
  const both = toggleTeam(toggleTeam(NOTHING, surge), c9);

  it('shows the next match for each team, soonest first', () => {
    const rows = followRows(both, [...teamNext, ...teamLast], null);
    expect(rows.map((r) => [r.name, r.match?.status, r.match?.startsAt?.slice(0, 16)])).toEqual([
      ['Cloud9 New York', 'upcoming', '2026-12-06T20:30'],
      ['Vancouver Surge', 'upcoming', '2026-12-06T22:00'],
    ]);
    // Each row knows which side its team is on.
    for (const r of rows) expect(r.match?.sides[r.me].competitor.id).toBe(r.id);
  });

  it('falls back to the last result, most recent first', () => {
    const rows = followRows(both, teamLast, null);
    expect(rows.map((r) => [r.name, r.match?.status])).toEqual([['Vancouver Surge', 'finished'], ['Cloud9 New York', 'finished']]);
    const van = rows[0];
    expect(van.match?.id).toBe(1834885);
    expect(van.match?.winner).toBe(van.me);
  });

  it('prefers a coming match that has a start time over one that does not', () => {
    const dated = teamNext.find((m) => m.sides.some((s) => s.competitor.id === c9.id)) as Match;
    const undated: Match = { ...dated, id: 1, startsAt: null };
    const mine = toggleTeam(NOTHING, c9);
    expect(followRows(mine, [undated, dated], null)[0].match?.id).toBe(dated.id);
    expect(followRows(mine, [undated], null)[0].match?.id).toBe(1);
  });

  it('puts a live match first', () => {
    const next = teamNext.find((m) => m.sides.some((s) => s.competitor.id === surge.id)) as Match;
    const rows = followRows(both, [...teamNext.filter((m) => m.id !== next.id), { ...next, status: 'live' }, ...teamLast], null);
    expect(rows[0]).toMatchObject({ name: 'Vancouver Surge' });
    expect(rows[0].match?.status).toBe('live');
  });

  it('keeps a team with no known match, at the end, and narrows to one game', () => {
    const f = toggleTeam(both, { id: 5, name: 'Quiet Team', short: null, logo: null, logoDark: null, game: 'Dota 2' });
    const rows = followRows(f, teamNext, null);
    expect(rows.at(-1)).toMatchObject({ name: 'Quiet Team', match: null });
    expect(followRows(f, teamNext, 'Dota 2').map((r) => r.name)).toEqual(['Quiet Team']);
    expect(followRows(f, teamNext, 'Valorant')).toEqual([]);
  });

  it('shows a followed player with their team\'s match', () => {
    const f = togglePlayer(NOTHING, { id: 77, name: 'Player One', realName: null, photo: null, game: 'Call of Duty', team: { id: c9.id, name: c9.name } });
    const [row] = followRows(f, teamNext, null);
    expect(row).toMatchObject({ kind: 'player', name: 'Player One', team: 'Cloud9 New York' });
    expect(row.match?.sides[row.me].competitor.id).toBe(c9.id);
  });

  it('suggests teams from the bigger matches, live first, and never one already followed', () => {
    const pool = overlay(day, running);
    const picks = suggestTeams([...running, ...pool], NOTHING, null);
    expect(picks).toHaveLength(6);
    expect(new Set(picks.map((t) => t.id)).size).toBe(6);
    // The first suggestions are teams in the bigger live matches.
    const liveTeams = new Set([...running, ...pool].filter((m) => m.status === 'live' && isTop(m)).flatMap((m) => m.sides.map((s) => s.competitor.id)));
    expect(liveTeams.size).toBeGreaterThan(4);
    expect(picks.slice(0, 4).every((t) => liveTeams.has(t.id))).toBe(true);
    const without = suggestTeams([...running, ...pool], toggleTeam(NOTHING, picks[0]), null);
    expect(without.map((t) => t.id)).not.toContain(picks[0].id);
    expect(suggestTeams([...running, ...pool], NOTHING, 'Dota 2').every((t) => t.game === 'Dota 2')).toBe(true);
  });

  it('suggests teams from the visitor\'s games first, even while another game is live', () => {
    const all = [...running, ...overlay(day, running)];
    // The game that comes last for someone who follows nothing: it has no match on right now.
    const plain = suggestTeams(all, NOTHING, null, 99);
    const game = plain.at(-1)?.game as string;
    expect(plain[0].game).not.toBe(game);
    const itsTeams = suggestTeams(all, NOTHING, game);
    expect(itsTeams.length).toBeGreaterThan(0);
    // Someone who picked that game is offered its teams first. Other games fill the places left.
    const picks = suggestTeams(all, fanOf(game), null);
    expect(picks.slice(0, itsTeams.length)).toEqual(itsTeams);
    expect(picks).toHaveLength(6);
  });
});

describe('dates', () => {
  const noon = new Date(2026, 11, 6, 12, 0);

  it('keys days in local time', () => {
    expect(dayKey(noon)).toBe('2026-12-06');
    expect(dayKey(addDays(noon, 26))).toBe('2027-01-01');
  });

  it('turns a day into a local midnight-to-midnight range', () => {
    const { from, to } = dayRange('2026-12-06');
    expect(from.getHours()).toBe(0);
    expect(dayKey(from)).toBe('2026-12-06');
    expect(dayKey(to)).toBe('2026-12-07');
    expect(to.getTime() - from.getTime()).toBe(24 * 3_600_000);
  });

  it('names nearby days', () => {
    expect(dayName(noon, noon)).toBe('Today');
    expect(dayName(addDays(noon, 1), noon)).toBe('Tomorrow');
    expect(dayName(addDays(noon, -1), noon)).toBe('Yesterday');
  });

  it('counts down to a start time', () => {
    const inMin = (n: number) => new Date(noon.getTime() + n * 60_000);
    expect(until(inMin(25), noon)).toBe('in 25m');
    expect(until(inMin(190), noon)).toBe('in 3h 10m');
    expect(until(inMin(60 * 72), noon)).toBe('in 3 days');
    expect(until(inMin(-5), noon)).toBe('Starting soon');
  });

  it('gives a short date, with the year only when it is another year', () => {
    const at = (year: number, monthIndex: number, d: number) => new Date(year, monthIndex, d, 9, 0);
    expect(shortDate(at(2026, 11, 4), noon)).toBe(at(2026, 11, 4).toLocaleDateString([], { month: 'short', day: 'numeric' }));
    expect(shortDate(at(2026, 0, 15), noon)).not.toMatch(/2026/);
    expect(shortDate(at(2025, 11, 4), noon)).toMatch(/2025/);
    expect(shortDate(at(2025, 11, 4), noon)).toBe(at(2025, 11, 4).toLocaleDateString([], { month: 'short', year: 'numeric' }));
    expect(shortDate(at(2025, 11, 4).toISOString(), noon)).toMatch(/2025/);
  });

  it('names a day that is near, and gives the date for one that is not', () => {
    const at = (monthIndex: number, d: number, year = 2026) => new Date(year, monthIndex, d, 9, 0);
    expect(dayOrDate(at(11, 6), noon)).toBe('Today');
    expect(dayOrDate(at(11, 7), noon)).toBe('Tomorrow');
    expect(dayOrDate(at(11, 5), noon)).toBe('Yesterday');
    expect(dayOrDate(at(11, 10), noon)).toBe(at(11, 10).toLocaleDateString([], { weekday: 'long' }));
    expect(dayOrDate(at(11, 2), noon)).toBe(at(11, 2).toLocaleDateString([], { weekday: 'long' }));
    // A week or more away, in either direction, a weekday name would be ambiguous.
    expect(dayOrDate(at(11, 13), noon)).toBe(at(11, 13).toLocaleDateString([], { month: 'short', day: 'numeric' }));
    expect(dayOrDate(at(0, 15, 2027), noon)).toBe(at(0, 15, 2027).toLocaleDateString([], { month: 'short', day: 'numeric' }));
    expect(dayOrDate(at(10, 20), noon)).toBe(at(10, 20).toLocaleDateString([], { month: 'short', day: 'numeric' }));
    expect(dayOrDate(at(11, 13), noon)).not.toBe(at(11, 13).toLocaleDateString([], { weekday: 'long' }));
  });
});

describe('the games the site shows (Phase 9b)', () => {
  it('shows nine games in tab order, and leaves out the six Collin does not follow', () => {
    expect(GAMES.map((g) => g.label)).toEqual(['CS2', 'LoL', 'Dota 2', 'Valorant', 'Call of Duty', 'Overwatch', 'Rocket League', 'R6 Siege', 'PUBG']);
    for (const g of GAMES) expect(shownGame(g.name)).toBe(true);
    for (const g of ['King of Glory', 'Mobile Legends: Bang Bang', 'StarCraft 2', 'LoL Wild Rift', 'EA Sports FC', 'StarCraft Brood War']) expect(shownGame(g)).toBe(false);
    // A team, player, or event with no game in the data is kept: nothing says it belongs to another game.
    expect(shownGame(null)).toBe(true);
  });

  it('gives every game a tile: its logo for seven, its code for the rest, and nothing for a game it does not know', () => {
    expect(GAMES.filter((g) => gameMark(g.name)?.logo).map((g) => g.label)).toEqual(['CS2', 'LoL', 'Dota 2', 'Valorant', 'Call of Duty', 'Overwatch', 'Rocket League', 'PUBG']);
    // Call of Duty shows the C of its wordmark (Collin, after Phase 9b).
    expect(gameMark('Call of Duty')).toMatchObject({ tile: 'cod lite', logo: 'cod' });
    expect(gameMark('Rocket League')).toMatchObject({ tile: 'rl lite', logo: 'rl', code: 'RL' });
    expect(gameMark('Rainbow 6 Siege')).toMatchObject({ tile: 'r6 lite', code: 'R6' });
    expect(gameMark('Rainbow 6 Siege')?.logo).toBeUndefined();
    expect(gameMark('StarCraft 2')).toBeNull();
  });
});

describe('the stream before and after a match (Collin, 2026-12-09)', () => {
  // A real A-tier Call of Duty match with one stream, moved in time.
  const base = running.find((m) => m.id === 1834890) as Match;
  const NOW = new Date('2026-12-09T12:00:00Z');
  const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString();
  const other = [{ ...base.streams[0], url: 'https://www.twitch.tv/another_channel' }];
  const coming = (id: number, minutes: number, more: Partial<Match> = {}): Match =>
    ({ ...base, id, status: 'upcoming', startsAt: at(minutes), endedAt: null, winner: null, games: [], sides: base.sides.map((s) => ({ ...s, score: 0 })), ...more });
  const ended = (id: number, minutesAgo: number, more: Partial<Match> = {}): Match =>
    ({ ...base, id, status: 'finished', startsAt: at(-minutesAgo - 120), endedAt: at(-minutesAgo), winner: 0, ...more });
  const live = (id: number, more: Partial<Match> = {}): Match => ({ ...base, id, ...more });
  const ids = (list: Match[]) => list.map((m) => m.id);

  it('is on from 15 minutes before the start, until an hour late, and for 10 minutes after the end', () => {
    expect(base.status).toBe('live');
    expect(streamOn(base, NOW)).toBe(true);
    expect([15, 14, 0, -60].map((n) => streamOn(coming(1, n), NOW))).toEqual([true, true, true, true]);
    expect([16, -61].map((n) => streamOn(coming(1, n), NOW))).toEqual([false, false]);
    expect([0, 9].map((n) => streamOn(ended(1, n), NOW))).toEqual([true, true]);
    expect(streamOn(ended(1, 10), NOW)).toBe(false);
    // A forfeit is never played. A match called off or put off has no stream to show.
    expect(streamOn(ended(1, 2, { forfeit: true }), NOW)).toBe(false);
    expect(streamOn(coming(1, 5, { status: 'canceled' }), NOW)).toBe(false);
    expect(streamOn(coming(1, 5, { status: 'postponed' }), NOW)).toBe(false);
    expect(streamOn(coming(1, 5, { startsAt: null }), NOW)).toBe(false);
  });

  it('adds a pre-show 15 minutes before the start, and keeps it as not started', () => {
    expect(ids(onAir([], [coming(1, 15), coming(2, 16)], NOW))).toEqual([1]);
    const { count, top } = splitLive(onAir([], [coming(1, 15)], NOW), null);
    expect([count, ids(top), top[0].status]).toEqual([0, [1], 'upcoming']);
    // The game tabs count only matches being played.
    expect(liveCounts(onAir([], [coming(1, 15)], NOW))).toEqual({});
  });

  it('holds a pre-show back while another match is live on its stream, and shows one per stream, the earliest', () => {
    expect(ids(onAir([live(9)], [coming(1, 5)], NOW))).toEqual([9]);
    expect(ids(onAir([live(9, { streams: other })], [coming(1, 5)], NOW))).toEqual([9, 1]);
    // A match running 20 minutes late and the next one, both on one stream: the late one is the one on.
    expect(ids(onAir([], [coming(2, 10), coming(1, -20)], NOW))).toEqual([1]);
    expect(ids(onAir([], [coming(2, 10, { streams: other }), coming(1, -20)], NOW))).toEqual([1, 2]);
  });

  it('keeps a match for 10 minutes after it ends, unless its stream has moved on to the next one', () => {
    expect(ids(onAir([], [ended(1, 5)], NOW))).toEqual([1]);
    expect(ids(onAir([], [ended(1, 10)], NOW))).toEqual([]);
    // The next match on the stream is in its pre-show, or live: it has the stream.
    expect(ids(onAir([], [ended(1, 5), coming(2, 10)], NOW))).toEqual([2]);
    expect(ids(onAir([live(2)], [ended(1, 5)], NOW))).toEqual([2]);
    // The next match is not near yet, or is on another stream: the ended one keeps its 10 minutes.
    expect(ids(onAir([], [ended(1, 5), coming(2, 40)], NOW))).toEqual([1]);
    expect(ids(onAir([live(2, { streams: other })], [ended(1, 5)], NOW))).toEqual([2, 1]);
    // Two ended on one stream: the later one.
    expect(ids(onAir([], [ended(1, 8), ended(2, 3)], NOW))).toEqual([2]);
  });

  it('keeps a match that has just left the live list until its fresh copy comes, so its card does not blink', () => {
    // Still live in today's list, gone from the live list: it stays, and holds its stream from the next match's pre-show.
    expect(ids(onAir([], [live(1), coming(2, 10)], NOW))).toEqual([1]);
    // Its fresh copy, finished, comes later in the list and wins: now the next match has the stream.
    expect(ids(onAir([], [live(1), coming(2, 10), ended(1, 0)], NOW))).toEqual([2]);
  });

  it('adds only bigger or followed matches with both teams and a stream, and never one twice', () => {
    const small = coming(1, 5, { tier: 'c' });
    expect(ids(onAir([], [small], NOW))).toEqual([]);
    expect(ids(onAir([], [small], NOW, toggleTeam(NOTHING, teamCard(small.sides[0].competitor, small.game.name))))).toEqual([1]);
    expect(ids(onAir([], [coming(1, 5, { streams: [] })], NOW))).toEqual([]);
    expect(ids(onAir([], [coming(1, 5, { sides: [base.sides[0]] })], NOW))).toEqual([]);
    // A match already in the live list is not added again from an older copy. A later copy of a match wins.
    expect(ids(onAir([live(1)], [coming(1, -5)], NOW))).toEqual([1]);
    expect(ids(onAir([], [coming(1, 5), coming(1, 30)], NOW))).toEqual([]);
  });

  it('ranks a pre-show like a live match, and a post-show after every match still to be played', () => {
    const big = coming(1, 5, { tier: 's' });
    const smaller = live(2, { tier: 'b', streams: other });
    expect(ids(splitLive(onAir([smaller], [big], NOW), null).top)).toEqual([1, 2]);
    // A post-show of a big match comes after a C-tier match being played, which takes the featured card.
    const lower = live(3, { tier: 'c', streams: other });
    const after = splitLive(onAir([lower], [ended(4, 3, { tier: 's' })], NOW), null);
    expect([after.count, ids(after.top), ids(after.low)]).toEqual([1, [3, 4], []]);
  });
});
