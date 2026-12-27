// Tests the rules of the team, player, and event pages against the samples saved by scripts/verify-pages.mjs (2026-12-06).
// Pinned: Team Spirit's matches, DreamLeague Season 30's stages and playoff bracket, the PGL Major playoff bracket,
// and a played Call of Duty group. If the samples are captured again, update these.

import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bracketRows, bracketSections, countryName, currentStage, daysFor, eventMatch, eventsOf, facing, flagOf, form, headSize, liquipedia, matchName, olderLabel, parseId, prizeText, roleName, splitMatches, stageDays, stageNote, stageOrder, stageRefresh, stageRounds, waitingFor } from './page-rules';
import { toBracket, toEvents, toMatch } from './pandascore/normalize';
import type { RawBracketMatch, RawMatch, RawTournament } from './pandascore/raw';
import type { BracketMatch, Match } from './types';

const load = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../fixtures/pandascore/${name}`, import.meta.url), 'utf8')) as T;
const NOW = new Date('2026-12-06T22:00:00Z');
const SPIRIT = { kind: 'team', id: 1669 } as const;

const spirit = load<RawMatch[]>('page-team-matches-dota2.json').map(toMatch);
const dotaStages = load<RawTournament[]>('page-serie-stages-dota2.json');
const csStages = load<RawTournament[]>('page-serie-stages-cs2.json');
const stage = (list: RawTournament[], id: number) => list.find((s) => s.id === id)!;
const dota = toBracket(load<RawBracketMatch[]>('page-brackets-dota2.json'), stage(dotaStages, 22557));
const cs = toBracket(load<RawBracketMatch[]>('page-brackets-cs2.json'), stage(csStages, 22476));
const cod = toBracket(load<RawBracketMatch[]>('page-brackets-played.json'), load<RawTournament>('tournament.json'));
const named = (list: BracketMatch[], label: string) => list.find((b) => b.label === label)!;
const shape = (list: BracketMatch[]) => bracketSections(list).map((s) => [s.title, s.rounds.map((r) => `${r.title} x${r.matches.length}`)]);

describe('numbers in addresses', () => {
  it('takes a plain number and nothing else', () => {
    expect(parseId('1669')).toBe(1669);
    for (const bad of ['', '0', '-3', '1.5', '12abc', '1e3', '9999999999', undefined]) expect(parseId(bad)).toBeNull();
  });
});

describe('coming matches and results', () => {
  it('splits a team\'s list into what is coming and what is over', () => {
    const { upcoming, results } = splitMatches(spirit, NOW);
    expect(upcoming.map((m) => m.id)).toEqual([1847931]);
    expect(results).toHaveLength(39);
    expect(results[0].id).toBe(1847920);
    const ends = results.map((m) => m.endedAt ?? '');
    expect(ends).toEqual([...ends].sort().reverse());
  });

  it('puts a live match first, then the soonest, and one with no time last', () => {
    const copy = (id: number, change: Partial<Match>): Match => ({ ...spirit[0], id, ...change });
    const { upcoming } = splitMatches([
      copy(1, { status: 'upcoming', startsAt: null }),
      copy(2, { status: 'upcoming', startsAt: '2026-12-08T10:00:00Z' }),
      copy(3, { status: 'upcoming', startsAt: '2026-12-07T10:00:00Z' }),
      copy(4, { status: 'live', startsAt: '2026-12-06T21:00:00Z' }),
    ], NOW);
    expect(upcoming.map((m) => m.id)).toEqual([4, 3, 2, 1]);
  });

  it('leaves out matches that were called off, dead rows, and a match listed twice', () => {
    const copy = (id: number, change: Partial<Match>): Match => ({ ...spirit[0], id, ...change });
    const { upcoming, results } = splitMatches([
      copy(1, { status: 'canceled' }),
      copy(2, { status: 'postponed' }),
      copy(3, { status: 'upcoming', startsAt: '2026-12-01T10:00:00Z' }),
      copy(4, { status: 'live', startsAt: '2026-12-06T21:00:00Z' }),
      copy(4, { status: 'upcoming', startsAt: '2026-12-06T21:00:00Z' }),
    ], NOW);
    expect(upcoming.map((m) => [m.id, m.status])).toEqual([[4, 'live']]);
    expect(results).toEqual([]);
  });
});

describe('a match seen from one side', () => {
  const { results } = splitMatches(spirit, NOW);

  it('reads the score the team\'s way round, whichever side it was listed on', () => {
    // Team Spirit 2-0 LEGION, listed first. Natus Vincere 2-0 Team Spirit, listed second.
    expect(facing(results[0], SPIRIT)).toMatchObject({ own: 2, their: 0, won: true, opponent: { id: 139340 } });
    expect(facing(results[2], SPIRIT)).toMatchObject({ own: 0, their: 2, won: false, opponent: { id: 1699 } });
  });

  it('gives the latest results as wins and losses', () => {
    expect(form(results, SPIRIT, NOW)).toEqual(['W', 'L', 'L', 'W', 'W']);
    expect(form(results, SPIRIT, NOW, 3)).toEqual(['W', 'L', 'L']);
  });

  it('leaves a match with no winner out of the form', () => {
    const drawn = [{ ...results[0], winner: null }, ...results.slice(1)];
    expect(form(drawn, SPIRIT, NOW)).toEqual(['L', 'L', 'W', 'W', form(results, SPIRIT, NOW, 6)[5]]);
  });

  it('shows no form once the latest result is over 60 days old', () => {
    // Some players' own lists stop months back while their team plays on (broky, CS2: May 30 against Nov 26).
    const latest = Date.parse(results[0].endedAt ?? '');
    expect(form(results, SPIRIT, new Date(latest + 59 * 86_400_000))).toHaveLength(5);
    expect(form(results, SPIRIT, new Date(latest + 61 * 86_400_000))).toEqual([]);
  });

  it('knows nothing about a match the team is not in, and tells a team from a player with the same number', () => {
    expect(facing(results[0], { kind: 'team', id: 5 })).toBeNull();
    expect(facing(results[0], { kind: 'player', id: 1669 })).toBeNull();
    expect(form(results, { kind: 'player', id: 1669 }, NOW)).toEqual([]);
  });

  it('has no win or loss for a match that is not over, or one with no winner', () => {
    const { upcoming } = splitMatches(spirit, NOW);
    expect(facing(upcoming[0], SPIRIT)).toMatchObject({ won: null, opponent: { name: 'OG' } });
    expect(facing({ ...results[0], winner: null }, SPIRIT)?.won).toBeNull();
    expect(facing({ ...results[0], sides: [results[0].sides[0]] }, SPIRIT)).toMatchObject({ opponent: null, their: 0 });
  });

  it('lists each event once, latest first', () => {
    const events = eventsOf(splitMatches(spirit, NOW).results, 3);
    expect(events.map((e) => e.event.name)).toEqual(['DreamLeague Season 30 2026', 'BLAST Slam Season 9 2026', '1win Essence Season 3 2026']);
    expect(events[0]).toMatchObject({ game: 'Dota 2', stage: 'Group Stage' });
  });
});

describe('the stage an event page opens on', () => {
  const [event] = toEvents(dotaStages, NOW, true);

  it('is the one being played, else the next one, else the last one', () => {
    expect(currentStage(event.stages, new Date('2026-12-06T12:00:00Z'))?.name).toBe('Group Stage');
    expect(currentStage(event.stages, new Date('2026-12-09T02:00:00Z'))?.name).toBe('Playoffs');
    expect(currentStage(event.stages, new Date('2026-12-11T12:00:00Z'))?.name).toBe('Playoffs');
    expect(currentStage(event.stages, new Date('2027-01-01T00:00:00Z'))?.name).toBe('Playoffs');
    expect(currentStage(event.stages, new Date('2026-11-01T00:00:00Z'))?.name).toBe('Group Stage');
    expect(currentStage([], NOW)).toBeNull();
  });

  it('does not stay on a stage with no end date for more than two weeks', () => {
    const playoffs = { id: 2, startsAt: '2026-12-05T00:00:00Z', endsAt: '2026-12-10T00:00:00Z' };
    const open = (startsAt: string) => currentStage([{ id: 1, startsAt, endsAt: null }, playoffs], NOW)?.id;
    expect(open('2026-12-01T00:00:00Z')).toBe(1); // began five days ago: still on
    expect(open('2026-10-01T00:00:00Z')).toBe(2); // began in October and never got an end date
  });

  it('loads an open stage again every 5 minutes while it is played, every 30 before it starts, and never once it is long over', () => {
    const stage = (startsAt: string | null, endsAt: string | null) => ({ startsAt, endsAt });
    expect(stageRefresh(stage('2026-12-02T00:00:00Z', '2026-12-08T00:00:00Z'), NOW, false)).toBe(300_000);
    expect(stageRefresh(stage('2026-12-09T00:00:00Z', '2026-12-13T00:00:00Z'), NOW, false)).toBe(1_800_000);
    expect(stageRefresh(stage('2026-12-06T22:30:00Z', '2026-12-13T00:00:00Z'), NOW, false)).toBe(300_000); // starts within the hour
    expect(stageRefresh(stage('2026-11-23T00:00:00Z', '2026-12-06T00:00:00Z'), NOW, false)).toBe(300_000); // ended 22 hours ago
    expect(stageRefresh(stage('2026-11-23T00:00:00Z', '2026-12-05T00:00:00Z'), NOW, false)).toBeNull();
    // A match of the stage is live: the dates were wrong, keep loading.
    expect(stageRefresh(stage('2026-11-23T00:00:00Z', '2026-12-05T00:00:00Z'), NOW, true)).toBe(300_000);
    expect(stageRefresh(stage(null, null), NOW, false)).toBe(300_000);
  });
});

describe('a bracket laid out as rounds', () => {
  it('splits a double-elimination bracket into upper, lower, and the grand final', () => {
    expect(shape(dota)).toEqual([
      ['Upper bracket', ['Quarterfinals x4', 'Semifinals x2', 'Final x1']],
      ['Lower bracket', ['Round 1 x2', 'Quarterfinals x2', 'Semifinal x1', 'Final x1']],
      ['Grand final', [' x1']],
    ]);
  });

  it('keeps the matches of a round in their numbered order, each under the name later slots call it', () => {
    const [upper, lower, grand] = bracketSections(dota);
    expect(upper.rounds[0].matches.map((b) => b.label)).toEqual([1, 2, 3, 4].map((n) => `Upper Bracket Quarterfinal ${n}`));
    expect(upper.rounds[0].matches.map((b) => b.name)).toEqual(['Quarterfinal 1', 'Quarterfinal 2', 'Quarterfinal 3', 'Quarterfinal 4']);
    expect(lower.rounds[0].matches.map((b) => b.name)).toEqual(['Round 1 Match 1', 'Round 1 Match 2']);
    // A round of one match is named by its title already.
    expect([upper.rounds[2], lower.rounds[2], lower.rounds[3], grand.rounds[0]].map((r) => r.matches[0].name)).toEqual(['', '', '', '']);
  });

  it('says how each round hangs on the one before, for the lines between them', () => {
    const joins = (list: BracketMatch[]) => bracketSections(list).map((s) => s.rounds.map((r) => r.join));
    // Upper: 4 into 2 into 1. Lower: winners go straight across, then 2 into 1, then straight across. The grand final stands alone.
    expect(joins(dota)).toEqual([[null, 'pair', 'pair'], [null, 'line', 'pair', 'line'], [null]]);
    // The match for third place takes losers, so no line leads to it. It hangs under the final, outside the rounds.
    expect(joins(cs)).toEqual([[null, 'pair', 'pair']]);
    expect(bracketSections(cs)[0].rounds[2].below?.join).toBeNull();
    // In a group played as a bracket, the second round mixes winners and losers. No lines.
    expect(joins(cod)).toEqual([[null, null, null]]);
  });

  it('puts a third-place match under the final, not in a column after it', () => {
    // It is played beside the final. A column to the right of the final would read as the round after it.
    expect(shape(cs)).toEqual([[null, ['Quarterfinals x4', 'Semifinals x2', 'Grand final x1']]]);
    const [quarters, semis, final] = bracketSections(cs)[0].rounds;
    expect([quarters.below, semis.below]).toEqual([undefined, undefined]);
    expect(final.below?.title).toBe('3rd place decider');
    expect(final.below?.matches.map((b) => [b.label, b.name])).toEqual([['3rd place decider', '']]);
    expect(final.matches[0].name).toBe('');
  });

  it('gives the third-place match a line of its own under a bracket too small to hold it', () => {
    // The same bracket from the semifinals on: two matches in the first round leave no room under the final.
    const small = cs.filter((b) => !/quarterfinal/i.test(b.label)).map((b) => (/semifinal/i.test(b.label) ? { ...b, from: [] } : b));
    const sections = bracketSections(small);
    expect(sections.map((s) => [s.title, s.under ?? false, s.rounds.map((r) => `${r.title} x${r.matches.length}`)])).toEqual([
      [null, false, ['Semifinals x2', 'Grand final x1']],
      ['3rd place decider', true, [' x1']],
    ]);
    expect(sections[0].rounds.every((r) => !r.below)).toBe(true);
  });

  it('gives two such matches a line of their own: only one fits under the final', () => {
    // A bracket that also plays for another place: a second match in the last round that takes losers.
    const third = cs.find((b) => /3rd place/i.test(b.label))!;
    const more = [...cs, { ...third, match: { ...third.match, id: third.match.id + 1_000_000 }, label: '7th place decider' }];
    const sections = bracketSections(more);
    expect(sections.map((s) => [s.under ?? false, s.rounds.map((r) => r.matches.length)])).toEqual([[false, [4, 2, 1]], [true, [2]]]);
    expect(sections[0].rounds.every((r) => !r.below)).toBe(true);
    expect(sections[1].rounds[0].matches.map((b) => b.name)).toEqual(['3rd place decider', '7th place decider']);
  });

  it('lays out a group played as a small bracket, with unnamed opening matches', () => {
    expect(shape(cod)).toEqual([[null, ['Round 1 x2', 'Round 2 x2', 'Decider match x1']]]);
    const [first, second] = bracketSections(cod)[0].rounds;
    expect(first.matches.map((b) => b.name)).toEqual(['', '']);
    expect(second.matches.map((b) => b.name)).toEqual(['Winners match', 'Elimination match']);
  });

  it('lays out a real bracket with missing links: every match once, names with a capital, no line where a link is missing', () => {
    // Rocket League, April 2025 (the Phase 0 sample). Its names are in small letters, and two matches list only one of their two feeders.
    const odd = toBracket(load<RawBracketMatch[]>('tournament-brackets.json'), load<RawTournament>('tournament.json'));
    const rounds = bracketSections(odd).flatMap((s) => s.rounds);
    expect(rounds.flatMap((r) => r.matches.map((b) => b.match.id)).sort()).toEqual(odd.map((b) => b.match.id).sort());
    for (const r of rounds) {
      expect(r.title).toBe(r.title.charAt(0).toUpperCase() + r.title.slice(1));
      for (const b of r.matches) expect(b.name).toBe(b.name.charAt(0).toUpperCase() + b.name.slice(1));
    }
    // A round gets lines only when every one of its matches has its feeders in the round before, in order.
    for (const [i, r] of rounds.entries()) {
      if (r.join !== 'pair') continue;
      const before = rounds[i - 1].matches.map((b) => b.match.id);
      r.matches.forEach((b, k) => expect(b.from.filter((f) => f.takes === 'winner').map((f) => before.indexOf(f.id)).sort()).toEqual([2 * k, 2 * k + 1]));
    }
    expect(odd.filter((b) => b.from.length === 1).length).toBeGreaterThan(0);
  });

  it('shows every match exactly once', () => {
    for (const list of [dota, cs, cod]) {
      const ids = bracketSections(list).flatMap((s) => s.rounds.flatMap((r) => [...r.matches, ...(r.below?.matches ?? [])].map((b) => b.match.id)));
      expect([...ids].sort()).toEqual(list.map((b) => b.match.id).sort());
    }
  });

  it('does not hang on matches that feed each other', () => {
    const [a, b] = [cs[0], cs[1]];
    const loop = [{ ...a, from: [{ id: b.match.id, takes: 'winner' as const }] }, { ...b, from: [{ id: a.match.id, takes: 'winner' as const }] }];
    expect(bracketSections(loop).flatMap((s) => s.rounds.flatMap((r) => r.matches))).toHaveLength(2);
    expect(bracketSections([])).toEqual([]);
  });
});

describe('a stage, as the event page shows it (Phase 12)', () => {
  const [a, b, c, d] = [1, 2, 3, 4].map((id) => ({ ...spirit[0].sides[0].competitor, id }));
  const game = (id: number, x: typeof a, y: typeof a, change: Partial<Match>): Match => ({
    ...spirit[0], id, status: 'finished', winner: 0, round: undefined, sides: [{ competitor: x, score: 2 }, { competitor: y, score: 0 }], startsAt: `2026-12-0${id}T12:00:00Z`, ...change,
  });
  const swiss = [
    game(1, a, b, { round: 1 }), game(2, c, d, { round: 1, winner: null }),
    game(3, a, c, { round: 2, status: 'live', winner: null }), game(4, d, b, { round: 3, status: 'upcoming', winner: null }),
  ];

  it('gives each team a mark for each round', () => {
    const r = stageRounds(swiss);
    expect([r.numbered, r.at, r.last]).toEqual([true, 2, 3]);
    expect([1, 2, 3, 4].map((id) => r.marks.get(`/team/${id}`))).toEqual([['won', 'now', 'none'], ['lost', 'none', 'next'], ['even', 'now', 'none'], ['even', 'none', 'next']]);
  });

  it('reads the rounds from the names of real matches', () => {
    const list = load<RawMatch[]>('page-serie-matches-dota2.json').map(toMatch).filter((m) => m.stage.name === 'Group Stage');
    const r = stageRounds(list);
    expect(r.numbered).toBe(true);
    expect(r.last).toBe(3); // the sample holds the first three
  });

  it('shows matches in the order played when they name no round, and only those played', () => {
    const r = stageRounds(swiss.map((m) => ({ ...m, round: undefined })));
    expect([r.numbered, r.at, r.last]).toEqual([false, null, null]);
    expect(r.marks.get('/team/1')).toEqual(['won', 'now']);
    expect(r.marks.get('/team/2')).toEqual(['lost', 'none']);
    // Two matches in one round: the names are not rounds of the whole stage.
    expect(stageRounds([...swiss, game(5, a, d, { round: 1 })]).numbered).toBe(false);
  });

  it('keeps a long stage to the rounds around the one being played', () => {
    const long = Array.from({ length: 14 }, (_, i) => game(1, a, b, { id: i + 1, round: i + 1, status: i < 9 ? 'finished' : 'upcoming', winner: i < 9 ? 0 : null }));
    expect(stageRounds(long).marks.get('/team/1')).toEqual([...Array(5).fill('won'), ...Array(3).fill('next')]);
    expect(stageRounds(long.slice(0, 9)).marks.get('/team/1')).toHaveLength(8);
    expect(stageRounds([]).marks.size).toBe(0);
  });

  it('says how far a stage is', () => {
    const dates = (startsAt: string | null, endsAt: string | null) => ({ startsAt, endsAt });
    const on = dates('2026-12-02T00:00:00Z', '2026-12-08T00:00:00Z');
    expect(stageNote(on, stageRounds(swiss), true, NOW)).toBe('Round 2 of 3');
    expect(stageNote(on, stageRounds(swiss.slice(0, 3)), true, NOW)).toBe('Round 2'); // a third may still be drawn
    expect(stageNote(on, null, false, NOW)).toBe('On now');
    expect(stageNote(dates('2026-12-09T12:00:00Z', null), null, false, NOW)).toBe('Starts Wednesday');
    expect(stageNote(dates('2026-11-09T12:00:00Z', '2026-11-19T12:00:00Z'), null, false, NOW)).toBe('Finished');
    expect(stageNote(dates('2026-11-09T12:00:00Z', '2026-11-19T12:00:00Z'), null, true, NOW)).toBe('On now');
    expect(stageNote(dates(null, null), null, false, NOW)).toBe('');
  });

  it('lists live matches first, then today and the days after, and keeps earlier days apart', () => {
    const at = (id: number, days: number, hours: number, change: Partial<Match>) => game(id, a, b, { startsAt: new Date(NOW.getTime() + days * 86_400_000 + hours * 60_000).toISOString(), ...change });
    const { ahead, before } = stageDays([at(1, -2, 0, {}), at(2, -1, 0, {}), at(3, 0, -5, {}), at(4, 0, -1, { status: 'live' }), at(5, 0, 5, { status: 'upcoming' }), at(6, 1, 0, { status: 'upcoming' }), game(7, a, b, { status: 'upcoming', startsAt: null })], NOW);
    expect(ahead.map((g) => [g.title, g.matches.map((m) => m.id)])).toEqual([['Live now', [4]], ['Earlier today', [3]], ['Later today', [5]], ['Tomorrow', [6]], ['Time to be set', [7]]]);
    expect(before.map((g) => g.matches[0].id)).toEqual([2, 1]);
    expect(olderLabel(before.slice(0, 1), NOW)).toBe('Results from yesterday');
    expect(olderLabel(before.slice(1), NOW)).toBe('Results from Fri, Dec 4');
    expect(olderLabel(before, NOW)).toBe('Earlier results');
    expect([daysFor(ahead, 1), daysFor(ahead, 3), daysFor(ahead, 99), daysFor([], 3)]).toEqual([1, 3, 5, 0]);
  });

  it('picks the match for the header: live, then the next with both teams known, then the latest result', () => {
    expect(eventMatch(swiss)?.id).toBe(3);
    expect(eventMatch(swiss.filter((m) => m.status !== 'live'))?.id).toBe(4);
    expect(eventMatch([...swiss.slice(0, 2), game(9, a, b, { status: 'upcoming', sides: [] })])?.id).toBe(eventMatch(swiss.slice(0, 2))?.id);
    expect(eventMatch([])).toBeNull();
  });

  it('sets a long name smaller', () => {
    const size = (name: string) => headSize(name, [76, 60, 44, 32], 520, 152);
    expect([size('OG'), size('Team Yandex'), size('Inner Circle x Insanity'), size('Arena of Valor International Championship 2026')]).toEqual([76, 76, 60, 32]);
    expect(size('Averyveryverylongsinglewordname')).toBe(32);
  });

  it('draws the grand final at the end of the upper bracket, and names matches in plain words', () => {
    expect(bracketRows(dota).map((s) => [s.title, s.rounds.map((r) => `${r.matches.length} ${r.join}`)])).toEqual([
      ['Upper bracket', ['4 null', '2 pair', '1 pair', '1 line']], ['Lower bracket', ['2 null', '2 line', '1 pair', '1 line']],
    ]);
    expect(bracketRows(cs)).toEqual(bracketSections(cs));
    expect(['Upper Bracket Quarterfinal 1', 'Lower Bracket Round 1 Match 2', 'Grand Final', 'Round of 16 Match 8', '3rd place decider', ''].map(matchName))
      .toEqual(['Upper quarterfinal 1', 'Lower round 1, match 2', 'Grand final', 'Round of 16, match 8', '3rd place decider', '']);
  });
});

describe('an empty bracket slot', () => {
  it('says which match its team comes from', () => {
    expect(waitingFor(named(dota, 'Upper Bracket Semifinal 1'), dota)).toEqual(['Winner of upper quarterfinal 2', 'Winner of upper quarterfinal 1']);
    expect(waitingFor(named(cs, 'Semifinal 1'), cs)).toEqual(['Winner of quarterfinal 1', 'Winner of quarterfinal 2']);
    expect(waitingFor(named(cs, '3rd place decider'), cs)).toEqual(['Loser of semifinal 1', 'Loser of semifinal 2']);
  });

  it('says which half of the bracket the team comes from', () => {
    expect(waitingFor(named(dota, 'Lower Bracket Round 1 Match 1'), dota)).toEqual(['Loser of upper quarterfinal 1', 'Loser of upper quarterfinal 2']);
    expect(waitingFor(named(dota, 'Lower Bracket Quarterfinal 1'), dota)).toEqual(['Winner of lower round 1, match 1', 'Loser of upper semifinal 2']);
    expect(waitingFor(named(dota, 'Grand Final'), dota)).toEqual(['Winner of upper final', 'Winner of lower final']);
  });

  it('reads "To be decided" when nothing feeds it, and nothing when both teams are known', () => {
    expect(waitingFor(named(dota, 'Upper Bracket Quarterfinal 1'), dota)).toEqual(['To be decided', 'To be decided']);
    expect(waitingFor(named(cs, 'Quarterfinal 1'), cs)).toEqual([]);
    expect(waitingFor(named(cod, 'Decider match'), cod)).toEqual([]);
  });

  it('names the feeder whose team has not arrived yet, whatever the other feeder\'s status says', () => {
    // Semifinal 1 with one team in place, the one that came through Quarterfinal 1. The empty slot waits on Quarterfinal 2.
    const semi = named(cs, 'Semifinal 1');
    const through = named(cs, 'Quarterfinal 1').match.sides[0];
    const half = { ...semi, match: { ...semi.match, sides: [through] } };
    expect(waitingFor(half, cs)).toEqual(['Winner of quarterfinal 2']);
    // The same when Quarterfinal 1 was a walkover (canceled), or is over but still reads as live.
    for (const status of ['canceled', 'live', 'finished'] as const) {
      const list = cs.map((b) => (b.label === 'Quarterfinal 1' ? { ...b, match: { ...b.match, status } } : b));
      expect(waitingFor(half, list)).toEqual(['Winner of quarterfinal 2']);
    }
    // A feeder that is over, whose team has not been put in place yet, is still what the slot waits for.
    const decider = named(cod, 'Decider match');
    const open = { ...decider, match: { ...decider.match, sides: [decider.match.sides[0]] } };
    expect(waitingFor(open, cod)).toEqual(['Winner of elimination match']);
  });

  it('names an unnamed feeder by its teams', () => {
    const winners = named(cod, 'Winners match');
    const early = cod.map((b) => (b.label === '' ? { ...b, match: { ...b.match, status: 'live' as const } } : b));
    expect(waitingFor({ ...winners, match: { ...winners.match, sides: [] } }, early)).toEqual(['Winner of TOR vs GMP', 'Winner of C9.NY vs M80']);
  });
});

describe('words', () => {
  it('links to the right Liquipedia wiki, and to none for a game it does not know', () => {
    expect(liquipedia('dota-2', 'Team Spirit')).toBe('https://liquipedia.net/dota2/index.php?search=Team%20Spirit');
    expect(liquipedia('cs-go', 'Na`Vi & co')).toBe('https://liquipedia.net/counterstrike/index.php?search=Na%60Vi%20%26%20co');
    expect(liquipedia('kog', 'AG')).toBeNull();
    expect(liquipedia(null, 'AG')).toBeNull();
  });

  it('writes roles, countries, and prize pools in plain words', () => {
    expect(roleName('1')).toBe('Position 1');
    expect(roleName('sniper')).toBe('Sniper');
    expect(roleName(null)).toBeNull();
    expect(countryName('UA')).toBe('Ukraine');
    expect(countryName('sg')).toBe('Singapore');
    expect(countryName(null)).toBeNull();
    expect(prizeText('750000 United States Dollar')).toBe('$750,000');
    expect(prizeText('500000 Euro')).toBe('500,000 Euro');
    expect(prizeText('TBD')).toBe('TBD');
    expect(prizeText(null)).toBeNull();
  });
});

describe('a player\'s country as a flag (2026-12-08)', () => {
  const drawn = new Set(readdirSync(new URL('../node_modules/flag-icons/flags/4x3/', import.meta.url)).map((f) => f.replace(/\.svg$/, '')));

  it('gives the flag\'s file and the country\'s name, or nothing', () => {
    expect(flagOf('UA')).toEqual({ code: 'ua', name: 'Ukraine' });
    expect(flagOf('sg')).toEqual({ code: 'sg', name: 'Singapore' });
    expect(flagOf(null)).toBeNull();
    expect(flagOf('')).toBeNull();
    expect(flagOf('USA')).toBeNull();
  });

  it('only ever asks for a flag that flag-icons draws', () => {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const asked = [...letters].flatMap((a) => [...letters].map((b) => flagOf(a + b))).filter((f) => f !== null);
    expect(asked.length).toBeGreaterThan(240);
    expect(asked.filter((f) => !drawn.has(f.code)).map((f) => `${f.code} ${f.name}`)).toEqual([]);
  });

  it('has a flag for every player country in the saved answers', () => {
    const dir = new URL('../fixtures/pandascore/', import.meta.url);
    const codes = new Set(readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/"nationality":\s*"([A-Za-z]{2})"/g)].map((m) => m[1])));
    expect(codes.size).toBeGreaterThan(5);
    expect([...codes].filter((c) => !flagOf(c))).toEqual([]);
  });
});

describe('stageOrder', () => {
  const s = (name: string, startsAt: string) => ({ name, startsAt });
  it('keeps the groups by letter, whichever starts first', () => {
    const list = [s('Group C', '2026-12-26T07:00:00Z'), s('Group A', '2026-12-26T12:00:00Z'), s('Playoffs', '2026-12-28T07:00:00Z'), s('Group B', '2026-12-26T09:00:00Z')];
    expect(stageOrder(list).map((x) => x.name)).toEqual(['Group A', 'Group B', 'Group C', 'Playoffs']);
  });
  it('otherwise goes by the time they start', () => {
    expect(stageOrder([s('Playoffs', '2'), s('Swiss', '1'), s('Decider stage A', '3')]).map((x) => x.name)).toEqual(['Swiss', 'Playoffs', 'Decider stage A']);
  });
});
