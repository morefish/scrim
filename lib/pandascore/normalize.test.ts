// Runs the normalizers against real PandaScore responses saved in fixtures/pandascore.
// A few tests pin one known match from the 2026-12-06 capture. If the samples are re-captured, update those.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isStale, leagueLogo, pastSeriesToEvents, seriesToEvents, toBracket, toEvents, toMatch, toPlayerProfile, toStandings, toTeam } from './normalize';
import type { RawBracketMatch, RawMatch, RawPlayer, RawSerieFull, RawStanding, RawTeam, RawTournament } from './raw';

describe('leagueLogo', () => {
  const league = (name: string, image_url: string | null = null) => ({ id: 1, name, image_url });
  it('gives leagues run by ESL its mark when PandaScore has no logo', () => {
    for (const name of ['ESL Challenger League', 'ESL Pro League', 'ESL One', 'ESL', 'ACL X ESL Challenger China', 'IEM', 'Intel Extreme Masters', 'DreamLeague']) {
      expect(leagueLogo(league(name)), name).toBe('/logos/esl.svg');
    }
  });
  it('keeps PandaScore\'s logo, and leaves other leagues without one', () => {
    expect(leagueLogo(league('ESL One', 'https://cdn-api.pandascore.co/x.png'))).toBe('https://cdn-api.pandascore.co/x.png');
    for (const name of ['BESL', 'eXTREMESLAND', 'Dream League Portugal', 'ESEA', 'Esports Pro Circuit', 'PGL']) {
      expect(leagueLogo(league(name)), name).toBeNull();
    }
  });
});

const load = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../../fixtures/pandascore/${name}`, import.meta.url), 'utf8')) as T;

/** When the running, upcoming, and past samples were captured. */
const CAPTURED = new Date('2026-12-06T00:33:00Z');
const HOUR = 3_600_000;

const running = load<RawMatch[]>('matches-running.json');
const upcoming = load<RawMatch[]>('matches-upcoming.json');
const past = load<RawMatch[]>('matches-past.json');
const day = load<RawMatch[]>('matches-day.json');
const all = [...running, ...upcoming, ...past, ...day];

describe('toMatch', () => {
  it('normalizes every saved match into a valid shape', () => {
    expect(all.length).toBeGreaterThan(250);
    for (const raw of all) {
      const m = toMatch(raw);
      expect(['upcoming', 'live', 'finished', 'canceled', 'postponed']).toContain(m.status);
      expect(m.sides.length).toBeLessThanOrEqual(2);
      expect([null, 0, 1]).toContain(m.winner);
      expect(m.event.name.length).toBeGreaterThan(0);
      expect(m.format.games).toBeGreaterThan(0);
      for (const s of m.sides) expect(s.score).toBeGreaterThanOrEqual(0);
      for (const s of m.streams) expect(s.url).toMatch(/^https:\/\//);
      expect(m.games.map((g) => g.number)).toEqual([...m.games.map((g) => g.number)].sort((a, b) => a - b));
    }
  });

  it('reads a live series correctly', () => {
    const m = toMatch(running.find((r) => r.id === 1834890) as RawMatch);
    expect(m.status).toBe('live');
    expect(m.game.name).toBe('Call of Duty');
    expect(m.event.name).toBe('Call of Duty League Kickoff Classic 2027');
    expect(m.stage.name).toBe('Group D');
    expect(m.tier).toBe('a');
    expect(m.format).toEqual({ type: 'best_of', games: 5 });
    expect(m.sides.map((s) => [s.competitor.name, s.competitor.short, s.score])).toEqual([['FaZe Vegas', 'FAZE.V', 1], ['Los Angeles Thieves', 'LAT', 2]]);
    expect(m.winner).toBeNull();
    expect(m.games.map((g) => g.status)).toEqual(['finished', 'finished', 'finished', 'live', 'upcoming']);
    expect(m.games.map((g) => g.winner)).toEqual([1, 0, 1, null, null]);
    expect(m.games.map((g) => g.minutes)).toEqual([10, 10, 13, null, null]);
    expect(m.streams[0]).toMatchObject({ host: 'youtube.com', language: 'en' });
  });

  it('names the winner of every finished match, and the winner has the higher score', () => {
    const finished = past.filter((r) => r.status === 'finished' && !r.forfeit && r.opponents.length === 2);
    expect(finished.length).toBeGreaterThan(80);
    for (const raw of finished) {
      const m = toMatch(raw);
      expect(m.winner).not.toBeNull();
      const w = m.winner as 0 | 1;
      expect(m.sides[w].score).toBeGreaterThan(m.sides[1 - w].score);
    }
  });

  it('lists every stream, with the official one first', () => {
    let extra = 0;
    for (const raw of all) {
      const official = raw.streams_list.filter((s) => s.official);
      const m = toMatch(raw);
      // One per address. PandaScore sometimes lists the same stream twice (match 1817168: once as official, once not).
      const bare = (s: { raw_url: string }) => s.raw_url.replace(/\/+$/, '');
      expect(m.streams.length).toBe(new Set(raw.streams_list.map(bare)).size);
      expect(m.streams.filter((s) => s.official).length).toBe(new Set(official.map(bare)).size);
      if (official.length) expect(m.streams[0].official).toBe(true);
      // After the official ones, English comes before other languages.
      const rest = m.streams.filter((s) => !s.official).map((s) => (s.language === 'en' ? 0 : 1));
      expect(rest).toEqual([...rest].sort());
      extra += rest.length;
    }
    expect(extra).toBeGreaterThan(100);
    // The copy that is kept is the official one.
    const twice = toMatch(all.find((r) => r.id === 1817168) as RawMatch);
    expect(twice.streams.filter((s) => s.url === 'https://www.twitch.tv/pgl_cs2')).toEqual([expect.objectContaining({ official: true })]);
    // The same address with and without a closing "/" is one stream.
    const slashed = structuredClone(all.find((r) => r.streams_list.length === 1) as RawMatch);
    slashed.streams_list.push({ ...slashed.streams_list[0], raw_url: `${slashed.streams_list[0].raw_url.replace(/\/+$/, '')}/` }, { ...slashed.streams_list[0], raw_url: slashed.streams_list[0].raw_url.replace(/\/+$/, '') });
    expect(toMatch(slashed).streams).toHaveLength(1);
  });

  it('drops a stream with a missing, broken, or non-web address, and keeps the match', () => {
    const raw = structuredClone(running.find((r) => r.streams_list.some((s) => s.official)) as RawMatch);
    const good = raw.streams_list.find((s) => s.official) as RawMatch['streams_list'][number];
    raw.streams_list = [{ ...good, raw_url: '' }, { ...good, raw_url: 'not an address' }, { ...good, raw_url: 'javascript:alert(1)' }, good];
    const m = toMatch(raw);
    expect(m.streams).toHaveLength(1);
    expect(m.streams[0].url).toBe(good.raw_url);
  });

  it('leaves out sides that are not decided yet', () => {
    const open = upcoming.filter((r) => r.opponents.length < 2);
    expect(open.length).toBeGreaterThan(0);
    for (const raw of open) expect(toMatch(raw).sides.length).toBe(raw.opponents.length);
  });

  it('treats an unknown tier as no tier', () => {
    const raw = structuredClone(running[0]);
    raw.tournament.tier = 'unranked';
    expect(toMatch(raw).tier).toBeNull();
  });
});

describe('isStale', () => {
  it('flags the one dead "upcoming" row in the sample and nothing else', () => {
    const stale = upcoming.map(toMatch).filter((m) => isStale(m, CAPTURED));
    expect(stale.length).toBe(1);
    expect(running.map(toMatch).some((m) => isStale(m, CAPTURED))).toBe(false);
  });

  it('flags a "live" match that started over a day ago', () => {
    const m = toMatch(running[0]);
    expect(isStale({ ...m, startsAt: new Date(CAPTURED.getTime() - 30 * HOUR).toISOString() }, CAPTURED)).toBe(true);
    expect(isStale({ ...m, startsAt: new Date(CAPTURED.getTime() - 5 * HOUR).toISOString() }, CAPTURED)).toBe(false);
  });
});

describe('toTeam and toPlayerProfile', () => {
  it('reads a team with its players', () => {
    const t = toTeam(load<RawTeam>('team.json'));
    expect(t).toMatchObject({ kind: 'team', name: 'Elevate', short: 'ELE', country: 'BR' });
    expect(t.game?.name).toBe('Valorant');
    expect(t.players.length).toBe(12);
    expect(t.players.every((p) => p.handle.length > 0)).toBe(true);
  });

  it('reads a player with team and game', () => {
    const p = toPlayerProfile(load<RawPlayer>('player.json'));
    expect(p).toMatchObject({ handle: 'v1nNy', firstName: 'Vinicius', country: 'BR', age: 29, active: true });
    expect(p.team?.name).toBe('Elevate');
    expect(p.game?.name).toBe('Valorant');
  });
});

describe('toEvents', () => {
  const tournaments = load<RawTournament[]>('tournaments-running.json');
  const events = toEvents(tournaments, CAPTURED);

  it('groups stages into whole events', () => {
    const cod = events.find((e) => e.league === 'Call of Duty League');
    expect(cod).toBeDefined();
    expect(cod?.name).toBe('Call of Duty League Kickoff Classic 2027');
    expect(cod?.stages.map((s) => s.name).sort()).toEqual(['Group A', 'Group B', 'Group C', 'Group D']);
    expect(cod).toMatchObject({ tier: 'a', setting: 'online', region: 'NA' });
    expect(cod?.startsAt?.slice(0, 10)).toBe('2026-12-04');
    expect(cod?.endsAt?.slice(0, 10)).toBe('2026-12-08');
  });

  it('carries event lineups', () => {
    const groupD = events.flatMap((e) => e.stages).find((s) => s.name === 'Group D' && s.lineups.some((l) => l.team.name === 'FaZe Vegas'));
    expect(groupD?.teamCount).toBe(4);
    expect(groupD?.lineups.find((l) => l.team.name === 'FaZe Vegas')?.players.map((p) => p.handle)).toContain('Simp');
  });

  it('skips stale stages and keeps every other stage exactly once', () => {
    const live = tournaments.filter((t) => t.end_at && CAPTURED.getTime() - Date.parse(t.end_at) <= 24 * HOUR);
    expect(live.length).toBeLessThan(tournaments.length);
    expect(events.flatMap((e) => e.stages).length).toBe(live.length);
  });

  it('counts each team once across stages', () => {
    const cod = events.find((e) => e.league === 'Call of Duty League');
    const unique = new Set(tournaments.filter((t) => t.serie_id === cod?.id).flatMap((t) => (t.teams ?? []).map((team) => team.id)));
    expect(unique.size).toBe(16);
    expect(cod?.teamCount).toBe(16);
  });
});

describe('seriesToEvents', () => {
  /** When the running-events sample was captured. */
  const AT = new Date('2026-12-06T19:08:00Z');
  const series = load<RawSerieFull[]>('series-running.json');
  const events = seriesToEvents(series, AT);
  const find = (league: string) => events.find((e) => e.league === league);

  it('keeps an event that is between two stages', () => {
    const major = find('PGL Major');
    expect(major).toMatchObject({ name: 'PGL Major Singapore 2026', tier: 's', setting: 'in_person', region: 'ASIA' });
    expect(major?.game.name).toBe('Counter-Strike');
    expect(major?.stages.map((s) => s.name)).toEqual(['Stage 1', 'Stage 2', 'Stage 3', 'Playoffs']);
    expect(major?.startsAt?.slice(0, 10)).toBe('2026-11-23');
    expect(major?.endsAt?.slice(0, 10)).toBe('2026-12-13');
  });

  it('keeps an event whose coming stage has no end date yet', () => {
    const copy = structuredClone(series);
    const playoffs = copy.find((s) => s.league.name === 'PGL Major')?.tournaments.find((x) => x.name === 'Playoffs');
    expect(playoffs).toBeDefined();
    if (playoffs) playoffs.end_at = null;
    expect(seriesToEvents(copy, AT).find((e) => e.league === 'PGL Major')).toMatchObject({ tier: 's', region: 'ASIA' });
  });

  it('drops an event whose only open-ended stage began long ago', () => {
    const copy = structuredClone(series).filter((s) => s.league.name === 'King Pro League');
    for (const x of copy[0].tournaments) x.end_at = null;
    expect(seriesToEvents(copy, AT)).toEqual([]);
  });

  it('drops an event whose stages all ended long ago', () => {
    expect(series.some((s) => s.full_name === 'Spring 2027' && s.league.name === 'King Pro League')).toBe(true);
    expect(find('King Pro League')).toBeUndefined();
  });

  it('takes region and setting from the stage that is on now', () => {
    expect(find('DreamLeague')).toMatchObject({ region: 'WEU', setting: 'online' });
    // After the group stage, the playoffs are next, and those are in another region.
    const later = seriesToEvents(series, new Date('2026-12-09T12:00:00Z')).find((e) => e.league === 'DreamLeague');
    expect(later).toMatchObject({ region: 'EEU' });
  });

  it('gives every kept event a name, a game, and stages in date order', () => {
    expect(events.length).toBeGreaterThan(10);
    for (const e of events) {
      expect(e.name.length).toBeGreaterThan(0);
      expect(e.game.name.length).toBeGreaterThan(0);
      expect(e.stages.length).toBeGreaterThan(0);
      expect(e.stages.map((s) => s.startsAt ?? '')).toEqual([...e.stages.map((s) => s.startsAt ?? '')].sort());
    }
  });
});

describe('pastSeriesToEvents', () => {
  const series = load<RawSerieFull[]>('series-past.json');
  const events = pastSeriesToEvents(series);

  it('keeps every ended event that has a stage, in the order PandaScore gives, with its end date', () => {
    expect(events.map((e) => e.id)).toEqual(series.filter((s) => s.tournaments.length).map((s) => s.id));
    const major = events.find((e) => e.name === 'PGL Major Singapore 2026');
    expect(major).toMatchObject({ tier: 's', endsAt: '2026-12-13T14:48:00Z' });
    expect(major?.game.name).toBe('Counter-Strike');
  });

  it('takes region and setting from the last stage', () => {
    const s = series.find((x) => x.league.name === 'DreamLeague' && x.tournaments.length > 1) as RawSerieFull;
    const last = [...s.tournaments].sort((a, b) => (a.begin_at ?? '').localeCompare(b.begin_at ?? '')).at(-1);
    expect(events.find((e) => e.id === s.id)?.region).toBe(last?.region ?? null);
  });

  it('leaves out an event with no stage', () => {
    expect(pastSeriesToEvents([{ ...series[0], tournaments: [] }])).toEqual([]);
  });
});

// The samples below were saved by scripts/verify-pages.mjs on 2026-12-06, for the team, player, and event pages.

describe('toEvents, for one event page', () => {
  it('keeps every stage of the event, however long ago it ended', () => {
    const stages = load<RawTournament[]>('page-serie-stages-cs2.json');
    const later = new Date('2027-06-01T00:00:00Z');
    expect(toEvents(stages, later)).toEqual([]);
    const [major, ...rest] = toEvents(stages, later, true);
    expect(rest).toEqual([]);
    expect(major).toMatchObject({ id: 11176, name: 'PGL Major Singapore 2026', tier: 's', setting: 'in_person', country: 'SG', teamCount: 32 });
    expect(major.stages.map((s) => [s.name, s.hasBracket, s.teamCount])).toEqual([['Stage 1', false, 16], ['Stage 2', false, 16], ['Stage 3', false, 16], ['Playoffs', true, 8]]);
    expect(major.stages[3].prizePool).toBe('1250000 United States Dollar');
    expect(major.startsAt).toBe('2026-11-24T04:00:00Z');
    expect(major.endsAt).toBe('2026-12-13T15:00:00Z');
  });

  it('has no country for an online event', () => {
    const [league] = toEvents(load<RawTournament[]>('page-serie-stages-dota2.json'), CAPTURED, true);
    expect(league).toMatchObject({ name: 'DreamLeague Season 30 2026', setting: 'online', country: null, teamCount: 24 });
  });
});

describe('toStandings', () => {
  it('reads a group stage table: rank, matches won and lost, games won and lost', () => {
    const rows = toStandings(load<RawStanding[]>('page-standings-dota2.json'));
    expect(rows).toHaveLength(24);
    expect(rows[0]).toMatchObject({ rank: 1, competitor: { kind: 'team', name: 'Team Yandex' }, wins: 5, losses: 0, gameWins: 10, gameLosses: 0 });
    expect(rows.slice(1, 4).map((r) => r.rank)).toEqual([2, 2, 2]);
    expect(rows.map((r) => r.rank)).toEqual([...rows.map((r) => r.rank)].sort((a, b) => a - b));
  });

  it('reads a Swiss stage the same way', () => {
    const rows = toStandings(load<RawStanding[]>('page-standings-cs2-22378.json'));
    expect(rows).toHaveLength(16);
    expect(rows[0]).toMatchObject({ rank: 1, wins: 3, losses: 0 });
    expect(rows.every((r) => r.wins + r.losses > 0)).toBe(true);
  });

  it('has no table for final places with no win and loss counts', () => {
    expect(toStandings(load<RawStanding[]>('tournament-standings.json'))).toEqual([]);
  });
});

describe('toBracket', () => {
  const stageOf = (file: string, id: number) => load<RawTournament[]>(file).find((s) => s.id === id)!;

  it('fills in the game, the event, and the stage, which a bracket match does not carry', () => {
    const bracket = toBracket(load<RawBracketMatch[]>('page-brackets-dota2.json'), stageOf('page-serie-stages-dota2.json', 22557));
    expect(bracket).toHaveLength(14);
    for (const b of bracket) {
      expect(b.match).toMatchObject({ game: { slug: 'dota-2' }, event: { id: 11243, name: 'DreamLeague Season 30 2026' }, stage: { id: 22557, name: 'Playoffs' }, tier: 's', status: 'upcoming' });
      expect(b.match.sides).toEqual([]);
    }
  });

  it('names each match and says which matches feed it', () => {
    const bracket = toBracket(load<RawBracketMatch[]>('page-brackets-dota2.json'), stageOf('page-serie-stages-dota2.json', 22557));
    const final = bracket.find((b) => b.label === 'Grand Final')!;
    expect(final.from).toEqual([{ id: 1847946, takes: 'winner' }, { id: 1847962, takes: 'winner' }]);
    expect(bracket.find((b) => b.label === 'Lower Bracket Final')?.from).toEqual([{ id: 1847946, takes: 'loser' }, { id: 1847947, takes: 'winner' }]);
    expect(bracket.find((b) => b.label === 'Upper Bracket Quarterfinal 1')?.from).toEqual([]);
  });

  it('reads the teams and scores of a played bracket', () => {
    const bracket = toBracket(load<RawBracketMatch[]>('page-brackets-played.json'), load<RawTournament>('tournament.json'));
    const decider = bracket.find((b) => b.label === 'Decider match')!;
    // M80 won 3-2. The sample lists the scores winner first and the teams the other way round.
    expect(decider.match).toMatchObject({ status: 'finished', winner: 1, game: { slug: 'cod-mw' } });
    expect(decider.match.sides.map((s) => [s.competitor.short, s.score])).toEqual([['C9.NY', 2], ['M80', 3]]);
    // "TOR vs GMP" is only the two team names. It is not a name for the match.
    expect(bracket.filter((b) => b.label === '').length).toBe(2);
  });

  it('drops a feeder that is not in this bracket, or of an unknown kind', () => {
    const [first, ...rest] = load<RawBracketMatch[]>('page-brackets-cs2.json');
    const odd = { ...first, previous_matches: [{ match_id: 5, type: 'winner' }, { match_id: rest[0].id, type: 'draw' }, { match_id: rest[1].id, type: 'loser' }] };
    const [b] = toBracket([odd, ...rest], stageOf('page-serie-stages-cs2.json', 22476));
    expect(b.from).toEqual([{ id: rest[1].id, takes: 'loser' }]);
  });
});
