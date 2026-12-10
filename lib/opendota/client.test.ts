// Tests the OpenDota client with a fake network. No real calls are made.
// Answers are remembered between tests, so each test asks for its own game numbers.
// The guard test is last: the count of calls is kept for the whole file.

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchGame, fetchHeroes, fetchItems, fetchProMatches, fetchTeamMatches, OpenDotaError } from './client';

const sample = JSON.parse(readFileSync(new URL('../../fixtures/opendota/match-9126223192.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'x-rate-limit-remaining-day': '2999' } });

let network: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;

beforeEach(() => {
  network = vi.fn(async () => answer({ ...sample, teamfights: [{ big: 'x'.repeat(1000) }], chat: [] }));
  globalThis.fetch = network as unknown as typeof fetch;
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  vi.restoreAllMocks();
});

describe('fetchGame', () => {
  it('asks OpenDota with no key and keeps only the fields the site reads', async () => {
    const g = await fetchGame(101);
    const [url, init] = network.mock.calls[0];
    expect(url).toBe('https://api.opendota.com/api/matches/101');
    expect(init.cache).toBe('no-store');
    expect(Object.keys(g).sort()).toEqual(['dire_name', 'dire_score', 'dire_team', 'duration', 'match_id', 'picks_bans', 'players', 'radiant_name', 'radiant_score', 'radiant_team', 'radiant_win', 'start_time']);
    expect(Object.keys(g.players[0]).sort()).toEqual(['assists', 'deaths', 'hero_id', 'isRadiant', 'item_0', 'item_1', 'item_2', 'item_3', 'item_4', 'item_5', 'item_neutral', 'kills', 'name']);
    expect(g.players[0]).toMatchObject({ item_0: 250, item_neutral: 377 });
    expect(JSON.stringify(g)).not.toContain('personaname');
    expect(JSON.stringify(g)).not.toContain('Jabz');
  });

  it('asks once for the same game, however many callers', async () => {
    await Promise.all([fetchGame(102), fetchGame(102), fetchGame(102)]);
    await fetchGame(102);
    expect(network).toHaveBeenCalledTimes(1);
  });

  it('keeps a game with no draft 10 minutes only, in case OpenDota had not read it yet', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    network.mockImplementation(async () => answer({ ...sample, picks_bans: null }));
    expect((await fetchGame(104)).picks_bans).toBeNull();
    vi.advanceTimersByTime(9 * 60_000);
    await fetchGame(104);
    expect(network).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2 * 60_000);
    network.mockImplementation(async () => answer(sample));
    expect((await fetchGame(104)).picks_bans).toHaveLength(24);
    expect(network).toHaveBeenCalledTimes(2);
    // With its draft, it is kept a day.
    vi.advanceTimersByTime(23 * 3_600_000);
    await fetchGame(104);
    expect(network).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('remembers "no such game" and does not ask again', async () => {
    network.mockResolvedValue(answer({ error: 'Not Found' }, 404));
    await expect(fetchGame(103)).rejects.toMatchObject({ name: 'OpenDotaError', status: 404 });
    await expect(fetchGame(103)).rejects.toBeInstanceOf(OpenDotaError);
    expect(network).toHaveBeenCalledTimes(1);
  });
});

describe('the lists', () => {
  it('trim the pro list, a team\'s list, and the heroes to what is read', async () => {
    network.mockResolvedValueOnce(answer([{ match_id: 1, start_time: 2, radiant_name: 'A', dire_name: 'B', league_name: 'L', series_id: 3 }]));
    expect(await fetchProMatches()).toEqual([{ match_id: 1, start_time: 2, radiant_name: 'A', dire_name: 'B' }]);
    network.mockResolvedValueOnce(answer([{ match_id: 4, start_time: 5, radiant: true, opposing_team_name: 'C', opposing_team_logo: 'x', league_name: 'L' }]));
    expect(await fetchTeamMatches(77)).toEqual([{ match_id: 4, start_time: 5, radiant: true, opposing_team_name: 'C' }]);
    network.mockResolvedValueOnce(answer({ 1: { id: 1, name: 'npc_dota_hero_antimage', localized_name: 'Anti-Mage', img: '/a.png?', icon: '/b.png?', base_armor: 0 } }));
    expect(await fetchHeroes()).toEqual({ 1: { id: 1, localized_name: 'Anti-Mage', img: '/a.png?', icon: '/b.png?' } });
    network.mockResolvedValueOnce(answer({ blink: { id: 1, dname: 'Blink Dagger', img: '/i.png?t=1', cost: 2250, attrib: [] }, recipe_x: { id: 2, img: null } }));
    expect(await fetchItems()).toEqual({ 1: { id: 1, dname: 'Blink Dagger', img: '/i.png?t=1' }, 2: { id: 2, dname: null, img: null } });
    expect(network.mock.calls.map(([url]) => url)).toEqual([
      'https://api.opendota.com/api/proMatches',
      'https://api.opendota.com/api/teams/77/matches',
      'https://api.opendota.com/api/constants/heroes',
      'https://api.opendota.com/api/constants/items',
    ]);
  });
});

describe('the guard', () => {
  it('stops at 50 calls a minute, before OpenDota\'s own limit of 60, and lets calls through again a minute later', async () => {
    // A fresh copy of the client, so the calls of the tests above do not count.
    vi.resetModules();
    const fresh = await import('./client');
    vi.useFakeTimers({ toFake: ['Date'] });
    for (let id = 1000; id < 1050; id++) await fresh.fetchGame(id);
    expect(network).toHaveBeenCalledTimes(50);
    await expect(fresh.fetchGame(5000)).rejects.toMatchObject({ name: 'OpenDotaError', status: 429 });
    expect(network).toHaveBeenCalledTimes(50);
    vi.advanceTimersByTime(61_000);
    await fresh.fetchGame(5001);
    expect(network).toHaveBeenCalledTimes(51);
    vi.useRealTimers();
  });

  it('stops at 2,500 calls a day, before OpenDota\'s own limit of 3,000, and lets calls through again a day later', async () => {
    vi.resetModules();
    const fresh = await import('./client');
    vi.useFakeTimers({ toFake: ['Date'] });
    network.mockImplementation(async () => answer({ match_id: 1, players: [] }));
    // 50 calls a minute for 50 minutes: 2,500 calls, none held back by the minute's guard.
    for (let minute = 0; minute < 50; minute++) {
      for (let i = 0; i < 50; i++) await fresh.fetchGame(10_000 + minute * 50 + i);
      vi.advanceTimersByTime(61_000);
    }
    expect(network).toHaveBeenCalledTimes(2500);
    await expect(fresh.fetchGame(20_000)).rejects.toMatchObject({ name: 'OpenDotaError', status: 429 });
    expect(network).toHaveBeenCalledTimes(2500);
    vi.advanceTimersByTime(86_400_000);
    await fresh.fetchGame(20_001);
    expect(network).toHaveBeenCalledTimes(2501);
    vi.useRealTimers();
  });
});
