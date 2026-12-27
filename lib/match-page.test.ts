// Tests the match page's rules against the samples saved by scripts/verify-match.mjs on 2026-12-06:
// Cloud9 New York against M80 Boston, Call of Duty League, live at 2–2 in the fifth game of a best of 5.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aroundMatch, byDay, gameRows, gamesNotNeeded, lineupsFor, meetingsOf, nearNow, parseMatchId, playerAddress, playsHere, refreshMs, streamLanguages, streamNames } from './match-page';
import { toLineups, toMatch } from './pandascore/normalize';
import type { RawMatch, RawTournament } from './pandascore/raw';
import type { Match, Stream } from './types';

const load = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../fixtures/pandascore/${name}`, import.meta.url), 'utf8')) as T;
const match = toMatch(load<RawMatch>('match.json'));
const pastOfEither = load<RawMatch[]>('meetings.json').map(toMatch);
const stage = load<RawTournament>('tournament.json');
const everySample = ['matches-running.json', 'matches-upcoming.json', 'matches-past.json', 'matches-day.json', 'tournament-matches.json'].flatMap((n) => load<RawMatch[]>(n).map(toMatch));

const stream = (embedUrl: string | null, host = 'twitch.tv'): Stream => ({ host, language: 'en', url: `https://${host}/somewhere`, embedUrl, official: true });
/** A copy of the sample match with a given score line: one entry per game, in order. */
const series = (type: 'best_of' | 'first_to', games: number, played: ('a' | 'b' | 'live' | '-')[], status: Match['status'] = 'live'): Match => ({
  ...match,
  status,
  format: { type, games },
  sides: [{ ...match.sides[0], score: played.filter((g) => g === 'a').length }, { ...match.sides[1], score: played.filter((g) => g === 'b').length }],
  games: played.map((g, i) => ({ number: i + 1, status: g === 'live' ? 'live' : g === '-' ? 'upcoming' : 'finished', winner: g === 'a' ? 0 : g === 'b' ? 1 : null, minutes: g === 'a' || g === 'b' ? 10 : null, startedAt: null })),
});
const states = (m: Match) => gameRows(m).map((r) => r.state);

describe('match numbers', () => {
  it('accepts a whole number of up to nine digits, and nothing else', () => {
    expect(parseMatchId('1834881')).toBe(1834881);
    expect(parseMatchId('7')).toBe(7);
    for (const bad of ['', null, undefined, 'abc', '12a', '0', '012', '-5', '1.5', '1e3', ' 12', '12 ', '1234567890', '1/../2', '１２']) expect(parseMatchId(bad)).toBeNull();
  });
});

describe('stream players', () => {
  it('builds the player address for Twitch, YouTube, and Kick', () => {
    expect(playerAddress(stream('https://player.twitch.tv/?channel=esl_dota2'), 'scrim.example')).toBe('https://player.twitch.tv/?channel=esl_dota2&parent=scrim.example&autoplay=true');
    expect(playerAddress(stream('https://www.youtube.com/embed/SrA3UQodK9I', 'youtube.com'), 'scrim.example')).toBe('https://www.youtube.com/embed/SrA3UQodK9I?autoplay=1');
    expect(playerAddress(stream('https://player.kick.com/cct_cs', 'kick.com'), 'scrim.example')).toBe('https://player.kick.com/cct_cs?autoplay=true');
  });

  it('tells Twitch our own host name, whatever the data says', () => {
    expect(playerAddress(stream('https://player.twitch.tv/?channel=abc&parent=evil.example&autoplay=false'), 'localhost')).toBe('https://player.twitch.tv/?channel=abc&parent=localhost&autoplay=true');
  });

  it('refuses every address that is not exactly one of those three players', () => {
    const refused = [
      null,
      'not an address',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://player.twitch.tv/?channel=abc', // not https
      'https://player.twitch.tv.evil.example/?channel=abc',
      'https://evil.example/?next=https://player.twitch.tv/?channel=abc',
      'https://player.twitch.tv/', // no channel
      'https://player.twitch.tv/?channel=a"onload="x',
      'https://player.twitch.tv/?channel=a%26parent%3Devil.example',
      'https://www.youtube.com/watch?v=SrA3UQodK9I', // the watch page cannot be framed
      'https://www.youtube.com/embed/../redirect?q=evil.example',
      'https://www.youtube.com/embed/abc', // too short to be a video
      'https://www.youtube.com/embed/SrA3UQodK9Iabc', // too long to be a video
      'https://www.youtube.com/embed/live_stream?channel=UCabc', // a channel's live player: 11 characters, but not a video
      'https://www.youtube.com/embed/videoseries?list=PLabc', // a playlist player, likewise
      'https://youtube.com.evil.example/embed/SrA3UQodK9I',
      'https://player.kick.com/a/b',
      'https://player.kick.com/',
      'https://www.bilibili.com/blackboard/live/live-activity-player.html?cid=31308359', // a player we have not checked
    ];
    for (const address of refused) expect(playerAddress(stream(address), 'scrim.example'), String(address)).toBeNull();
  });

  it('accepts every Twitch, YouTube, and Kick player address in the saved samples, and builds a clean address from each', () => {
    const streams = everySample.flatMap((m) => m.streams).filter((s) => s.embedUrl);
    const known = streams.filter((s) => ['twitch.tv', 'youtube.com', 'kick.com'].includes(s.host));
    expect(known.length).toBeGreaterThan(400);
    for (const s of known) expect(playerAddress(s, 'scrim.example'), s.embedUrl ?? '').toMatch(/^https:\/\/(player\.twitch\.tv\/\?channel=\w+&parent=scrim\.example&autoplay=true|www\.youtube\.com\/embed\/[\w-]+\?autoplay=1|player\.kick\.com\/[\w-]+\?autoplay=true)$/);
    const others = streams.filter((s) => !known.includes(s));
    expect(others.length).toBeGreaterThan(0);
    for (const s of others) expect(playerAddress(s, 'scrim.example')).toBeNull();
  });

  it('names each stream by site and language, and tells apart the ones that would read the same', () => {
    const on = (url: string, language = 'en'): Stream => ({ host: new URL(url).hostname.replace(/^www\./, ''), language, url, embedUrl: null, official: false });
    expect(streamNames([on('https://www.twitch.tv/esl_dota2'), on('https://www.youtube.com/watch?v=abc'), on('https://kick.com/cct_cs', 'ru')])).toEqual(['Twitch · English', 'YouTube · English', 'Kick · Russian']);
    // DreamLeague runs four English Twitch channels at once.
    expect(streamNames([on('https://www.twitch.tv/esl_dota2'), on('https://www.twitch.tv/esl_dota2ember'), on('https://www.twitch.tv/esl_dota2', 'ru'), on('https://www.twitch.tv/esl_dota2storm')]))
      .toEqual(['Twitch · English · esl_dota2', 'Twitch · English · esl_dota2ember', 'Twitch · Russian', 'Twitch · English · esl_dota2storm']);
    // A YouTube address has no channel name in it, so those are numbered.
    expect(streamNames([on('https://www.youtube.com/watch?v=aaa'), on('https://www.youtube.com/watch?v=bbb')])).toEqual(['YouTube · English · 1', 'YouTube · English · 2']);
    expect(streamNames([])).toEqual([]);
    // The buttons leave out the site, which their icon shows (Collin, 2026-12-17).
    expect(streamLanguages([on('https://www.twitch.tv/esl_dota2'), on('https://www.youtube.com/watch?v=abc'), on('https://kick.com/cct_cs', 'ru')])).toEqual(['English', 'English', 'Russian']);
    expect(streamLanguages([on('https://www.twitch.tv/esl_dota2'), on('https://www.twitch.tv/esl_dota2ember'), on('https://www.twitch.tv/esl_dota2', 'ru')]))
      .toEqual(['English · esl_dota2', 'English · esl_dota2ember', 'Russian']);
    // In the saved samples, no match offers two buttons with the same words.
    for (const m of everySample) expect(new Set(streamNames(m.streams)).size, String(m.id)).toBe(m.streams.length);
  });

  it('plays a live match here, plays only a YouTube recording once it is over, and nothing before it starts', () => {
    const [official] = match.streams;
    expect(official).toMatchObject({ host: 'youtube.com', official: true });
    const twitch = stream('https://player.twitch.tv/?channel=abc');
    expect(playsHere(match, official)).toBe(true);
    expect(playsHere(match, twitch)).toBe(true);
    expect(playsHere(match, stream(null))).toBe(false);
    const over: Match = { ...match, status: 'finished' };
    expect(playsHere(over, official)).toBe(true);
    expect(playsHere(over, twitch)).toBe(false);
    const coming: Match = { ...match, status: 'upcoming' };
    expect(playsHere(coming, official)).toBe(false);
    expect(playsHere(coming, twitch)).toBe(false);
  });

  it('plays the stream from 15 minutes before the start and for 10 minutes after the end (Collin, 2026-12-09)', () => {
    const twitch = stream('https://player.twitch.tv/?channel=abc');
    const NOW = new Date('2026-12-09T12:00:00Z');
    const at = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000).toISOString();
    const coming = (minutes: number): Match => ({ ...match, status: 'upcoming', startsAt: at(minutes), endedAt: null });
    const ended = (minutesAgo: number): Match => ({ ...match, status: 'finished', endedAt: at(-minutesAgo) });
    expect([15, 16].map((n) => playsHere(coming(n), twitch, NOW))).toEqual([true, false]);
    expect([9, 10].map((n) => playsHere(ended(n), twitch, NOW))).toEqual([true, false]);
    // Without the time, only the old rule. A stream with no player never plays here.
    expect(playsHere(coming(5), twitch)).toBe(false);
    expect(playsHere(coming(5), stream(null), NOW)).toBe(false);
    expect([aroundMatch(coming(5), NOW), aroundMatch(ended(5), NOW), aroundMatch(match, NOW), aroundMatch(coming(30), NOW), aroundMatch(coming(5), null)]).toEqual(['pre', 'post', null, null, null]);
  });
});

describe('the Games table', () => {
  it('reads the live sample: four games played, the fifth being played', () => {
    expect(gameRows(match).map((r) => [r.number, r.state, r.winner, r.minutes])).toEqual([
      [1, 'finished', 1, 8], [2, 'finished', 0, 14], [3, 'finished', 0, 9], [4, 'finished', 1, 10], [5, 'live', null, null],
    ]);
    expect(gameRows(match)[4].startedAt).toBe('2026-12-06T21:12:03Z');
  });

  it('tells games that must still be played from games played only if needed', () => {
    expect(states(series('best_of', 5, ['a', 'b', 'b', 'live', '-']))).toEqual(['finished', 'finished', 'finished', 'live', 'maybe']);
    // At 1–1 in a best of 5, nobody can win before the fourth game.
    expect(states(series('best_of', 5, ['a', 'b', '-', '-', '-']))).toEqual(['finished', 'finished', 'next', 'next', 'maybe']);
    expect(states(series('best_of', 3, ['a', 'live', '-']))).toEqual(['finished', 'live', 'maybe']);
    expect(states(series('best_of', 3, ['a', 'b', '-']))).toEqual(['finished', 'finished', 'next']);
    expect(states(series('best_of', 1, ['live']))).toEqual(['live']);
    // A best of 2 is never over after one game.
    expect(states(series('best_of', 2, ['a', '-']))).toEqual(['finished', 'next']);
    // First to 3 can run to five games. PandaScore lists spare rows, which are left out.
    expect(states(series('first_to', 3, ['live', '-', '-', '-', '-', '-', '-']))).toEqual(['live', 'next', 'next', 'maybe', 'maybe']);
  });

  it('drops the games a series no longer needs, when it is decided but still marked live', () => {
    // 2–0 in a best of 3: the third game will not be played. It must not be offered as "if needed".
    expect(states(series('best_of', 3, ['a', 'a', '-']))).toEqual(['finished', 'finished']);
    expect(states(series('best_of', 5, ['b', 'b', 'a', 'b', '-']))).toEqual(['finished', 'finished', 'finished', 'finished']);
    expect(states(series('first_to', 2, ['a', 'b', 'a', '-']))).toEqual(['finished', 'finished', 'finished']);
    // A best of 2 at 1–1 is not decided by a win count, and has no spare game either.
    expect(states(series('best_of', 2, ['a', 'b']))).toEqual(['finished', 'finished']);
  });

  it('lists only the games that were played once the match is over', () => {
    expect(states(series('best_of', 5, ['a', 'a', 'b', 'a', '-'], 'finished'))).toEqual(['finished', 'finished', 'finished', 'finished']);
    expect(states(series('best_of', 3, ['-', '-', '-'], 'finished'))).toEqual([]); // a forfeit
  });

  it('names the games a finished series did not need', () => {
    expect(gamesNotNeeded(series('best_of', 3, ['a', 'a', '-'], 'finished'))).toEqual([3]);
    expect(gamesNotNeeded(series('best_of', 5, ['b', 'b', 'b'], 'finished'))).toEqual([4, 5]);
    expect(gamesNotNeeded(series('first_to', 3, ['a', 'a', 'a', '-', '-', '-', '-'], 'finished'))).toEqual([4, 5]);
    expect(gamesNotNeeded(series('best_of', 3, ['a', 'b', 'a'], 'finished'))).toEqual([]);
    expect(gamesNotNeeded(series('best_of', 3, ['a', 'a', '-']))).toEqual([]); // still live
    expect(gamesNotNeeded(series('best_of', 3, ['-', '-', '-'], 'finished'))).toEqual([]); // no games listed
    expect(gamesNotNeeded({ ...series('best_of', 3, ['a', '-', '-'], 'finished'), forfeit: true })).toEqual([]);
  });

  it('has no rows before the match starts, or when it is called off', () => {
    expect(gameRows(series('best_of', 3, ['-', '-', '-'], 'upcoming'))).toEqual([]);
    expect(gameRows(series('best_of', 3, ['-', '-', '-'], 'canceled'))).toEqual([]);
  });
});

describe('how often the page asks again', () => {
  const as = (status: Match['status'], startsAt: string | null = match.startsAt): Match => ({ ...match, status, startsAt });

  it('is every 30 seconds while live, and never once the match is over or called off', () => {
    expect(refreshMs(match)).toBe(30_000);
    expect(refreshMs(as('finished'))).toBe(false);
    expect(refreshMs(as('canceled'))).toBe(false);
    expect(refreshMs(undefined)).toBe(false);
  });

  it('is every ten minutes for a match that has not been played, however near its start', () => {
    // The start itself is seen in the live list, which costs nothing. So a match about to start is not asked for more often.
    expect(refreshMs(as('upcoming'))).toBe(600_000);
    expect(refreshMs(as('upcoming', new Date().toISOString()))).toBe(600_000);
    expect(refreshMs(as('upcoming', null))).toBe(600_000);
    expect(refreshMs(as('postponed'))).toBe(600_000);
  });
});

describe('more from the stage', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  const at = (id: number, hours: number | null): Match => ({ ...match, id, startsAt: hours === null ? null : new Date(now.getTime() + hours * 3_600_000).toISOString() });

  it('keeps the matches nearest to now, in start order', () => {
    const all = [at(1, -30), at(2, -5), at(3, -1), at(4, 0.5), at(5, 3), at(6, 26), at(7, 50), at(8, null)];
    expect(nearNow(all, now, 4).map((m) => m.id)).toEqual([2, 3, 4, 5]);
    expect(nearNow(all, now, 20).map((m) => m.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(nearNow([at(8, null), at(4, 0.5)], now, 1).map((m) => m.id)).toEqual([4]);
    expect(nearNow([], now)).toEqual([]);
  });

  it('puts matches in runs by the local day, those with no time last', () => {
    const local = (d: number, h: number, id: number): Match => ({ ...match, id, startsAt: new Date(2026, 11, d, h).toISOString() });
    const runs = byDay([local(18, 9, 3), { ...match, id: 9, startsAt: null }, local(17, 23, 2), local(17, 1, 1), local(19, 0, 4)]);
    expect(runs.map((r) => [r.key, r.matches.map((m) => m.id)])).toEqual([['2026-12-17', [1, 2]], ['2026-12-18', [3]], ['2026-12-19', [4]], ['tbd', [9]]]);
    expect(byDay([])).toEqual([]);
  });
});

describe('past meetings', () => {
  it('finds the one earlier meeting in the sample, among 84 matches of either team', () => {
    expect(pastOfEither.length).toBe(84);
    const meetings = meetingsOf(match, pastOfEither);
    expect(meetings.map((p) => [p.id, p.sides.map((s) => `${s.competitor.name} ${s.score}`).join(', '), p.winner])).toEqual([[1834878, 'Cloud9 New York 3, M80 Boston 1', 0]]);
  });

  it('turns each meeting to face the same way as the match', () => {
    const turned: Match = { ...match, sides: [match.sides[1], match.sides[0]] };
    const [meeting] = meetingsOf(turned, pastOfEither);
    expect(meeting.sides.map((s) => `${s.competitor.name} ${s.score}`)).toEqual(['M80 Boston 1', 'Cloud9 New York 3']);
    expect(meeting.winner).toBe(1);
    const original = pastOfEither.find((p) => p.id === 1834878) as Match;
    expect(meeting.games.map((g) => g.winner)).toEqual(original.games.map((g) => (g.winner === null ? null : 1 - g.winner)));
  });

  it('leaves out the match itself, unfinished matches, and a solo player who shares a team\'s number', () => {
    const meeting = pastOfEither.find((p) => p.id === 1834878) as Match;
    expect(meetingsOf({ ...match, id: meeting.id }, pastOfEither)).toEqual([]);
    expect(meetingsOf(match, [{ ...meeting, status: 'canceled' }])).toEqual([]);
    const solo: Match = { ...meeting, sides: [{ ...meeting.sides[0], competitor: { ...meeting.sides[0].competitor, kind: 'player' } }, meeting.sides[1]] };
    expect(meetingsOf(match, [solo])).toEqual([]);
    expect(meetingsOf({ ...match, sides: [match.sides[0]] }, pastOfEither)).toEqual([]);
  });

  it('gives the latest meetings first, and no more than asked for', () => {
    const meeting = pastOfEither.find((p) => p.id === 1834878) as Match;
    const many = [1, 2, 3, 4].map((n) => ({ ...meeting, id: n, endedAt: `2026-0${n}-01T00:00:00Z` }));
    expect(meetingsOf(match, many, 3).map((p) => p.id)).toEqual([4, 3, 2]);
  });
});

describe('lineups', () => {
  const all = toLineups(stage);

  it('gives each side its lineup for this stage, in the order of the match', () => {
    expect(all).toHaveLength(4);
    const handles = (m: Match) => lineupsFor(m, all).map((l) => l?.players.map((p) => p.handle) ?? null);
    expect(handles(match)).toEqual([['Cammy', 'Insight', 'Pred', 'Lurqxx'], ['Nastie', 'Neptune', 'Estreal', 'Nium']]);
    expect(handles({ ...match, sides: [match.sides[1], match.sides[0]] })).toEqual([['Nastie', 'Neptune', 'Estreal', 'Nium'], ['Cammy', 'Insight', 'Pred', 'Lurqxx']]);
  });

  it('gives nothing for a side with no lineup, an empty lineup, or a solo player', () => {
    const [c9, m80] = match.sides;
    const stranger = { ...m80, competitor: { ...m80.competitor, id: 1 } };
    const solo = { ...m80, competitor: { ...m80.competitor, kind: 'player' as const } };
    expect(lineupsFor({ ...match, sides: [c9, stranger] }, all).map((l) => l?.team.name ?? null)).toEqual(['Cloud9 New York', null]);
    expect(lineupsFor({ ...match, sides: [c9, solo] }, all)[1]).toBeNull();
    expect(lineupsFor(match, all.map((l) => ({ ...l, players: [] })))).toEqual([null, null]);
    expect(lineupsFor({ ...match, sides: [] }, all)).toEqual([]);
  });
});
