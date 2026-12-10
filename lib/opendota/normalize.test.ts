// Tests the pairing and the shaping of OpenDota data, on the samples saved by scripts/verify-details.mjs on 2026-12-07:
// the four DreamLeague Season 30 series of that day, as PandaScore and OpenDota each listed them.

import { readFileSync } from 'node:fs';
import type { RemotePattern } from 'next/dist/shared/lib/image-config';
import { matchRemotePattern } from 'next/dist/shared/lib/match-remote-pattern';
import { describe, expect, it } from 'vitest';
import nextConfig from '../../next.config';
import { toMatch } from '../pandascore/normalize';
import type { RawMatch } from '../pandascore/raw';
import type { Competitor } from '../types';
import { core, findTeam, fromProMatch, fromTeamMatch, heroPicture, itemPicture, pairGame, sameTeam, toGameDetails, toHero, toItem, winnerOf } from './normalize';
import type { RawGame, RawHero, RawItem, RawProMatch } from './raw';

const load = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../fixtures/${path}`, import.meta.url), 'utf8')) as T;
const matches = load<RawMatch[]>('pandascore/dota2-past.json').map(toMatch);
const pro = load<RawProMatch[]>('opendota/pro-matches.json').map(fromProMatch);
const heroes = load<Record<string, RawHero>>('opendota/heroes.json');
// Saved 2026-12-09, keyed by inner name as OpenDota sends it; the client keys it by number.
const items = Object.fromEntries(Object.values(load<Record<string, RawItem>>('opendota/items.json')).map((i) => [i.id, i]));
const game1 = load<RawGame>('opendota/match-9126223192.json');
const game3 = load<RawGame>('opendota/match-9126560679.json');
const match = (id: number) => matches.find((m) => m.id === id)!;
const sidesOf = (id: number) => match(id).sides.map((s) => s.competitor) as [Competitor, Competitor];
const team = (name: string, short: string | null = null): Competitor => ({ kind: 'team', id: 1, name, short, logo: null, logoDark: null, country: null });

describe('sameTeam', () => {
  it('drops case, punctuation, and filler words, and lets one name contain the other', () => {
    expect(core('Team Nemesis')).toBe('nemesis');
    expect(sameTeam(team('Aurora', 'AUR'), 'Aurora Gaming')).toBe(true);
    expect(sameTeam(team('Natus Vincere', 'Na`Vi'), 'Natus Vincere')).toBe(true);
    expect(sameTeam(team('GamerLegion', 'GL'), 'GamerLegion')).toBe(true);
    expect(sameTeam(team('OG', 'OG'), 'OG')).toBe(true);
  });

  it('does not match on two letters inside a longer name, or on nothing', () => {
    // Team Synapse and Team Spirit are both "TS" on PandaScore.
    expect(sameTeam(team('Team Synapse', 'TS'), 'Team Spirit')).toBe(false);
    expect(sameTeam(team('OG', 'OG'), 'Ogre Club')).toBe(false);
    expect(sameTeam(team('Aurora'), null)).toBe(false);
    expect(sameTeam(team('Team'), 'Team')).toBe(false);
  });
});

describe('pairGame', () => {
  it('pairs every finished game of the four DreamLeague series, with the side that played Radiant', () => {
    const paired = [1847928, 1847929, 1847930, 1847931].flatMap((id) =>
      match(id).games.filter((g) => g.status === 'finished').map((g) => [id, g.number, pairGame(sidesOf(id), g.startedAt!, pro)]));
    expect(paired).toEqual([
      // GamerLegion (side 0) vs Team Nemesis (side 1). OpenDota lists Team Nemesis as Radiant in games 1 and 3.
      [1847928, 1, { id: 9126223192, radiant: 1 }],
      [1847928, 2, { id: 9126424695, radiant: 0 }],
      [1847928, 3, { id: 9126560679, radiant: 1 }],
      // Aurora vs Yellow Submarine. OpenDota calls Aurora "Aurora Gaming".
      [1847929, 1, { id: 9126223993, radiant: 0 }],
      [1847929, 2, { id: 9126383435, radiant: 0 }],
      [1847930, 1, { id: 9126222379, radiant: 0 }],
      [1847930, 2, { id: 9126405817, radiant: 0 }],
      [1847930, 3, { id: 9126577176, radiant: 0 }],
      [1847931, 1, { id: 9126222762, radiant: 0 }],
      [1847931, 2, { id: 9126392164, radiant: 0 }],
    ]);
  });

  it('agrees with OpenDota on every winner it pairs', () => {
    const sides = sidesOf(1847928);
    expect(winnerOf(game1, pairGame(sides, match(1847928).games[0].startedAt!, pro)!.radiant)).toBe(match(1847928).games[0].winner);
    expect(winnerOf(game3, pairGame(sides, match(1847928).games[2].startedAt!, pro)!.radiant)).toBe(match(1847928).games[2].winner);
  });

  it('pairs nothing for a d-tier game OpenDota does not list', () => {
    const d = match(1835011);
    expect(d.games.map((g) => pairGame(sidesOf(1835011), g.startedAt!, pro))).toEqual([null, null]);
  });

  it('needs both names, within 10 minutes, one way round only', () => {
    const sides: [Competitor, Competitor] = [team('Alpha'), team('Bravo')];
    const at = '2026-12-07T12:00:00Z';
    const t = Date.parse(at) / 1000;
    expect(pairGame(sides, at, [{ id: 1, startedAt: t + 30, radiant: 'Bravo', dire: 'Alpha' }])).toEqual({ id: 1, radiant: 1 });
    expect(pairGame(sides, at, [{ id: 1, startedAt: t + 601, radiant: 'Alpha', dire: 'Bravo' }])).toBeNull();
    expect(pairGame(sides, 'not a time', [{ id: 1, startedAt: t, radiant: 'Alpha', dire: 'Bravo' }])).toBeNull();
  });

  it('pairs on one exact name when the other team is named differently, as "1w Team" and "1win"', () => {
    // DreamLeague Season 30 playoffs, 2026-12-09, game 1, as PandaScore and OpenDota listed it. "1w" is too short to match by part.
    const real: [Competitor, Competitor] = [team('1w Team', '1W'), team('Xtreme Gaming', 'Xtreme')];
    const xg = { id: 9129898322, startedAt: Date.parse('2026-12-09T10:55:00Z') / 1000, radiant: 'Xtreme Gaming', dire: '1win' };
    expect(pairGame(real, '2026-12-09T11:01:01Z', [xg])).toEqual({ id: 9129898322, radiant: 1 });
    const sides: [Competitor, Competitor] = [team('Alpha'), team('Bravo')];
    const at = '2026-12-07T12:00:00Z';
    const t = Date.parse(at) / 1000;
    expect(pairGame(sides, at, [{ id: 1, startedAt: t, radiant: 'Alpha', dire: 'Charlie' }])).toEqual({ id: 1, radiant: 0 });
    expect(pairGame(sides, at, [{ id: 1, startedAt: t, radiant: null, dire: 'Bravo' }])).toEqual({ id: 1, radiant: 0 });
    expect(pairGame(sides, at, [{ id: 1, startedAt: t, radiant: 'Bravo', dire: null }])).toEqual({ id: 1, radiant: 1 });
  });

  it('pairs on one name only when it is exact, no other name matches, and no other game qualifies', () => {
    const sides: [Competitor, Competitor] = [team('Alpha'), team('Bravo')];
    const at = '2026-12-07T12:00:00Z';
    const t = Date.parse(at) / 1000;
    // Part of a name is not enough alone.
    expect(pairGame(sides, at, [{ id: 1, startedAt: t, radiant: 'Alpha Academy', dire: 'Charlie' }])).toBeNull();
    // Still within 10 minutes.
    expect(pairGame(sides, at, [{ id: 1, startedAt: t + 601, radiant: 'Alpha', dire: 'Charlie' }])).toBeNull();
    // A game with both names wins, even when they match only by part.
    expect(pairGame(sides, at, [
      { id: 1, startedAt: t, radiant: 'Alpha', dire: 'Charlie' },
      { id: 2, startedAt: t + 60, radiant: 'Bravo Academy', dire: 'Alpha Academy' },
    ])).toEqual({ id: 2, radiant: 1 });
    // Two games on one name each: no way to tell.
    expect(pairGame(sides, at, [
      { id: 1, startedAt: t, radiant: 'Alpha', dire: 'Charlie' },
      { id: 2, startedAt: t + 60, radiant: 'Delta', dire: 'Bravo' },
    ])).toBeNull();
  });

  it('tells "Alpha" from "Alpha Academy" by the way round that matches both names exactly', () => {
    const at = '2026-12-07T12:00:00Z';
    const t = Date.parse(at) / 1000;
    expect(pairGame([team('Alpha'), team('Alpha Academy')], at, [{ id: 1, startedAt: t, radiant: 'Alpha Academy', dire: 'Alpha' }])).toEqual({ id: 1, radiant: 1 });
    // Names equally alike both ways round: no way to tell, so no pair.
    expect(pairGame([team('Team Alpha'), team('Alpha')], at, [{ id: 1, startedAt: t, radiant: 'Alpha', dire: 'Alpha Esports' }])).toBeNull();
  });

  it('gives no pair when two different games qualify equally, such as a game that was remade', () => {
    const sides: [Competitor, Competitor] = [team('Alpha'), team('Bravo')];
    const at = '2026-12-07T12:00:00Z';
    const t = Date.parse(at) / 1000;
    expect(pairGame(sides, at, [{ id: 1, startedAt: t - 400, radiant: 'Alpha', dire: 'Bravo' }, { id: 2, startedAt: t + 60, radiant: 'Bravo', dire: 'Alpha' }])).toBeNull();
    // The same game listed twice (the pro list and a team's list) is one game.
    expect(pairGame(sides, at, [{ id: 1, startedAt: t, radiant: 'Alpha', dire: 'Bravo' }, { id: 1, startedAt: t, radiant: 'Alpha', dire: 'Bravo' }])).toEqual({ id: 1, radiant: 0 });
  });

  it('pairs a main team\'s game, not its academy\'s at the same hour, and the academy\'s with its own', () => {
    const at = '2026-12-07T15:00:00Z';
    const t = Date.parse(at) / 1000;
    const both = [
      { id: 10, startedAt: t, radiant: 'BetBoom Team', dire: 'Team Spirit' },
      { id: 11, startedAt: t + 240, radiant: 'BetBoom Academy', dire: 'Spirit Academy' },
    ];
    expect(pairGame([team('BetBoom Team', 'BB'), team('Team Spirit', 'TS')], at, both)).toEqual({ id: 10, radiant: 0 });
    expect(pairGame([team('BetBoom Academy'), team('Spirit Academy')], at, both)).toEqual({ id: 11, radiant: 0 });
  });

  it('pairs from a team\'s own list, where the row names only the other side', () => {
    const rows = [{ match_id: game1.match_id, start_time: game1.start_time, radiant: false, opposing_team_name: 'Team Nemesis' }];
    const candidates = rows.map((r) => fromTeamMatch(r, 'GamerLegion'));
    expect(candidates[0]).toMatchObject({ radiant: 'Team Nemesis', dire: 'GamerLegion' });
    expect(pairGame(sidesOf(1847928), match(1847928).games[0].startedAt!, candidates)).toEqual({ id: 9126223192, radiant: 1 });
  });
});

describe('findTeam', () => {
  const teams = [
    { team_id: 1, name: 'Aurora Gaming', tag: 'AUR', last_match_time: 100 },
    { team_id: 2, name: 'Old Aurora', tag: 'OA', last_match_time: 50 },
    { team_id: 3, name: 'Natus Vincere', tag: 'NAVI', last_match_time: 10 },
    { team_id: 4, name: 'Natus Vincere', tag: 'NAVI', last_match_time: 20 },
  ];

  it('finds by the same core name or the same tag, the one that played last first', () => {
    expect(findTeam(team('Aurora', 'AUR'), teams)?.team_id).toBe(1);
    expect(findTeam(team('Natus Vincere'), teams)?.team_id).toBe(4);
    expect(findTeam(team('Something Else', 'navi'), teams)?.team_id).toBe(4);
  });

  it('does not guess from part of a name', () => {
    expect(findTeam(team('Aurora Academy'), teams)).toBeNull();
  });

  it('takes a team found by its name before one that only shares its tag', () => {
    const tagOnly = { team_id: 9, name: 'Aurum Club', tag: 'AUR', last_match_time: 999 };
    expect(findTeam(team('Aurora', 'AUR'), [tagOnly, ...teams])?.team_id).toBe(1);
  });
});

describe('heroPicture', () => {
  it('builds an address on Valve\'s image host from a path of the expected shape', () => {
    expect(heroPicture('/apps/dota2/images/dota_react/heroes/antimage.png?')).toBe('https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/antimage.png');
    expect(heroPicture('/apps/dota2/images/dota_react/heroes/icons/antimage.png')).toBe('https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/icons/antimage.png');
  });

  it('gives no picture for anything else', () => {
    // Only Valve's hero folder: next.config.ts lets our server resize pictures from there and nowhere else.
    for (const bad of ['https://example.com/x.png', '//example.com/apps/dota2/images/x.png', '/apps/dota2/images/dota_react/heroes/../../x.png', '/apps/dota2/images/dota_react/heroes/x.svg', '/apps/dota2/images/dota_react/items/x.png', 'javascript:alert(1)', '', null, undefined,
      // next.config.ts compares addresses exactly: capital letters, or an empty folder, would be refused there.
      '/apps/dota2/images/dota_react/heroes/AntiMage.png', '/APPS/dota2/images/dota_react/heroes/antimage.png', '/apps/dota2/images/dota_react/heroes//antimage.png']) {
      expect(heroPicture(bad)).toBeNull();
    }
  });

  it('every hero in the saved list has both pictures, and next.config.ts lets our server resize each portrait', () => {
    const all = Object.values(heroes).map((h) => toHero(h.id, heroes));
    expect(all.length).toBe(127);
    expect(all.filter((h) => !h.picture || !h.icon)).toEqual([]);
    const [rule] = nextConfig.images!.remotePatterns as RemotePattern[];
    // The page draws the portraits through the resizer. The icons (a subfolder) are not drawn that way, and are refused.
    expect(all.map((h) => h.picture!).filter((p) => !matchRemotePattern(rule, new URL(p)))).toEqual([]);
    const valve = (path: string) => matchRemotePattern(rule, new URL(`https://cdn.cloudflare.steamstatic.com${path}`));
    expect(valve('/apps/dota2/images/dota_react/items/blink.png')).toBe(false);
    // Phase 8 security review: Valve's server reads "%2F" as "/", so an encoded slash would reach any picture there.
    for (const trick of ['heroes/..%2F..%2Fitems%2Fblink.png', 'heroes/..%2Fheroes%2Fantimage.png', 'heroes/icons/antimage.png', 'heroes/icons%2Fantimage.png', 'heroes/antimage.png.png', 'heroes/.png']) {
      expect(valve(`/apps/dota2/images/dota_react/${trick}`)).toBe(false);
    }
  });

  it('names a hero it does not know by its number, with no picture', () => {
    expect(toHero(9999, heroes)).toEqual({ id: 9999, name: 'Hero 9999', picture: null, icon: null });
  });
});

describe('itemPicture and toItem', () => {
  it('builds an address on Valve\'s image host, without OpenDota\'s query string', () => {
    expect(itemPicture('/apps/dota2/images/dota_react/items/blink.png?t=1593393829403')).toBe('https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/blink.png');
    expect(itemPicture('/apps/dota2/images/dota_react/items/recipe.png?3')).toBe('https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/recipe.png');
    expect(itemPicture('/apps/dota2/images/dota_react/items/blink.png')).toBe('https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/blink.png');
  });

  it('gives no picture for anything else', () => {
    for (const bad of ['https://example.com/x.png', '/apps/dota2/images/dota_react/heroes/antimage.png', '/apps/dota2/images/dota_react/items/../heroes/x.png', '/apps/dota2/images/dota_react/items/sub/x.png',
      '/apps/dota2/images/dota_react/items/Blink.png', '/apps/dota2/images/dota_react/items/x.svg', '/apps/dota2/images/dota_react/items/x.png?a/b', '/apps/dota2/images/dota_react/items/x.png#y', '', null, undefined]) {
      expect(itemPicture(bad)).toBeNull();
    }
  });

  it('every item in the saved list has a picture, and next.config.ts lets our server resize each one and nothing else there', () => {
    const all = Object.values(items).map((i) => toItem(i.id, items)!);
    expect(all.length).toBe(522);
    expect(all.filter((i) => !i.picture)).toEqual([]);
    const rule = (nextConfig.images!.remotePatterns as RemotePattern[])[1];
    expect(all.filter((i) => !matchRemotePattern(rule, new URL(i.picture!)))).toEqual([]);
    const valve = (path: string) => matchRemotePattern(rule, new URL(`https://cdn.cloudflare.steamstatic.com${path}`));
    expect(valve('/apps/dota2/images/dota_react/heroes/antimage.png')).toBe(false);
    expect(valve('/apps/dota2/images/dota_react/items/blink.png?t=1')).toBe(false);
    for (const trick of ['items/..%2Fheroes%2Fantimage.png', 'items/sub/blink.png', 'items/sub%2Fblink.png', 'items/blink.png.png', 'items/.png']) {
      expect(valve(`/apps/dota2/images/dota_react/${trick}`)).toBe(false);
    }
  });

  it('gives an empty slot for 0 or nothing, and names an item it does not know by its number', () => {
    expect([toItem(0, items), toItem(null, items), toItem(undefined, items)]).toEqual([null, null, null]);
    expect(toItem(99999, items)).toEqual({ id: 99999, name: 'Item 99999', picture: null });
  });
});

describe('toGameDetails', () => {
  it('gives every side as an index into the match\'s sides', () => {
    // Game 3 of GamerLegion (side 0) vs Team Nemesis (side 1). Team Nemesis played Radiant and won 31 kills to 21.
    const d = toGameDetails(3, game3, 1, heroes);
    expect(d).toMatchObject({ number: 3, sourceId: 9126560679, radiant: 1, kills: [21, 31], minutes: 48 });
    // Each side in the order its heroes were picked: GamerLegion took Magnus (RCY) first, Team Nemesis Ring Master (Jhocam).
    expect(d.players[0].map((p) => p.name)).toEqual(['RCY', 'Bignum', 'Speeed', 'Yuma', 'Fayde']);
    expect(d.players[1].map((p) => p.name)).toEqual(['Jhocam', 'NARMAN', 'JACKBOYS', 'Ken', 'J']);
    expect(d.players[1][2]).toMatchObject({ name: 'JACKBOYS', kills: 11, deaths: 2, assists: 12, hero: { name: 'Luna' } });
  });

  it('keeps the draft in order: 14 bans and 10 picks, each with its side', () => {
    const d = toGameDetails(1, game1, 1, heroes);
    expect(d.draft).toHaveLength(24);
    expect(d.draft.filter((s) => s.pick)).toHaveLength(10);
    // OpenDota's first two bans were Dire's: GamerLegion, side 0.
    expect(d.draft.slice(0, 3).map((s) => [s.pick, s.side])).toEqual([[false, 0], [false, 0], [false, 1]]);
    // Each side picks five, and they are the five heroes its players played.
    for (const side of [0, 1] as const) {
      expect(d.draft.filter((s) => s.pick && s.side === side).map((s) => s.hero.id).sort()).toEqual(d.players[side].map((p) => p.hero.id).sort());
    }
  });

  it('gives each player\'s six slots in order, an empty slot empty, and the neutral item', () => {
    const d = toGameDetails(3, game3, 1, heroes, items);
    const jackboys = d.players[1].find((p) => p.name === 'JACKBOYS')!;
    expect(jackboys.items.map((i) => i?.name)).toEqual(['Aegis of the Immortal', 'Swift Blink', 'Manta Style', 'Satanic', 'Eye of Skadi', 'Butterfly']);
    expect(jackboys.neutral).toEqual({ id: 911, name: 'Revenant\'s Brooch', picture: 'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/items/revenants_brooch.png' });
    // Bignum's fifth slot was empty.
    expect(d.players[0].find((p) => p.name === 'Bignum')!.items.map((i) => i?.id ?? null)).toEqual([43, 1854, 36, 1852, null, 214]);
    // Every slot of all ten players has its picture.
    expect(d.players.flat().flatMap((p) => [...p.items, p.neutral]).filter((i) => i && !i.picture)).toEqual([]);
  });

  it('copes without the list of items, or with a game saved before items were kept', () => {
    const d = toGameDetails(3, game3, 1, heroes);
    expect(d.players[1].find((p) => p.name === 'JACKBOYS')!.items[0]).toEqual({ id: 117, name: 'Item 117', picture: null });
    const old: RawGame = { ...game3, players: game3.players.map(({ isRadiant, hero_id, kills, deaths, assists, name }) => ({ isRadiant, hero_id, kills, deaths, assists, name })) };
    const p = toGameDetails(3, old, 1, heroes, items).players[0][0];
    expect([p.items, p.neutral]).toEqual([[null, null, null, null, null, null], null]);
  });

  it('shows no account name, and copes with a game that has no draft', () => {
    const bare: RawGame = { ...game1, picks_bans: null, players: game1.players.map((p, i) => ({ ...p, name: i === 0 ? null : p.name })) };
    const d = toGameDetails(1, bare, 0, heroes);
    expect(d.draft).toEqual([]);
    expect(d.players[0][0].name).toBeNull();
    expect(JSON.stringify(d)).not.toContain('oooohoooyyyy');
  });
});
