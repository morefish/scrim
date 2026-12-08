// Tests the PandaScore client with a fake network and a fake key. No real calls are made.
// Each test uses its own day, because answers are remembered between calls.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchBracket, fetchDay, fetchEventStages, fetchMatch, fetchMatchesOf, fetchPastOf, fetchPlayer, fetchSearch, fetchStage, fetchStageMatches,
  fetchStandings, fetchTeam, fetchTeamsMatches, PandaScoreError,
} from './client';

const realFetch = globalThis.fetch;
const realToken = process.env.PANDASCORE_TOKEN;
const rows = (n: number, from = 0) => Array.from({ length: n }, (_, i) => ({ id: from + i }));
const answer = (body: unknown, total: number, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'x-total': String(total), 'x-rate-limit-used': '1' } });

let network: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;

beforeEach(() => {
  process.env.PANDASCORE_TOKEN = 'test-token';
  network = vi.fn(async () => answer(rows(3), 3));
  globalThis.fetch = network as unknown as typeof fetch;
  vi.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realToken === undefined) delete process.env.PANDASCORE_TOKEN;
  else process.env.PANDASCORE_TOKEN = realToken;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('fetchDay', () => {
  it('asks for one whole UTC day and sends the key in a header, never in the address', async () => {
    expect(await fetchDay('2031-01-01', 60)).toHaveLength(3);
    const [url, init] = network.mock.calls[0];
    expect(url).toBe('https://api.pandascore.co/matches?range[begin_at]=2031-01-01T00:00:00Z,2031-01-02T00:00:00Z&sort=begin_at&per_page=100&page=1');
    expect(url).not.toContain('test-token');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer test-token' });
    expect(init.cache).toBe('no-store');
  });

  it('asks PandaScore once when six visitors arrive together', async () => {
    const answers = await Promise.all(Array.from({ length: 6 }, () => fetchDay('2031-01-02', 60)));
    expect(answers.every((a) => a.length === 3)).toBe(true);
    expect(network).toHaveBeenCalledTimes(1);
    await fetchDay('2031-01-02', 60);
    expect(network).toHaveBeenCalledTimes(1);
  });

  it('follows pages until it has every row', async () => {
    network.mockImplementation(async (url) => (url.endsWith('page=1') ? answer(rows(100), 150) : answer(rows(50, 100), 150)));
    const all = await fetchDay('2031-01-03', 60);
    expect(all).toHaveLength(150);
    expect(new Set(all.map((r) => r.id)).size).toBe(150);
    expect(network).toHaveBeenCalledTimes(2);
  });

  it('reports a failure without the key in the message', async () => {
    network.mockImplementation(async () => answer({ error: 'Too many requests' }, 0, 429));
    const failure = await fetchDay('2031-01-04', 60).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(PandaScoreError);
    expect((failure as PandaScoreError).status).toBe(429);
    expect((failure as PandaScoreError).message).toBe('PandaScore answered 429 for /matches');
  });

  it('fails clearly when the key is missing, without calling out', async () => {
    delete process.env.PANDASCORE_TOKEN;
    await expect(fetchDay('2031-01-05', 60)).rejects.toThrow('PANDASCORE_TOKEN is not set');
    expect(network).not.toHaveBeenCalled();
  });
});

describe('search and followed teams', () => {
  it('searches teams by name and by short name, and players by name, newest first', async () => {
    network.mockImplementation(async (url) => answer(url.includes('acronym') ? [{ id: 2 }, { id: 3 }] : url.includes('/players') ? [{ id: 9 }] : [{ id: 1 }, { id: 2 }], 2));
    const found = await fetchSearch('na vi?');
    expect(found.teams.map((t) => t.id)).toEqual([1, 2]);
    expect(network.mock.calls.map(([url]) => url.replace('https://api.pandascore.co', ''))).toEqual([
      '/teams?search[name]=na%20vi%3F&sort=-modified_at&per_page=50',
      '/players?search[name]=na%20vi%3F&sort=-modified_at&per_page=50',
    ]);
    network.mockClear();
    const short = await fetchSearch('navi');
    expect(short.teams.map((t) => t.id)).toEqual([1, 2, 3]);
    expect(short.players.map((p) => p.id)).toEqual([9]);
    expect(network).toHaveBeenCalledTimes(3);
  });

  it('can look for a different text in team names than in player names', async () => {
    await fetchSearch('team spirit', 'spirit');
    expect(network.mock.calls.map(([url]) => url.replace('https://api.pandascore.co', ''))).toEqual([
      '/teams?search[name]=spirit&sort=-modified_at&per_page=50',
      '/teams?search[acronym]=spirit&sort=-modified_at&per_page=50',
      '/players?search[name]=team%20spirit&sort=-modified_at&per_page=50',
    ]);
  });

  it('asks for the coming matches and the latest results of a set of teams in two calls', async () => {
    await fetchTeamsMatches([1669, 3216]);
    await fetchTeamsMatches([1669, 3216]);
    expect(network.mock.calls.map(([url]) => url.replace('https://api.pandascore.co', ''))).toEqual([
      '/matches/upcoming?filter[opponent_id]=1669,3216&sort=begin_at&per_page=50',
      '/matches/past?filter[opponent_id]=1669,3216&filter[status]=finished&sort=-end_at&per_page=50',
    ]);
  });

  it('asks for a match page in four calls, each remembered', async () => {
    network.mockImplementation(async () => answer([{ id: 1, opponents: [] }], 1));
    await fetchMatch(1834881);
    await fetchStage(22534);
    await fetchStageMatches(22534);
    await fetchPastOf(139464, 135904);
    await fetchPastOf(135904, 139464); // the same two teams the other way round share one answer
    await fetchMatch(1834881);
    expect(network.mock.calls.map(([url]) => url.replace('https://api.pandascore.co', ''))).toEqual([
      '/matches/1834881',
      '/tournaments/22534',
      '/matches?filter[tournament_id]=22534&sort=begin_at&per_page=100&page=1',
      '/matches/past?filter[opponent_id]=135904,139464&filter[status]=finished&sort=-end_at&per_page=100',
    ]);
  });

  it('reads a long stage page by page, and stops at three pages', async () => {
    // A league season of 150 matches: two pages.
    network.mockImplementation(async (url) => (url.endsWith('&page=1') ? answer(rows(100), 150) : answer(rows(50, 100), 150)));
    expect((await fetchStageMatches(40001)).map((m) => m.id)).toEqual(Array.from({ length: 150 }, (_, i) => i));
    expect(network).toHaveBeenCalledTimes(2);
    // A stage of 1,000 matches is cut off at 300, so one match page can never cost more than three calls for its stage.
    network.mockClear();
    network.mockImplementation(async () => answer(rows(100), 1000));
    expect(await fetchStageMatches(40002)).toHaveLength(300);
    expect(network).toHaveBeenCalledTimes(3);
  });

  it('keeps only the matches the two teams played against each other', async () => {
    const versus = (id: number, ...teams: number[]) => ({ id, opponents: teams.map((team) => ({ opponent: { id: team } })) });
    network.mockImplementation(async () => answer([versus(1, 501, 502), versus(2, 501, 777), versus(3, 502, 501), versus(4, 502, 888), versus(5, 501)], 5));
    expect((await fetchPastOf(502, 501)).map((m) => m.id)).toEqual([1, 3]);
    expect(network).toHaveBeenCalledTimes(1);
  });

  it('holds back match pages with search, and says so when a match does not exist', async () => {
    network.mockImplementation(async () => new Response(JSON.stringify(rows(3)), { status: 200, headers: { 'x-total': '3', 'x-rate-limit-used': '850' } }));
    await fetchDay('2031-05-01', 60); // this call learns that 850 of 1000 are used
    for (const held of [fetchMatch(11), fetchStage(12), fetchStageMatches(13), fetchPastOf(14, 15)]) await expect(held).rejects.toMatchObject({ status: 429 });
    network.mockImplementation(async () => answer(rows(3), 3));
    await fetchDay('2031-05-02', 60);
    network.mockImplementation(async () => answer({ error: 'Not found' }, 0, 404));
    await expect(fetchMatch(999999999)).rejects.toMatchObject({ status: 404, message: 'PandaScore answered 404 for /matches/999999999' });
  });

  it('holds back search once most of the hour\'s allowance is used, and never holds back scores', async () => {
    const busy = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'x-total': '3', 'x-rate-limit-used': '850' } });
    network.mockImplementation(async () => busy(rows(3)));
    expect(await fetchDay('2031-02-01', 60)).toHaveLength(3); // this call learns that 850 of 1000 are used
    network.mockClear();

    const failure = await fetchSearch('spirit').catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(PandaScoreError);
    expect((failure as PandaScoreError).status).toBe(429);
    await expect(fetchTeamsMatches([5, 6])).rejects.toThrow('Held back');
    expect(network).not.toHaveBeenCalled();

    expect(await fetchDay('2031-02-02', 60)).toHaveLength(3);
    expect(network).toHaveBeenCalledTimes(1);

    // Once PandaScore reports a low count again, search works.
    network.mockImplementation(async () => answer(rows(3), 3));
    await fetchDay('2031-02-03', 60);
    expect((await fetchSearch('falcons')).players).toHaveLength(3);
  });

  it('keeps the last of the hour for live scores: past 880 used, only the live list still calls (Phase 8)', async () => {
    vi.resetModules(); // a fresh copy of the client, with its counters at zero
    const fresh = await import('./client');
    network.mockImplementation(async () => new Response(JSON.stringify(rows(3)), { status: 200, headers: { 'x-total': '3', 'x-rate-limit-used': '880' } }));
    expect(await fresh.fetchDay('2031-06-01', 60)).toHaveLength(3); // this call learns that 880 of 1000 are used
    network.mockClear();
    await expect(fresh.fetchDay('2031-06-02', 60)).rejects.toMatchObject({ status: 429 });
    await expect(fresh.fetchRunningSeries()).rejects.toMatchObject({ status: 429 });
    expect(network).not.toHaveBeenCalled();
    expect(await fresh.fetchRunning()).toHaveLength(3);
    expect(network).toHaveBeenCalledTimes(1);
    expect(String(network.mock.calls[0][0])).toContain('/matches/running');
  });

  it('gives search and followed teams 300 calls an hour of their own, so a burst cannot starve scores', async () => {
    vi.resetModules(); // a fresh copy of the client, with its counters at zero
    const fresh = await import('./client');
    for (let i = 1; i <= 150; i++) await fresh.fetchTeamsMatches([i]); // two calls each
    expect(network).toHaveBeenCalledTimes(300);

    await expect(fresh.fetchSearch('spirit')).rejects.toMatchObject({ status: 429 });
    await expect(fresh.fetchTeamsMatches([999])).rejects.toThrow('Held back');
    expect(network).toHaveBeenCalledTimes(300);

    expect(await fresh.fetchDay('2031-03-01', 60)).toHaveLength(3);
    expect(network).toHaveBeenCalledTimes(301);
  });

  it('lifts both limits again once the calls are more than an hour old', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const clock = (time: string) => vi.setSystemTime(new Date(`2031-04-01T${time}Z`));
    clock('00:00:00');
    vi.resetModules();
    const fresh = await import('./client');

    // The 300 calls are counted over the last 60 minutes, whatever the clock hour.
    for (let i = 1; i <= 75; i++) await fresh.fetchTeamsMatches([i]); // 150 calls at 00:00
    clock('00:40:00');
    for (let i = 76; i <= 150; i++) await fresh.fetchTeamsMatches([i]); // 150 more at 00:40
    await expect(fresh.fetchTeamsMatches([900])).rejects.toThrow('Held back');
    clock('00:59:00');
    await expect(fresh.fetchTeamsMatches([901])).rejects.toThrow('Held back'); // the first 150 are still inside the hour
    clock('01:00:01');
    expect((await fresh.fetchTeamsMatches([902])).next).toHaveLength(3); // the 00:00 calls have aged out

    // "Most of the allowance is used" is believed for an hour after PandaScore last said so.
    network.mockImplementation(async () => new Response(JSON.stringify(rows(3)), { status: 200, headers: { 'x-total': '3', 'x-rate-limit-used': '900' } }));
    await fresh.fetchDay('2031-04-01', 60);
    await expect(fresh.fetchSearch('alpha')).rejects.toMatchObject({ status: 429 });
    clock('01:59:00');
    await expect(fresh.fetchSearch('beta')).rejects.toMatchObject({ status: 429 });
    clock('02:00:02');
    network.mockImplementation(async () => answer(rows(3), 3));
    expect((await fresh.fetchSearch('gamma')).players).toHaveLength(3);
  });
});

describe('team, player, and event pages', () => {
  // Each test uses its own numbers, because answers are remembered between calls.
  const calls = (n: number) => [
    () => fetchTeam(n), () => fetchPlayer(n), () => fetchMatchesOf('teams', n), () => fetchMatchesOf('players', n),
    () => fetchEventStages(n), () => fetchStandings(n), () => fetchBracket(n),
  ];

  it('asks for each part of a page once, at its own address, and remembers the answer', async () => {
    for (const call of calls(7001)) { await call(); await call(); }
    expect(network.mock.calls.map(([url]) => url.replace('https://api.pandascore.co', ''))).toEqual([
      '/teams/7001',
      '/players/7001',
      '/teams/7001/matches?filter[status]=not_started,running,finished&sort=-begin_at&per_page=40',
      '/players/7001/matches?filter[status]=not_started,running,finished&sort=-begin_at&per_page=40',
      '/tournaments?filter[serie_id]=7001&sort=begin_at&per_page=100',
      '/tournaments/7001/standings?per_page=100',
      '/tournaments/7001/brackets?per_page=100',
    ]);
  });

  it('holds every one of them back with search once most of the hour\'s allowance is used', async () => {
    network.mockImplementation(async () => new Response(JSON.stringify(rows(3)), { status: 200, headers: { 'x-total': '3', 'x-rate-limit-used': '850' } }));
    await fetchDay('2031-06-01', 60); // this call learns that 850 of 1000 are used
    network.mockClear();
    for (const call of calls(7002)) await expect(call()).rejects.toMatchObject({ status: 429 });
    expect(network).not.toHaveBeenCalled();
    // Put the count back for the tests that follow.
    network.mockImplementation(async () => answer(rows(3), 3));
    await fetchDay('2031-06-02', 60);
  });

  it('counts them against the 300 optional calls an hour', async () => {
    vi.resetModules(); // a fresh copy of the client, with its counters at zero
    const fresh = await import('./client');
    for (let i = 1; i <= 150; i++) { await fresh.fetchTeam(8000 + i); await fresh.fetchMatchesOf('teams', 8000 + i); }
    expect(network).toHaveBeenCalledTimes(300);
    await expect(fresh.fetchPlayer(8999)).rejects.toThrow('Held back');
    await expect(fresh.fetchBracket(8999)).rejects.toMatchObject({ status: 429 });
    expect(network).toHaveBeenCalledTimes(300);
  });

  it('remembers "no such team" as long as a good answer, but retries an outage after 10 seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2031-07-01T00:00:00Z'));
    network.mockImplementation(async (url) => answer({ error: 'x' }, 0, url.includes('/teams/') ? 404 : 502));
    await expect(fetchTeam(7003)).rejects.toMatchObject({ status: 404 });
    await expect(fetchPlayer(7003)).rejects.toMatchObject({ status: 502 });
    expect(network).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date('2031-07-01T00:00:11Z'));
    await expect(fetchTeam(7003)).rejects.toMatchObject({ status: 404 }); // still remembered: no call
    await expect(fetchPlayer(7003)).rejects.toMatchObject({ status: 502 }); // asked again
    expect(network.mock.calls.map(([url]) => url.replace('https://api.pandascore.co', ''))).toEqual(['/teams/7003', '/players/7003', '/players/7003']);

    vi.setSystemTime(new Date('2031-07-01T01:00:01Z'));
    await expect(fetchTeam(7003)).rejects.toMatchObject({ status: 404 }); // an hour on, it is asked for again
    expect(network).toHaveBeenCalledTimes(4);
  });
});
