// Tests search ranking against real PandaScore search results saved in fixtures/pandascore.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seriesToEvents } from './pandascore/normalize';
import type { RawPlayer, RawSerieFull, RawTeam } from './pandascore/raw';
import { cleanQuery, clubName, findEvents, rankPlayers, rankTeams, teamQuery } from './search';

const load = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../fixtures/pandascore/${name}`, import.meta.url), 'utf8')) as T;
/** Every team with "spirit" in its name: 24 of them, across six games. */
const spirit = load<RawTeam[]>('search-teams.json');
/** Players found for "s1mple" and for "yator". */
const players = load<RawPlayer[]>('search-players.json');
const events = seriesToEvents(load<RawSerieFull[]>('series-running.json'), new Date('2026-12-06T19:08:00Z'));

describe('cleanQuery', () => {
  it('tidies what was typed', () => {
    expect(cleanQuery('  Team   SPIRIT ')).toBe('team spirit');
    expect(cleanQuery('G2')).toBe('g2');
  });

  it('refuses text that is too short or too long', () => {
    expect(cleanQuery('a')).toBeNull();
    expect(cleanQuery('   ')).toBeNull();
    expect(cleanQuery('x'.repeat(41))).toBeNull();
  });
});

describe('teamQuery', () => {
  it('drops the filler words a club name may or may not carry', () => {
    expect(teamQuery('team spirit')).toBe('spirit');
    expect(teamQuery('g2 esports')).toBe('g2');
    expect(teamQuery('the mongolz')).toBe('mongolz');
    expect(teamQuery('spirit')).toBe('spirit');
  });

  it('keeps the text when nothing useful would be left', () => {
    expect(teamQuery('team')).toBe('team');
    expect(teamQuery('a esports')).toBe('a esports');
  });
});

describe('clubName', () => {
  const team = (id: number, name: string, acronym: string | null): RawTeam => ({ id, name, acronym });

  it('names the club behind a short name, so its teams in other games can be found', () => {
    const found = [team(1, 'Natus Vincere', 'NAVI'), team(2, 'NAVI Junior', 'NAVI.J'), team(3, 'Natus Vincere', 'Navi'), team(4, 'NAVI Celestials', 'NAVI')];
    expect(clubName(found, 'navi')).toBe('Natus Vincere');
  });

  it('is not needed when the name itself has the text, or nothing matches', () => {
    expect(clubName(spirit, 'spirit')).toBeNull();
    expect(clubName([team(1, 'G2 Esports', 'G2')], 'g2')).toBeNull();
    expect(clubName([team(1, 'Cloud9', null)], 'c9')).toBeNull();
    expect(clubName([], 'navi')).toBeNull();
  });
});

describe('rankTeams', () => {
  it('puts the real teams ahead of academy teams and look-alikes', () => {
    const top = rankTeams(spirit, teamQuery('team spirit'));
    expect(top).toHaveLength(8);
    // The Counter-Strike team is called "Spirit" and the Dota 2 team "Team Spirit". Both are found, in tab order.
    expect(top[0]).toMatchObject({ name: 'Spirit', game: 'Counter-Strike', id: 124523 });
    expect(top.slice(0, 3)).toContainEqual(expect.objectContaining({ name: 'Team Spirit', game: 'Dota 2', id: 1669 }));
    // "Team Spirit" counts as an exact match, so all of them come before any academy team.
    const firstAcademy = top.findIndex((t) => /academy/i.test(t.name));
    expect(top.slice(0, firstAcademy).every((t) => t.name === 'Spirit' || t.name === 'Team Spirit')).toBe(true);
    expect(firstAcademy).toBeGreaterThan(2);
  });

  it('says which game each team plays, because a club has one team per game', () => {
    const top = rankTeams(spirit, 'team spirit');
    expect(new Set(top.filter((t) => t.name === 'Team Spirit').map((t) => t.game)).size).toBeGreaterThan(1);
    expect(top.every((t) => typeof t.id === 'number' && t.name.length > 0)).toBe(true);
  });

  it('matches a short name exactly, ahead of names that merely start with the text', () => {
    const teams: RawTeam[] = [
      { id: 1, name: 'NAVI Junior', acronym: 'NAVI.J', players: [{ id: 1, name: 'a' }], modified_at: '2026-12-06T00:00:00Z' },
      { id: 2, name: 'Natus Vincere', acronym: 'NAVI', players: [{ id: 2, name: 'b' }], modified_at: '2026-01-01T00:00:00Z' },
    ];
    expect(rankTeams(teams, 'navi').map((t) => t.name)).toEqual(['Natus Vincere', 'NAVI Junior']);
  });

  it('reads a short name whatever its spelling: PandaScore has "NAVI", "Navi" and "Na`Vi" for one club', () => {
    const teams: RawTeam[] = [
      { id: 1, name: 'NAVI Junior', acronym: 'NAVI.J', players: [{ id: 1, name: 'a' }], current_videogame: { id: 1, name: 'Counter-Strike', slug: 'cs' } },
      { id: 2, name: 'Natus Vincere', acronym: 'Na`Vi', players: [{ id: 2, name: 'b' }], current_videogame: { id: 4, name: 'Dota 2', slug: 'dota2' } },
      { id: 3, name: 'Natus Vincere', acronym: 'Navi', players: [{ id: 3, name: 'c' }], current_videogame: { id: 1, name: 'LoL', slug: 'lol' } },
    ];
    expect(rankTeams(teams, 'navi').map((t) => [t.name, t.game])).toEqual([['Natus Vincere', 'LoL'], ['Natus Vincere', 'Dota 2'], ['NAVI Junior', 'Counter-Strike']]);
  });

  it('lists a club\'s teams in the order of the game tabs, so the bigger games are never cut off', () => {
    const games = ['PUBG', 'King of Glory', 'LoL Wild Rift', 'Rainbow 6 Siege', 'Mobile Legends: Bang Bang', 'Valorant', 'LoL', 'Fortnite', 'Apex Legends', 'Dota 2', 'Counter-Strike'];
    const club: RawTeam[] = games.map((name, i) => ({
      id: i + 1, name: 'Natus Vincere', acronym: 'NAVI', players: [{ id: i, name: 'p' }], current_videogame: { id: i, name, slug: name },
      modified_at: `2026-12-${String(20 - i).padStart(2, '0')}T00:00:00Z`, // the smaller games changed most recently
    }));
    const top = rankTeams(club, 'navi');
    expect(top).toHaveLength(8);
    expect(top.slice(0, 4).map((t) => t.game)).toEqual(['Counter-Strike', 'LoL', 'Dota 2', 'Valorant']);
  });

  it('puts a team with no players after one with players', () => {
    const teams: RawTeam[] = [
      { id: 1, name: 'Echo', players: [], modified_at: '2026-12-06T00:00:00Z' },
      { id: 2, name: 'Echo', players: [{ id: 2, name: 'b' }], modified_at: '2020-01-01T00:00:00Z' },
    ];
    expect(rankTeams(teams, 'echo').map((t) => t.id)).toEqual([2, 1]);
  });
});

describe('rankPlayers', () => {
  it('finds the well-known player first', () => {
    const top = rankPlayers(players, 's1mple');
    expect(top[0]).toMatchObject({ id: 17541, name: 's1mple', realName: 'Aleksandr Kostyliev', game: 'Counter-Strike' });
    expect(top[0].team?.name).toBe('BC.Game Esports');
    expect(top[0].photo).toMatch(/^https:/);
    // The other "s1mple" has no team. The longer name comes last.
    expect(top.filter((p) => /s1mple/i.test(p.name)).map((p) => p.id)).toEqual([17541, 59479, 51241]);
  });

  it('works on part of a name', () => {
    const top = rankPlayers(players, 'yator');
    expect(top[0]).toMatchObject({ id: 30258, name: 'Yatoro', game: 'Dota 2' });
    expect(top[0].team?.name).toBe('Team Spirit');
  });
});

describe('findEvents', () => {
  it('finds an event by any of its words', () => {
    expect(findEvents(events, 'dreamleague').map((e) => e.name)).toEqual(['DreamLeague Season 30 2026']);
    expect(findEvents(events, 'major singapore')[0]).toMatchObject({ name: 'PGL Major Singapore 2026', game: 'Counter-Strike', league: 'PGL Major' });
    expect(findEvents(events, 'zzzz')).toEqual([]);
  });

  it('lists an event once, bigger events first', () => {
    const found = findEvents([...events, ...events], '20', 50);
    expect(new Set(found.map((e) => e.id)).size).toBe(found.length);
    const tiers = found.map((e) => 'sabcd'.indexOf(events.find((x) => x.id === e.id)?.tier ?? 'd'));
    expect(tiers.slice(0, 3)).toEqual([...tiers.slice(0, 3)].sort((a, b) => a - b));
  });
});
