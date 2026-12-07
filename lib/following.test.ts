// Tests the follow list: reading it back, changing it, and matching it against real matches.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NOTHING, followsGame, followsMatch, interest, likesGame, parse, refreshPlayerTeam, starred, teamCard, teamIds, toggleEvent, toggleGame, togglePlayer, toggleTeam, type Following } from './following';
import { parseTeamIds } from './matches';
import { toMatch } from './pandascore/normalize';
import type { RawMatch } from './pandascore/raw';
import type { Match, PlayerCard, TeamCard } from './types';

const load = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../fixtures/pandascore/${name}`, import.meta.url), 'utf8')) as T;
const running = load<RawMatch[]>('matches-running.json').map(toMatch);
/** FaZe Vegas against Los Angeles Thieves, Call of Duty, live. */
const cod = running.find((m) => m.id === 1834890) as Match;
/** A smaller Valorant match, live. */
const val = running.find((m) => m.id === 1830773) as Match;

const faze: TeamCard = teamCard(cod.sides[0].competitor, cod.game.name);
const simp: PlayerCard = { id: 900, name: 'Simp', realName: null, photo: null, game: 'Call of Duty', team: { id: faze.id, name: faze.name } };

describe('saving and reading', () => {
  it('reads back what was saved', () => {
    const f = toggleGame(togglePlayer(toggleTeam(NOTHING, faze), simp), 'Dota 2');
    expect(parse(JSON.stringify(f))).toEqual(f);
  });

  it('starts empty, and survives damaged or foreign data', () => {
    expect(parse(null)).toBe(NOTHING);
    expect(parse('not json')).toBe(NOTHING);
    expect(parse('null')).toEqual(NOTHING);
    expect(parse('{"teams":"x","games":[1,"Dota 2",null]}')).toEqual({ ...NOTHING, games: ['Dota 2'] });
    expect(parse(JSON.stringify({ teams: [faze, { id: 'x', name: 'Bad' }, null, { name: 'No id' }] })).teams).toEqual([faze]);
  });

  it('drops an entry whose number our own route would refuse, so one bad entry cannot break the rest', () => {
    const bad = [1.5, -3, 0, 1e12, '7', null].map((id) => ({ id, name: 'Bad' }));
    const saved = parse(JSON.stringify({ teams: [...bad, faze], players: bad, events: bad }));
    expect(saved.teams).toEqual([faze]);
    expect(saved.players).toEqual([]);
    expect(saved.events).toEqual([]);
    expect(parseTeamIds(teamIds(saved).join(','))).toEqual([faze.id]);
  });

  it('never hands the page a value of the wrong kind', () => {
    const odd = { teams: [{ id: 1, name: 'A', game: { nested: true }, logo: 5, extra: 'x' }], players: [{ id: 2, name: 'P', team: 'none' }, { id: 3, name: 'Q', team: { id: 9, name: 'Nine', logo: [] } }], events: [{ id: 4, name: 'E' }] };
    expect(parse(JSON.stringify(odd))).toEqual({
      teams: [{ id: 1, name: 'A', short: null, logo: null, logoDark: null, game: null }],
      players: [
        { id: 2, name: 'P', realName: null, photo: null, game: null, team: null },
        { id: 3, name: 'Q', realName: null, photo: null, game: null, team: { id: 9, name: 'Nine' } },
      ],
      events: [{ id: 4, name: 'E', league: 'E', logo: null, game: null }],
      games: [],
    });
  });
});

describe('following and unfollowing', () => {
  it('adds on the first tap and removes on the second, without changing the old list', () => {
    const one = toggleTeam(NOTHING, faze);
    expect(one.teams).toEqual([faze]);
    expect(NOTHING.teams).toEqual([]);
    expect(toggleTeam(one, faze).teams).toEqual([]);
    expect(toggleGame(toggleGame(NOTHING, 'Dota 2'), 'Dota 2').games).toEqual([]);
    const event = { id: cod.event.id, name: cod.event.name, league: cod.event.league, logo: cod.event.logo, game: cod.game.name };
    expect(toggleEvent(toggleEvent(NOTHING, event), event).events).toEqual([]);
  });

  it('brings a followed player\'s team up to date, and leaves everything else as it was', () => {
    const f: Following = { ...NOTHING, players: [{ ...simp, id: 1, team: { id: 7, name: 'Seven' } }, { ...simp, id: 2, team: null }] };
    const moved = refreshPlayerTeam(f, 1, { id: 8, name: 'Eight' });
    expect(moved.players.map((p) => p.team)).toEqual([{ id: 8, name: 'Eight' }, null]);
    expect(refreshPlayerTeam(f, 1, null).players[0].team).toBeNull();
    expect(refreshPlayerTeam(f, 2, { id: 8, name: 'Eight' }).players[1].team).toEqual({ id: 8, name: 'Eight' });
    // Nothing to change: the same list, so the page does not save it again.
    expect(refreshPlayerTeam(f, 1, { id: 7, name: 'Seven, renamed' })).toBe(f);
    expect(refreshPlayerTeam(f, 2, null)).toBe(f);
    expect(refreshPlayerTeam(f, 99, { id: 8, name: 'Eight' })).toBe(f);
  });

  it('lists every number to look matches up by, once, in order: teams, players\' teams, and players with no team', () => {
    const f: Following = { ...NOTHING, teams: [{ ...faze, id: 50 }, faze], players: [simp, { ...simp, id: 901, team: { id: 7, name: 'Seven' } }, { ...simp, id: 902, team: null }] };
    const own = simp.team ? [simp.team.id] : [simp.id];
    expect(teamIds(f)).toEqual([...new Set([7, 50, 902, faze.id, ...own])].sort((a, b) => a - b));
  });
});

describe('matching against matches', () => {
  it('knows a followed team', () => {
    const f = toggleTeam(NOTHING, faze);
    expect(followsMatch(f, cod)).toBe(true);
    expect(followsMatch(f, val)).toBe(false);
    expect(starred(f, cod.sides[0].competitor)).toBe(true);
    expect(starred(f, cod.sides[1].competitor)).toBe(false);
    expect(starred(f, null)).toBe(false);
  });

  it('counts the team of a followed player, without starring the team', () => {
    const f = togglePlayer(NOTHING, simp);
    expect(followsMatch(f, cod)).toBe(true);
    expect(starred(f, cod.sides[0].competitor)).toBe(false);
  });

  it('knows a followed solo player, and does not mix up player and team numbers', () => {
    const solo: Match = { ...cod, sides: [{ ...cod.sides[0], competitor: { ...cod.sides[0].competitor, kind: 'player', id: 900 } }, cod.sides[1]] };
    expect(followsMatch(togglePlayer(NOTHING, { ...simp, team: null }), solo)).toBe(true);
    // A followed team with the same number as a solo player is a different thing.
    expect(followsMatch(toggleTeam(NOTHING, { ...faze, id: 900 }), solo)).toBe(false);
  });

  it('knows a followed event', () => {
    const f = toggleEvent(NOTHING, { id: val.event.id, name: val.event.name, league: val.event.league, logo: null, game: val.game.name });
    expect(followsMatch(f, val)).toBe(true);
    expect(followsMatch(f, cod)).toBe(false);
  });

  it('ranks a followed match ahead of a followed game, ahead of the rest', () => {
    const f = toggleGame(toggleTeam(NOTHING, faze), 'Valorant');
    expect(interest(f, cod)).toBe(0);
    expect(interest(f, val)).toBe(1);
    expect(interest(NOTHING, cod)).toBe(2);
  });

  it('counts a game as the visitor\'s when they picked it, or follow a team, a player, or an event in it', () => {
    const cup = { id: 5, name: 'Some Cup', league: 'Some Cup', logo: null, game: 'Dota 2' };
    expect(likesGame(toggleGame(NOTHING, 'Valorant'), 'Valorant')).toBe(true);
    expect(likesGame(toggleTeam(NOTHING, faze), 'Call of Duty')).toBe(true);
    expect(likesGame(togglePlayer(NOTHING, simp), 'Call of Duty')).toBe(true);
    expect(likesGame(toggleEvent(NOTHING, cup), 'Dota 2')).toBe(true);
    expect(likesGame(toggleTeam(NOTHING, faze), 'Valorant')).toBe(false);
    expect(likesGame(NOTHING, 'Call of Duty')).toBe(false);
    // A team saved with no game says nothing about games.
    expect(likesGame(toggleTeam(NOTHING, { ...faze, game: null }), 'Call of Duty')).toBe(false);
    // Picking a game by hand stays a separate thing. Only that switches its button on.
    expect(followsGame(toggleTeam(NOTHING, faze), 'Call of Duty')).toBe(false);
  });

  it('ranks other matches in the game of a followed team ahead of other games', () => {
    const other = running.find((m) => m.game.name === 'Call of Duty' && !m.sides.some((s) => s.competitor.id === faze.id)) as Match;
    expect(other).toBeDefined();
    const f = toggleTeam(NOTHING, faze);
    expect(interest(f, other)).toBe(1);
    expect(interest(f, val)).toBe(2);
  });
});
