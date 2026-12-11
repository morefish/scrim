// Tests the Cito client with a fake network and a made-up key. No real calls are made.
// Next's shared cache is replaced by a plain call: what is tested here is what is asked, what is kept, and the guard.
// Answers are remembered between tests, so each test asks for its own days and matches.
// The guard test is last: Cito's count of calls left is kept for the whole file.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CitoError, fetchDays, fetchMaps } from './client';

vi.mock('next/cache', () => ({ unstable_cache: (load: () => Promise<unknown>) => load }));

const KEY = 'cito_made_up_test_key';
const answer = (body: unknown, left = 480, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'x-cito-credits-remaining': String(left) } });

const ten = Array.from({ length: 10 }, (_, i) => ({ playerName: `p${i}`, teamId: i < 5 ? 't1' : 't2', kills: 10, deaths: 10, adr: 70, rating: 1, headshots: 4, x: 'not kept' }));
const maps = (players = ten) => ({ data: [
  { mapNumber: 1, mapName: 'Ancient', status: 'completed', team1Score: 13, team2Score: 10, team1Halves: [8, 5], team2Halves: [4, 6], winnerTeamId: 't1', pickTeamId: 't2', playerStats: players, bombEvents: [{ x: 1 }] },
  { mapNumber: 2, mapName: 'Nuke', status: 'map_not_played', team1Score: null, team2Score: null, team1Halves: null, team2Halves: null, winnerTeamId: null, pickTeamId: null, playerStats: [] },
] });

let network: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>;
let logs: string[];

beforeEach(() => {
  process.env.CITO_API_KEY = KEY;
  network = vi.fn(async () => answer(maps()));
  globalThis.fetch = network as unknown as typeof fetch;
  logs = [];
  vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => { logs.push(a.join(' ')); });
});

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.CITO_API_KEY;
  vi.restoreAllMocks();
});

describe('fetchDays', () => {
  it('asks for the days with the key in a header, keeps only what the pairing reads, and never logs the key', async () => {
    network.mockResolvedValueOnce(answer({ data: [{
      id: 'cs2-match-1', startsAt: '2026-12-10T12:00:00Z', status: 'completed', team1Id: 't1', team2Id: 't2', team1Name: 'Ninjas in Pyjamas', team2Name: 'G2',
      team1Score: 0, team2Score: 2, winnerTeamId: 't2', team1: { teamTag: 'NIP', logoUrl: 'x' }, team2: { teamTag: 'G2' }, odds: [{ x: 1 }],
      vetoOrder: [{ map: 'mirage', order: 1, action: 'ban', teamId: 't1', teamName: 'Ninjas in Pyjamas', mapName: 'mirage' }],
    }, { no: 'id' }] }));
    const rows = await fetchDays('2026-12-10', '2026-12-10', true);
    const [url, init] = network.mock.calls[0];
    expect(url).toBe('https://api.citoapi.com/api/v1/cs2/matches?from=2026-12-10&to=2026-12-10&limit=200');
    expect((init.headers as Record<string, string>)['x-api-key']).toBe(KEY);
    expect(rows).toEqual([{
      id: 'cs2-match-1', startsAt: '2026-12-10T12:00:00Z', status: 'completed', team1Id: 't1', team2Id: 't2', team1Name: 'Ninjas in Pyjamas', team2Name: 'G2',
      team1Tag: 'NIP', team2Tag: 'G2', team1Score: 0, team2Score: 2, winnerTeamId: 't2', veto: [{ order: 1, action: 'ban', teamId: 't1', mapName: 'mirage' }],
    }]);
    expect(logs.join('\n')).toContain('480 left this month');
    expect(logs.join('\n')).not.toContain(KEY);
  });

  it('asks once for the same days, however many callers', async () => {
    network.mockImplementation(async () => answer({ data: [] }));
    await Promise.all([fetchDays('2026-12-09', '2026-12-09', true), fetchDays('2026-12-09', '2026-12-09', true)]);
    expect(network).toHaveBeenCalledTimes(1);
  });

  it('asks nothing for a day that is not a date, or without a key', async () => {
    await expect(fetchDays('2026-12-10&x=1', '2026-12-10', true)).rejects.toMatchObject({ status: 400 });
    delete process.env.CITO_API_KEY;
    await expect(fetchDays('2026-12-01', '2026-12-01', true)).rejects.toMatchObject({ status: 503 });
    expect(network).not.toHaveBeenCalled();
  });
});

describe('fetchMaps', () => {
  it('keeps each map\'s score, halves, winner, pick, and players, and nothing else', async () => {
    const [one, two] = await fetchMaps('cs2-match-2', false);
    expect(network.mock.calls[0][0]).toBe('https://api.citoapi.com/api/v1/cs2/matches/cs2-match-2/maps');
    expect(one).toEqual({ mapNumber: 1, mapName: 'Ancient', status: 'completed', team1Score: 13, team2Score: 10, team1Halves: [8, 5], team2Halves: [4, 6], winnerTeamId: 't1', pickTeamId: 't2', playerStats: ten.map(({ playerName, teamId, kills, deaths, adr, rating }) => ({ playerName, teamId, kills, deaths, adr, rating })) });
    expect(two.status).toBe('map_not_played');
  });

  it('does not keep maps that miss players until the match is final, and asks again only after 30 minutes', async () => {
    network.mockImplementation(async () => answer(maps(ten.slice(0, 6))));
    await expect(fetchMaps('cs2-match-3', false)).rejects.toMatchObject({ status: 425 });
    await expect(fetchMaps('cs2-match-3', false)).rejects.toMatchObject({ status: 425 });
    expect(network).toHaveBeenCalledTimes(1);
    // Six hours after the end, whatever Cito has is kept.
    expect((await fetchMaps('cs2-match-4', true))[0].playerStats).toHaveLength(6);
  });

  it('asks nothing for a match number that is not Cito\'s', async () => {
    await expect(fetchMaps('cs2-match-5/../../x', true)).rejects.toMatchObject({ status: 400 });
    expect(network).not.toHaveBeenCalled();
  });
});

describe('the guard', () => {
  it('stops asking once Cito says fewer than 50 calls are left this month', async () => {
    network.mockImplementation(async () => answer(maps(), 49));
    await fetchMaps('cs2-match-6', true);
    const held = await fetchMaps('cs2-match-7', true).catch((err: unknown) => err);
    expect(held).toBeInstanceOf(CitoError);
    expect(held).toMatchObject({ status: 429 });
    expect(network).toHaveBeenCalledTimes(1);
  });
});
