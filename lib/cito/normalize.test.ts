// Tests the pairing of a PandaScore CS2 match with Cito's, and the turning of Cito's maps into ours. No network.
// The data is made up in Cito's shape: Cito's terms forbid passing its own data on, so none of it is in the repository.

import { describe, expect, it } from 'vitest';
import type { Match } from '../types';
import { mapLabel, pairMatch, toMaps, toVeto } from './normalize';
import type { RawCitoMatch, RawMap, RawMapPlayer } from './raw';

const START = '2026-12-10T12:05:00Z';

/** A finished best of 3 between Alpha Wolves (side 0) and NOX (side 1). `winners`: each game's winner, by side. */
function match(winners: (0 | 1)[] = [1, 1]): Match {
  const score = [winners.filter((w) => w === 0).length, winners.filter((w) => w === 1).length];
  return {
    id: 1,
    game: { id: 3, slug: 'cs-go', name: 'Counter-Strike' },
    tier: 's',
    status: 'finished',
    forfeit: false,
    startsAt: START,
    endedAt: '2026-12-10T14:00:00Z',
    sides: [
      { competitor: { kind: 'team', id: 10, name: 'Alpha Wolves', short: 'AW', logo: null }, score: score[0] },
      { competitor: { kind: 'team', id: 20, name: 'NOX', short: 'NOX', logo: null }, score: score[1] },
    ],
    games: winners.map((w, i) => ({ number: i + 1, status: 'finished', winner: w, minutes: 45, startedAt: START })),
  } as unknown as Match;
}

/** Cito's row: team 1 is Northern Lights (NOX), team 2 Alpha Wolves, so Cito lists them the other way round. */
function row(over: Partial<RawCitoMatch> = {}): RawCitoMatch {
  return {
    id: 'cs2-match-1001',
    startsAt: '2026-12-10T12:00:00.000Z',
    status: 'completed',
    team1Id: 'cs2-team-1',
    team2Id: 'cs2-team-2',
    team1Name: 'Northern Lights',
    team2Name: 'Alpha Wolves',
    team1Tag: 'NOX',
    team2Tag: 'AW',
    team1Score: 2,
    team2Score: 0,
    winnerTeamId: 'cs2-team-1',
    veto: [
      { order: 2, action: 'ban', teamId: 'cs2-team-1', mapName: 'inferno' },
      { order: 1, action: 'ban', teamId: 'cs2-team-2', mapName: 'mirage' },
      { order: 3, action: 'pick', teamId: 'cs2-team-2', mapName: 'ancient' },
      { order: 4, action: 'pick', teamId: 'cs2-team-1', mapName: 'dust2' },
      { order: 5, action: 'ban', teamId: 'cs2-team-9', mapName: 'train' },
      { order: 6, action: 'decider', teamId: null, mapName: 'nuke' },
    ],
    ...over,
  };
}

const player = (name: string, teamId: string, kills: number, deaths: number, rating: number | null): RawMapPlayer =>
  ({ playerName: name, teamId, kills, deaths, adr: 80.4, rating });

function map(n: number, name: string, winner: 1 | 2, score: [number, number], over: Partial<RawMap> = {}): RawMap {
  return {
    mapNumber: n,
    mapName: name,
    status: 'completed',
    team1Score: score[0],
    team2Score: score[1],
    team1Halves: [8, 5],
    team2Halves: [4, 6],
    winnerTeamId: `cs2-team-${winner}`,
    pickTeamId: n === 1 ? 'cs2-team-2' : 'cs2-team-1',
    playerStats: [
      player('lumen', 'cs2-team-1', 21, 12, 1.34),
      player('howl', 'cs2-team-2', 14, 17, 0.99),
      player('glow', 'cs2-team-1', 19, 8, 1.38),
      player('fang', 'cs2-team-2', 15, 14, null),
      player('pack', 'cs2-team-2', 13, 12, 1.04),
    ],
    ...over,
  };
}

describe('pairMatch', () => {
  it('pairs by both team names and the start time, and knows when Cito lists the teams the other way round', () => {
    expect(pairMatch(match(), [row({ team1Name: 'NOX' })])).toEqual({ row: row({ team1Name: 'NOX' }), flip: true });
    const straight = row({ team1Name: 'Alpha Wolves', team1Tag: 'AW', team2Name: 'NOX', team2Tag: 'NOX' });
    expect(pairMatch(match(), [straight])?.flip).toBe(false);
  });

  it('pairs a team by its short name: PandaScore\'s "NOX" is Cito\'s "Northern Lights", tag "NOX" (as "NIP" and "Ninjas in Pyjamas")', () => {
    expect(pairMatch(match(), [row()])?.row.id).toBe('cs2-match-1001');
    expect(pairMatch(match(), [row({ team1Tag: null })])).toBeNull();
  });

  it('pairs only within 3 hours of the start', () => {
    expect(pairMatch(match(), [row({ startsAt: '2026-12-10T15:00:00Z' })])?.row.id).toBe('cs2-match-1001');
    expect(pairMatch(match(), [row({ startsAt: '2026-12-10T15:10:00Z' })])).toBeNull();
    expect(pairMatch(match(), [row({ startsAt: null })])).toBeNull();
  });

  it('does not pair when only one team matches, or when two Cito matches would do', () => {
    expect(pairMatch(match(), [row({ team2Name: 'Bravo', team2Tag: 'BRV' })])).toBeNull();
    expect(pairMatch(match(), [row(), row({ id: 'cs2-match-1002', startsAt: '2026-12-10T13:00:00Z' })])).toBeNull();
    expect(pairMatch(match(), [row(), row({ id: 'cs2-match-1003', team2Name: 'Bravo', team2Tag: 'BRV' })])?.row.id).toBe('cs2-match-1001');
  });
});

describe('toMaps', () => {
  const pair = { row: row(), flip: true };

  it('gives each played map in PandaScore\'s side order: rounds, halves, who picked it, and players by rating', () => {
    const raw = [map(1, 'Ancient', 1, [13, 10]), map(2, 'Dust2', 1, [16, 14], { team1Halves: [6, 6], team2Halves: [6, 6] }), map(3, 'Nuke', 1, [0, 0], { status: 'map_not_played' })];
    const maps = toMaps(match(), pair, raw)!;
    expect(maps.map((x) => [x.number, x.name, x.rounds, x.pick])).toEqual([[1, 'Ancient', [10, 13], 0], [2, 'Dust2', [14, 16], 1]]);
    expect(maps[0].halves).toEqual([[4, 6], [8, 5]]);
    // Alpha Wolves (side 0) is Cito's team 2; a line with no rating comes last.
    expect(maps[0].players[0].map((p) => p.name)).toEqual(['pack', 'howl', 'fang']);
    expect(maps[0].players[1].map((p) => p.name)).toEqual(['glow', 'lumen']);
    expect(maps[0].players[1][0]).toEqual({ name: 'glow', kills: 19, deaths: 8, adr: 80.4, rating: 1.38 });
  });

  it('gives nothing when Cito\'s maps give another series score', () => {
    expect(toMaps(match(), pair, [map(1, 'Ancient', 1, [13, 10])])).toBeNull();
    expect(toMaps(match(), pair, [map(1, 'Ancient', 2, [10, 13]), map(2, 'Dust2', 1, [13, 4])])).toBeNull();
    expect(toMaps(match(), pair, [map(1, 'Ancient', 1, [13, 10]), map(2, 'Dust2', 1, [13, 4], { winnerTeamId: 'cs2-team-9' })])).toBeNull();
  });

  it('leaves out a map whose winner is not PandaScore\'s winner of that game', () => {
    // PandaScore: NOX, Alpha Wolves, NOX. Cito: Alpha Wolves, NOX, NOX. The same series score, but maps 1 and 2 disagree.
    const raw = [map(1, 'Ancient', 2, [10, 13]), map(2, 'Dust2', 1, [13, 7]), map(3, 'Nuke', 1, [13, 11])];
    expect(toMaps(match([1, 0, 1]), pair, raw)?.map((x) => x.number)).toEqual([3]);
  });

  it('has no halves when Cito has none', () => {
    expect(toMaps(match(), pair, [map(1, 'Ancient', 1, [13, 10], { team1Halves: null }), map(2, 'Dust2', 1, [13, 4])])![0].halves).toBeNull();
  });
});

describe('toVeto', () => {
  it('gives the veto in order, in PandaScore\'s sides, and leaves out a step by a team of neither side', () => {
    expect(toVeto({ row: row(), flip: true })).toEqual([
      { action: 'ban', side: 0, map: 'Mirage' },
      { action: 'ban', side: 1, map: 'Inferno' },
      { action: 'pick', side: 0, map: 'Ancient' },
      { action: 'pick', side: 1, map: 'Dust2' },
      { action: 'left', side: null, map: 'Nuke' },
    ]);
  });
});

describe('mapLabel', () => {
  it('writes a map as players do', () => {
    expect([mapLabel('dust2'), mapLabel('de_ancient'), mapLabel('Overpass'), mapLabel(''), mapLabel(null)]).toEqual(['Dust2', 'Ancient', 'Overpass', null, null]);
  });
});
