// Tests the server side of a match's in-game details, with both clients faked. No real calls are made.
// The data is the samples saved by scripts/verify-details.mjs on 2026-12-07: GamerLegion vs Team Nemesis
// (DreamLeague Season 30, three games), and a d-tier match OpenDota does not list.

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detailsFailure, getMatchDetails } from './details';
import { detailsRefreshMs, firstPick, mayHaveDetails } from './match-page';
import { fetchGame, fetchHeroes, fetchItems, fetchProMatches, fetchTeamMatches, fetchTeams, OpenDotaError } from './opendota/client';
import type { RawGame, RawHero, RawItem, RawProMatch } from './opendota/raw';
import { fetchMatch, fetchRunning, PandaScoreError } from './pandascore/client';
import { toMatch } from './pandascore/normalize';
import type { RawMatch } from './pandascore/raw';
import type { MatchDetails } from './types';

vi.mock('./pandascore/client', async (original) => ({
  ...(await original<typeof import('./pandascore/client')>()),
  fetchRunning: vi.fn(),
  fetchMatch: vi.fn(),
}));
vi.mock('./opendota/client', async (original) => ({
  ...(await original<typeof import('./opendota/client')>()),
  fetchProMatches: vi.fn(),
  fetchTeams: vi.fn(),
  fetchTeamMatches: vi.fn(),
  fetchGame: vi.fn(),
  fetchHeroes: vi.fn(),
  fetchItems: vi.fn(),
}));

const load = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../fixtures/${path}`, import.meta.url), 'utf8')) as T;
const past = load<RawMatch[]>('pandascore/dota2-past.json');
const pro = load<RawProMatch[]>('opendota/pro-matches.json');
const games: Record<number, RawGame> = { 9126223192: load('opendota/match-9126223192.json'), 9126560679: load('opendota/match-9126560679.json') };
const GL_NEM = 1847928;
const D_TIER = 1835011;
const byId = (id: number) => past.find((m) => m.id === id)!;

beforeEach(() => {
  vi.mocked(fetchRunning).mockReset().mockResolvedValue([]);
  vi.mocked(fetchMatch).mockReset().mockImplementation(async (id) => byId(id));
  vi.mocked(fetchProMatches).mockReset().mockResolvedValue(pro);
  vi.mocked(fetchTeams).mockReset().mockResolvedValue([]);
  vi.mocked(fetchTeamMatches).mockReset().mockResolvedValue([]);
  vi.mocked(fetchHeroes).mockReset().mockResolvedValue(load<Record<string, RawHero>>('opendota/heroes.json'));
  // Keyed by number, as the client gives it.
  vi.mocked(fetchItems).mockReset().mockResolvedValue(Object.fromEntries(Object.values(load<Record<string, RawItem>>('opendota/items.json')).map((i) => [i.id, i])));
  // Only games 1 and 3 were saved. Game 2 answers as OpenDota does for a game it does not have.
  vi.mocked(fetchGame).mockReset().mockImplementation(async (id) => {
    if (games[id]) return games[id];
    throw new OpenDotaError('OpenDota answered 404 for /matches', 404);
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getMatchDetails', () => {
  it('gives each game OpenDota has, with sides as indexes into the match\'s sides', async () => {
    const d = await getMatchDetails(GL_NEM);
    // Game 2 is left out: its game could not be read. The page still shows games 1 and 3.
    expect(d.games.map((g) => [g.number, g.sourceId, g.radiant, g.kills])).toEqual([
      [1, 9126223192, 1, [27, 27]],
      [3, 9126560679, 1, [21, 31]],
    ]);
    expect(vi.mocked(fetchGame).mock.calls.map(([id]) => id).sort()).toEqual([9126223192, 9126424695, 9126560679]);
    // GamerLegion is side 0 on PandaScore: its five players are side 0 here, in the order their heroes were picked.
    expect(d.games[0].players[0].map((p) => p.name)).toEqual(['Fayde', 'Speeed', 'Bignum', 'RCY', 'Yuma']);
  });

  it('leaves out both games when two of them pair with the same OpenDota game', async () => {
    // Game 2 given game 1's start time, as a forfeit or a time typed by hand could. Another number, so the kept match of the tests above is not used.
    const raw = byId(GL_NEM);
    const twin = { ...raw, id: 9001, games: raw.games.map((g) => (g.position === 2 ? { ...g, begin_at: raw.games.find((x) => x.position === 1)!.begin_at } : g)) };
    vi.mocked(fetchMatch).mockImplementation(async (id) => (id === 9001 ? twin : byId(id)));
    expect((await getMatchDetails(9001)).games.map((g) => g.number)).toEqual([3]);
  });

  it('names heroes by number, with no picture, when the list of heroes cannot be had', async () => {
    vi.mocked(fetchHeroes).mockRejectedValue(new OpenDotaError('OpenDota answered 500 for /constants/heroes', 500));
    const d = await getMatchDetails(GL_NEM);
    expect(d.games.map((g) => g.number)).toEqual([1, 3]);
    expect(d.games[0].players[0][0].hero).toEqual({ id: d.games[0].players[0][0].hero.id, name: `Hero ${d.games[0].players[0][0].hero.id}`, picture: null, icon: null });
  });

  it('gives each player\'s items, and names them by number, with no picture, when the list of items cannot be had', async () => {
    const yuma = (d: MatchDetails) => d.games[1].players[0].find((p) => p.name === 'Yuma')!;
    expect(yuma(await getMatchDetails(GL_NEM)).items[0]).toMatchObject({ id: 63, name: 'Power Treads' });
    vi.mocked(fetchItems).mockRejectedValue(new OpenDotaError('OpenDota answered 500 for /constants/items', 500));
    const d = await getMatchDetails(GL_NEM);
    expect(d.games.map((g) => g.number)).toEqual([1, 3]);
    expect(yuma(d).items[0]).toEqual({ id: 63, name: 'Item 63', picture: null });
  });

  it('keeps a finished match for hours, so asking again for its details costs no PandaScore call', async () => {
    vi.mocked(fetchMatch).mockImplementation(async (id) => ({ ...byId(GL_NEM), id }));
    await getMatchDetails(9002);
    await getMatchDetails(9002);
    await getMatchDetails(9002);
    expect(vi.mocked(fetchMatch).mock.calls.filter(([id]) => id === 9002)).toHaveLength(1);
  });

  it('leaves a game out when OpenDota has the other winner', async () => {
    vi.mocked(fetchGame).mockImplementation(async (id) => ({ ...(games[id] ?? games[9126223192]), radiant_win: !(games[id] ?? games[9126223192]).radiant_win }));
    expect((await getMatchDetails(GL_NEM)).games).toEqual([]);
  });

  it('gives nothing, and asks OpenDota nothing, for a game that is not Dota 2', async () => {
    const cs = { ...byId(GL_NEM), id: 1, videogame: { id: 3, name: 'Counter-Strike', slug: 'cs-go' } };
    vi.mocked(fetchMatch).mockResolvedValue(cs);
    expect(await getMatchDetails(1)).toEqual({ games: [] });
    expect(fetchProMatches).not.toHaveBeenCalled();
    expect(fetchGame).not.toHaveBeenCalled();
  });

  it('gives nothing for a d-tier match OpenDota does not list, with no game asked for', async () => {
    expect(await getMatchDetails(D_TIER)).toEqual({ games: [] });
    expect(fetchGame).not.toHaveBeenCalled();
  });

  it('looks in a team\'s own list for a game older than the pro list reaches', async () => {
    // The pro list as it might read days later: only games newer than these.
    vi.mocked(fetchProMatches).mockResolvedValue(pro.map((r) => ({ ...r, start_time: r.start_time + 10 * 86_400 })));
    vi.mocked(fetchTeams).mockResolvedValue([{ team_id: 9964962, name: 'GamerLegion', tag: 'GL', last_match_time: 1 }]);
    vi.mocked(fetchTeamMatches).mockResolvedValue([
      { match_id: 9126223192, start_time: games[9126223192].start_time, radiant: false, opposing_team_name: 'Team Nemesis' },
      { match_id: 9126560679, start_time: games[9126560679].start_time, radiant: false, opposing_team_name: 'Team Nemesis' },
    ]);
    const d = await getMatchDetails(GL_NEM);
    expect(fetchTeamMatches).toHaveBeenCalledWith(9964962);
    expect(d.games.map((g) => g.number)).toEqual([1, 3]);
  });

  it('leaves out a game missing from a pro list that reaches back past it, with no older lookup', async () => {
    vi.mocked(fetchProMatches).mockResolvedValue(pro.filter((r) => r.match_id !== 9126223192));
    expect((await getMatchDetails(GL_NEM)).games.map((g) => g.number)).toEqual([3]);
    expect(fetchTeams).not.toHaveBeenCalled();
  });

  it('still gives the games it found when the older lookup fails', async () => {
    // The pro list now starts after game 1 began, so game 1 needs the older lookup, and that is held back.
    const game2Start = pro.find((r) => r.match_id === 9126424695)!.start_time;
    vi.mocked(fetchProMatches).mockResolvedValue(pro.filter((r) => r.start_time >= game2Start));
    vi.mocked(fetchTeams).mockRejectedValue(new OpenDotaError('Held back /teams', 429));
    expect((await getMatchDetails(GL_NEM)).games.map((g) => g.number)).toEqual([3]);
    expect(fetchTeams).toHaveBeenCalledTimes(1);
  });

  it('fails when OpenDota\'s pro list cannot be read at all', async () => {
    vi.mocked(fetchProMatches).mockRejectedValue(new OpenDotaError('OpenDota answered 502 for /proMatches', 502));
    await expect(getMatchDetails(GL_NEM)).rejects.toMatchObject({ status: 502 });
  });
});

describe('detailsFailure', () => {
  it('says details are paused when our guard held the call back, unavailable when OpenDota failed', async () => {
    const paused = detailsFailure(new OpenDotaError('Held back /proMatches', 429));
    expect([paused.status, await paused.json()]).toEqual([503, { error: 'Game details are paused for a while.' }]);
    const down = detailsFailure(new OpenDotaError('OpenDota answered 500 for /proMatches', 500));
    expect([down.status, await down.json()]).toEqual([502, { error: 'Game details are unavailable right now.' }]);
  });

  it('answers a failure of the match itself as the match routes do', async () => {
    const missing = detailsFailure(new PandaScoreError('PandaScore answered 404 for /matches/1', 404));
    expect([missing.status, await missing.json()]).toEqual([404, { error: 'There is no match with that number.' }]);
  });

  it('calls a network failure a details failure, not a match failure', async () => {
    const down = detailsFailure(new TypeError('fetch failed'));
    expect([down.status, await down.json()]).toEqual([502, { error: 'Game details are unavailable right now.' }]);
  });
});

describe('mayHaveDetails', () => {
  it('is true only for a Dota 2 match of two teams with a finished game', () => {
    const m = toMatch(byId(GL_NEM));
    expect(mayHaveDetails(m)).toBe(true);
    expect(mayHaveDetails({ ...m, game: { ...m.game, slug: 'valorant' } })).toBe(false);
    expect(mayHaveDetails({ ...m, sides: m.sides.slice(0, 1) })).toBe(false);
    expect(mayHaveDetails({ ...m, games: m.games.map((g) => ({ ...g, status: 'upcoming' as const, winner: null })) })).toBe(false);
  });

  it('is true for CS2 only when the match is of the top tier, over, and not decided by forfeit (Cito)', () => {
    const m = toMatch(byId(GL_NEM));
    const cs = { ...m, game: { ...m.game, slug: 'cs-go' }, tier: 's' as const, status: 'finished' as const, forfeit: false };
    expect(mayHaveDetails(cs)).toBe(true);
    expect(mayHaveDetails({ ...cs, tier: 'a' })).toBe(false);
    expect(mayHaveDetails({ ...cs, status: 'live' })).toBe(false);
    expect(mayHaveDetails({ ...cs, forfeit: true })).toBe(false);
    expect(mayHaveDetails({ ...cs, sides: cs.sides.slice(0, 1) })).toBe(false);
  });
});

describe('detailsRefreshMs', () => {
  const m = toMatch(byId(GL_NEM));
  const ended = Date.parse(m.endedAt!);
  const at = (hours: number) => new Date(ended + hours * 3_600_000);
  const game = (number: number) => ({ number }) as unknown as MatchDetails['games'][number];

  it('asks every 5 minutes while a game of a finished match is missing, for 3 hours after the end', () => {
    expect(detailsRefreshMs(m, undefined, at(0.5))).toBe(300_000);
    expect(detailsRefreshMs(m, { games: [game(1), game(3)] }, at(2.9))).toBe(300_000);
    expect(detailsRefreshMs(m, { games: [game(1), game(3)] }, at(3.1))).toBe(false);
  });

  it('stops once every finished game has its details', () => {
    expect(detailsRefreshMs(m, { games: [game(1), game(2), game(3)] }, at(0.5))).toBe(false);
  });

  it('counts a CS2 match\'s maps as its details', () => {
    const map = (number: number) => ({ number }) as unknown as NonNullable<MatchDetails['maps']>[number];
    expect(detailsRefreshMs(m, { games: [], maps: [map(1), map(2)] }, at(0.5))).toBe(300_000);
    expect(detailsRefreshMs(m, { games: [], maps: [map(1), map(2), map(3)] }, at(0.5))).toBe(false);
  });

  it('does not wait for a game that can never have details: one with no winner or no start time', () => {
    const noWinner = { ...m, games: m.games.map((g) => (g.number === 3 ? { ...g, winner: null } : g)) };
    expect(detailsRefreshMs(noWinner, { games: [game(1), game(2)] }, at(0.5))).toBe(false);
    const noStart = { ...m, games: m.games.map((g) => (g.number === 2 ? { ...g, startedAt: null } : g)) };
    expect(detailsRefreshMs(noStart, { games: [game(1), game(3)] }, at(0.5))).toBe(false);
  });

  it('asks every 5 minutes while the match is live, and never before it starts', () => {
    expect(detailsRefreshMs({ ...m, status: 'live' }, { games: [game(1)] }, at(0))).toBe(300_000);
    expect(detailsRefreshMs({ ...m, status: 'upcoming' }, undefined, at(0))).toBe(false);
  });
});

describe('firstPick', () => {
  it('is the side of the first pick, not the first ban', async () => {
    const d = (await getMatchDetails(GL_NEM)).games[0];
    // Game 1: OpenDota's first pick was Dire's (team 1), and GamerLegion (side 0) played Dire.
    expect(d.draft[0].pick).toBe(false);
    expect(firstPick(d)).toBe(0);
    expect(firstPick({ ...d, draft: [] })).toBeNull();
  });
});
