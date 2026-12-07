// Tests the server side of the match page, with the PandaScore client faked. No real calls are made.
// The data is the sample saved by scripts/verify-match.mjs: Cloud9 New York against M80 Boston, live, and its stage of five matches.

import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMatch, getMatchMore, matchFailure } from './match';
import { fetchMatch, fetchPastOf, fetchRunning, fetchStage, fetchStageMatches, PandaScoreError } from './pandascore/client';
import type { RawMatch, RawTournament } from './pandascore/raw';

vi.mock('./pandascore/client', async (original) => ({
  ...(await original<typeof import('./pandascore/client')>()),
  fetchRunning: vi.fn(),
  fetchMatch: vi.fn(),
  fetchStage: vi.fn(),
  fetchStageMatches: vi.fn(),
  fetchPastOf: vi.fn(),
}));

const load = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../fixtures/pandascore/${name}`, import.meta.url), 'utf8')) as T;
const raw = load<RawMatch>('match.json');
const siblings = load<RawMatch[]>('tournament-matches.json');
const NOW = new Date('2026-12-06T21:15:00Z');
const hours = (n: number) => new Date(NOW.getTime() + n * 3_600_000).toISOString();
/** A copy of the sample match under another number, with a status and a start time. */
const other = (id: number, status: string, startsIn: number): RawMatch => ({ ...raw, id, status, begin_at: hours(startsIn), scheduled_at: hours(startsIn) });

beforeEach(() => {
  vi.mocked(fetchRunning).mockReset().mockResolvedValue([]);
  vi.mocked(fetchMatch).mockReset().mockResolvedValue(raw);
  vi.mocked(fetchStage).mockReset().mockResolvedValue(load<RawTournament>('tournament.json'));
  vi.mocked(fetchStageMatches).mockReset().mockResolvedValue(siblings);
  vi.mocked(fetchPastOf).mockReset().mockResolvedValue(load<RawMatch[]>('meetings.json'));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('one match', () => {
  it('takes a live match from the running list, and makes no call of its own', async () => {
    vi.mocked(fetchRunning).mockResolvedValue([other(7, 'running', -1), raw]);
    expect(await getMatch(raw.id)).toMatchObject({ id: raw.id, status: 'live' });
    expect(fetchMatch).not.toHaveBeenCalled();
  });

  it('asks for any other match by its number, even when the running list cannot be had', async () => {
    vi.mocked(fetchRunning).mockRejectedValue(new PandaScoreError('PandaScore answered 500 for /matches/running', 500));
    expect((await getMatch(raw.id)).id).toBe(raw.id);
    expect(fetchMatch).toHaveBeenCalledWith(raw.id);
  });
});

describe('what the page shows around a match', () => {
  it('gives the lineups, the other matches of the stage, and the earlier meetings', async () => {
    const more = await getMatchMore(raw.id, NOW);
    expect(more.lineups?.map((l) => l?.players.length ?? 0).every((n) => n > 0)).toBe(true);
    expect(more.lineups).toHaveLength(2);
    // The stage has five matches. The match itself is not one of "the others".
    expect(more.stage?.total).toBe(4);
    expect(more.stage?.matches.map((m) => m.id).sort()).toEqual(siblings.map((m) => m.id).filter((id) => id !== raw.id).sort());
    expect(more.meetings).toHaveLength(1);
    // The stage and the teams are read from the match, never from the visitor.
    expect(fetchStage).toHaveBeenCalledWith(raw.tournament.id);
    expect(fetchStageMatches).toHaveBeenCalledWith(raw.tournament.id);
    expect(fetchPastOf).toHaveBeenCalledWith(raw.opponents[0].opponent.id, raw.opponents[1].opponent.id);
  });

  it('leaves out matches that were called off and dead rows, and lays live scores on top', async () => {
    vi.mocked(fetchStageMatches).mockResolvedValue([
      raw,
      other(1, 'canceled', 2),
      other(2, 'postponed', 3),
      other(3, 'not_started', -48), // should have started two days ago: a dead row
      other(4, 'not_started', 24),
      other(5, 'not_started', -1), // the stage's list is ten minutes old and has not seen this one start
    ]);
    vi.mocked(fetchRunning).mockResolvedValue([other(5, 'running', -1)]);
    const more = await getMatchMore(raw.id, NOW);
    expect(more.stage?.matches.map((m) => [m.id, m.status])).toEqual([[5, 'live'], [4, 'upcoming']]);
    expect(more.stage?.total).toBe(2);
  });

  it('still answers when a part cannot be loaded', async () => {
    vi.mocked(fetchStage).mockRejectedValue(new PandaScoreError('held back', 429));
    vi.mocked(fetchPastOf).mockRejectedValue(new Error('timed out'));
    const some = await getMatchMore(raw.id, NOW);
    expect(some.lineups).toBeNull();
    expect(some.meetings).toBeNull();
    expect(some.stage?.total).toBe(4);

    vi.mocked(fetchStageMatches).mockRejectedValue(new Error('timed out'));
    expect((await getMatchMore(raw.id, NOW)).stage).toBeNull();
  });

  it('does not look for meetings while a side is undecided', async () => {
    vi.mocked(fetchMatch).mockResolvedValue({ ...raw, opponents: [raw.opponents[0]] });
    expect((await getMatchMore(raw.id, NOW)).meetings).toEqual([]);
    expect(fetchPastOf).not.toHaveBeenCalled();
  });

  it('finds the earlier meetings of two solo players, by their own numbers', async () => {
    // SHIN against sOs, StarCraft 2: the first row of the sample saved by scripts/verify-pages.mjs.
    const solo = load<RawMatch[]>('page-starcraft-matches.json');
    const again: RawMatch = { ...solo[0], id: 5, status: 'not_started' };
    vi.mocked(fetchMatch).mockResolvedValue(again);
    vi.mocked(fetchPastOf).mockResolvedValue(solo);
    const more = await getMatchMore(5, NOW);
    expect(fetchPastOf).toHaveBeenCalledWith(43052, 60187);
    expect(more.meetings?.map((m) => m.id)).toEqual([solo[0].id]);
    expect(more.meetings?.[0].sides.map((s) => [s.competitor.kind, s.competitor.name, s.score])).toEqual([['player', 'SHIN', 3], ['player', 'sOs', 1]]);
    expect(more.lineups).toEqual([null, null]);
  });

  it('fails as a whole when the match itself does not exist', async () => {
    vi.mocked(fetchMatch).mockRejectedValue(new PandaScoreError('PandaScore answered 404 for /matches/999', 404));
    await expect(getMatchMore(999, NOW)).rejects.toMatchObject({ status: 404 });
    expect(fetchStage).not.toHaveBeenCalled();
  });
});

describe('what a match route answers when loading fails', () => {
  const said = async (err: unknown) => {
    const res = matchFailure(err);
    return [res.status, ((await res.json()) as { error: string }).error];
  };

  it('says there is no such match, that match pages are paused, or that the match is unavailable', async () => {
    expect(await said(new PandaScoreError('PandaScore answered 404 for /matches/999', 404))).toEqual([404, 'There is no match with that number.']);
    expect(await said(new PandaScoreError('Held back /matches/1', 429))).toEqual([503, 'Match pages are paused for up to an hour. Live scores are not affected.']);
    expect(await said(new PandaScoreError('PandaScore answered 500 for /matches/1', 500))).toEqual([502, 'This match is unavailable right now.']);
    expect(await said(new Error('socket hang up'))).toEqual([502, 'This match is unavailable right now.']);
  });

  it('never passes on what PandaScore or the server said', async () => {
    const [, text] = await said(new PandaScoreError('PANDASCORE_TOKEN is not set. See .env.example.', 500));
    expect(text).toBe('This match is unavailable right now.');
  });
});
