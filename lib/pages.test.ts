// Tests the server side of the team, player, and event pages, with the PandaScore client faked. No real calls are made.
// The data is the samples saved by scripts/verify-pages.mjs: Team Spirit and Yatoro (Dota 2), SHIN (StarCraft 2, no team),
// and the stages of DreamLeague Season 30.

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getEvent, getPlayerPage, getStagePage, getTeamPage, pageFailure } from './pages';
import { fetchBracket, fetchEventStages, fetchMatchesOf, fetchPlayer, fetchRunning, fetchStageMatches, fetchStandings, fetchTeam, PandaScoreError } from './pandascore/client';
import type { RawBracketMatch, RawMatch, RawPlayer, RawStanding, RawTeam, RawTournament } from './pandascore/raw';

vi.mock('./pandascore/client', async (original) => ({
  ...(await original<typeof import('./pandascore/client')>()),
  fetchRunning: vi.fn(),
  fetchTeam: vi.fn(),
  fetchPlayer: vi.fn(),
  fetchMatchesOf: vi.fn(),
  fetchEventStages: vi.fn(),
  fetchStandings: vi.fn(),
  fetchBracket: vi.fn(),
  fetchStageMatches: vi.fn(),
}));

const load = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../fixtures/pandascore/${name}`, import.meta.url), 'utf8')) as T;
const team = load<RawTeam>('page-team-dota2.json');
const teamMatches = load<RawMatch[]>('page-team-matches-dota2.json');
const yatoro = load<RawPlayer>('page-player-dota2.json');
const shin = load<RawPlayer>('page-player-starcraft.json');
const solo = load<RawMatch[]>('page-starcraft-matches.json');
const stages = load<RawTournament[]>('page-serie-stages-dota2.json');
const NOW = new Date('2026-12-06T22:00:00Z');
const [GROUPS, PLAYOFFS, EVENT] = [22545, 22557, 11243];
/** Team Spirit's next match in the sample, as if it had just started. */
const started: RawMatch = { ...teamMatches.find((m) => m.id === 1847931)!, status: 'running', results: [{ team_id: 1669, score: 1 }, { team_id: 1653, score: 0 }] };

beforeEach(() => {
  vi.mocked(fetchRunning).mockReset().mockResolvedValue([]);
  vi.mocked(fetchTeam).mockReset().mockResolvedValue(team);
  vi.mocked(fetchPlayer).mockReset().mockResolvedValue(yatoro);
  vi.mocked(fetchMatchesOf).mockReset().mockResolvedValue(teamMatches);
  vi.mocked(fetchEventStages).mockReset().mockResolvedValue(stages);
  vi.mocked(fetchStandings).mockReset().mockResolvedValue(load<RawStanding[]>('page-standings-dota2.json'));
  vi.mocked(fetchBracket).mockReset().mockResolvedValue(load<RawBracketMatch[]>('page-brackets-dota2.json'));
  vi.mocked(fetchStageMatches).mockReset().mockResolvedValue(load<RawMatch[]>('page-serie-matches-dota2.json'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a team page', () => {
  it('has the team, its roster, what is coming, and its results', async () => {
    const page = await getTeamPage(1669, NOW);
    expect(page.team).toMatchObject({ id: 1669, name: 'Team Spirit', game: { name: 'Dota 2' } });
    expect(page.team.players).toHaveLength(7);
    expect(page.upcoming?.map((m) => m.id)).toEqual([1847931]);
    expect(page.results).toHaveLength(39);
    expect(fetchMatchesOf).toHaveBeenCalledWith('teams', 1669);
  });

  it('shows a match that is live now with its live score, even when the team\'s own list is behind', async () => {
    vi.mocked(fetchRunning).mockResolvedValue([started]);
    const page = await getTeamPage(1669, NOW);
    expect(page.upcoming?.[0]).toMatchObject({ id: 1847931, status: 'live' });
    expect(page.upcoming?.[0].sides.map((s) => s.score).sort()).toEqual([0, 1]);
    expect(page.upcoming).toHaveLength(1);

    vi.mocked(fetchMatchesOf).mockResolvedValue(teamMatches.filter((m) => m.id !== 1847931));
    expect((await getTeamPage(1669, NOW)).upcoming?.map((m) => m.id)).toEqual([1847931]);
  });

  it('still shows the team when its matches cannot be loaded', async () => {
    vi.mocked(fetchMatchesOf).mockRejectedValue(new PandaScoreError('held back', 429));
    vi.mocked(fetchRunning).mockRejectedValue(new Error('down'));
    const page = await getTeamPage(1669, NOW);
    expect(page).toMatchObject({ team: { name: 'Team Spirit' }, upcoming: null, results: null });
  });

  it('fails when there is no such team, without asking for its matches', async () => {
    vi.mocked(fetchTeam).mockRejectedValue(new PandaScoreError('no', 404));
    await expect(getTeamPage(5, NOW)).rejects.toMatchObject({ status: 404 });
    expect(fetchMatchesOf).not.toHaveBeenCalled();
  });
});

describe('a player page', () => {
  it('gives a player on a team their teammates, their own results, and the team\'s next match', async () => {
    const played = teamMatches.filter((m) => m.status === 'finished').slice(0, 6);
    vi.mocked(fetchMatchesOf).mockImplementation(async (kind) => (kind === 'players' ? played : teamMatches));
    const page = await getPlayerPage(30258, NOW);
    expect(page.player).toMatchObject({ handle: 'Yatoro', role: '1', team: { id: 1669 }, game: { name: 'Dota 2' } });
    expect(page.teammates).toHaveLength(6);
    expect(page.teammates?.some((p) => p.id === 30258)).toBe(false);
    expect(page.results).toHaveLength(6);
    expect(page.upcoming?.map((m) => m.id)).toEqual([1847931]);
    expect(fetchMatchesOf).toHaveBeenCalledWith('players', 30258);
    expect(fetchMatchesOf).toHaveBeenCalledWith('teams', 1669);
  });

  it('gives a player with no team their own matches, and asks for no team', async () => {
    vi.mocked(fetchPlayer).mockResolvedValue(shin);
    const coming: RawMatch = { ...solo[0], id: 99, status: 'not_started', begin_at: '2026-12-08T10:00:00Z', scheduled_at: '2026-12-08T10:00:00Z' };
    vi.mocked(fetchMatchesOf).mockResolvedValue([coming, ...solo]);
    const page = await getPlayerPage(43052, NOW);
    expect(page.player).toMatchObject({ handle: 'SHIN', team: null });
    expect(page.teammates).toEqual([]);
    expect(page.upcoming?.map((m) => m.id)).toEqual([99]);
    expect(page.results?.length).toBeGreaterThan(0);
    expect(page.results?.[0].sides[0].competitor.kind).toBe('player');
    expect(fetchTeam).not.toHaveBeenCalled();
    expect(fetchMatchesOf).toHaveBeenCalledTimes(1);
  });

  it('still shows the player when a part cannot be loaded', async () => {
    vi.mocked(fetchTeam).mockRejectedValue(new Error('down'));
    vi.mocked(fetchMatchesOf).mockRejectedValue(new Error('down'));
    const page = await getPlayerPage(30258, NOW);
    expect(page).toMatchObject({ player: { handle: 'Yatoro' }, teammates: null, upcoming: null, results: null });
  });

  it('fails when there is no such player', async () => {
    vi.mocked(fetchPlayer).mockRejectedValue(new PandaScoreError('no', 404));
    await expect(getPlayerPage(5, NOW)).rejects.toMatchObject({ status: 404 });
  });
});

describe('an event page', () => {
  it('has the event with every stage, finished ones included', async () => {
    const event = await getEvent(EVENT, new Date('2027-06-01T00:00:00Z'));
    expect(event).toMatchObject({ id: EVENT, name: 'DreamLeague Season 30 2026', game: { name: 'Dota 2' }, tier: 's', setting: 'online', teamCount: 24 });
    expect(event.stages.map((s) => [s.id, s.name, s.hasBracket])).toEqual([[GROUPS, 'Group Stage', false], [PLAYOFFS, 'Playoffs', true]]);
    expect(event.stages[0].lineups).toHaveLength(24);
  });

  it('answers 404 for a number no stage belongs to', async () => {
    vi.mocked(fetchEventStages).mockResolvedValue([]);
    await expect(getEvent(5, NOW)).rejects.toMatchObject({ status: 404 });
  });

  it('gives a group stage its standings and its matches', async () => {
    const page = await getStagePage(EVENT, GROUPS, NOW);
    expect(page.bracket).toBeNull();
    expect(page.standings).toHaveLength(24);
    expect(page.standings?.[0]).toMatchObject({ rank: 1, competitor: { name: 'Team Yandex' }, wins: 5, losses: 0, gameWins: 10, gameLosses: 0 });
    expect(page.matches?.length).toBeGreaterThan(0);
    expect(fetchBracket).not.toHaveBeenCalled();
  });

  it('gives a bracket stage its bracket, with the event and the game filled in', async () => {
    const page = await getStagePage(EVENT, PLAYOFFS, NOW);
    expect(page.standings).toBeNull();
    expect(page.bracket).toHaveLength(14);
    expect(page.bracket?.[0].match).toMatchObject({ game: { name: 'Dota 2' }, event: { id: EVENT, name: 'DreamLeague Season 30 2026' }, stage: { id: PLAYOFFS, name: 'Playoffs' }, tier: 's' });
    const starts = page.matches!.map((m) => m.startsAt ?? '');
    expect(starts).toEqual([...starts].sort());
    expect(fetchStandings).not.toHaveBeenCalled();
    expect(fetchStageMatches).not.toHaveBeenCalled();
  });

  it('lays a live score over a bracket match', async () => {
    const raw = load<RawBracketMatch[]>('page-brackets-dota2.json')[13];
    const playoffs = stages.find((s) => s.id === PLAYOFFS)!;
    const live: RawMatch = { ...teamMatches[0], id: raw.id, status: 'running', tournament: playoffs };
    vi.mocked(fetchRunning).mockResolvedValue([live]);
    const page = await getStagePage(EVENT, PLAYOFFS, NOW);
    expect(page.bracket?.find((b) => b.match.id === raw.id)).toMatchObject({ label: 'Upper Bracket Quarterfinal 1', match: { status: 'live' } });
  });

  it('treats a stage with no table yet as an empty table, not a failure', async () => {
    vi.mocked(fetchStandings).mockRejectedValue(new PandaScoreError('Record not found', 404));
    expect((await getStagePage(EVENT, GROUPS, NOW)).standings).toEqual([]);
  });

  it('keeps the rest of a stage when one part fails', async () => {
    vi.mocked(fetchStandings).mockRejectedValue(new PandaScoreError('down', 500));
    const page = await getStagePage(EVENT, GROUPS, NOW);
    expect(page.standings).toBeNull();
    expect(page.matches?.length).toBeGreaterThan(0);

    vi.mocked(fetchBracket).mockRejectedValue(new Error('down'));
    expect(await getStagePage(EVENT, PLAYOFFS, NOW)).toEqual({ standings: null, bracket: null, matches: null });
  });

  it('refuses a stage that is not one of the event\'s own, without asking for it', async () => {
    await expect(getStagePage(EVENT, 22476, NOW)).rejects.toMatchObject({ status: 404 });
    expect(fetchStandings).not.toHaveBeenCalled();
    expect(fetchBracket).not.toHaveBeenCalled();
    expect(fetchStageMatches).not.toHaveBeenCalled();
  });
});

describe('when a page cannot be loaded', () => {
  it('answers in words a visitor can be shown', async () => {
    const said = async (err: unknown) => { const res = pageFailure(err, 'team'); return [res.status, ((await res.json()) as { error: string }).error]; };
    expect(await said(new PandaScoreError('no', 404))).toEqual([404, 'There is no team with that number.']);
    expect(await said(new PandaScoreError('held back', 429))).toEqual([503, 'Team, player, and event pages are paused for up to an hour. Live scores are not affected.']);
    expect(await said(new Error('boom'))).toEqual([502, 'This team is unavailable right now.']);
  });
});
