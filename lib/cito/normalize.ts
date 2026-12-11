// Turns Cito data into our shapes, and pairs a PandaScore CS2 match with its Cito match. No network here.
// The checks behind the rules are in docs/DATA-NOTES.md, "Cito CS2 check".

import { nameMatch } from '../opendota/normalize';
import type { Competitor, MapDetails, MapPlayer, Match, VetoStep } from '../types';
import type { RawCitoMatch, RawMap, RawMapPlayer } from './raw';

/** Cito's start time is the planned one; PandaScore's, once a match is over, the real one. Both checked were the same. */
export const WINDOW_MS = 3 * 3_600_000;

/** Whether a team in Cito's data is this team, by its name or its short name: PandaScore's "NIP" is Cito's "Ninjas in Pyjamas", tag "NIP". */
const isTeam = (team: Competitor, name: string | null, tag: string | null): boolean => nameMatch(team, name) > 0 || nameMatch(team, tag) > 0;

export interface Pair {
  row: RawCitoMatch;
  /** True when Cito's team 1 is PandaScore's second side. */
  flip: boolean;
}

/**
 * The Cito match that is this PandaScore match. Null when none is sure.
 * Sure means: it starts within 3 hours, both teams match one way round and not the other, and no other Cito match does the same.
 * The maps are checked against PandaScore's series score afterwards (`toMaps`), because the day's list may be up to 2 hours old.
 */
export function pairMatch(m: Match, rows: RawCitoMatch[]): Pair | null {
  const start = Date.parse(m.startsAt ?? '');
  if (!Number.isFinite(start) || m.sides.length !== 2) return null;
  const [a, b] = [m.sides[0].competitor, m.sides[1].competitor];
  const found = rows.flatMap((r): Pair[] => {
    const at = Date.parse(r.startsAt ?? '');
    if (!Number.isFinite(at) || Math.abs(at - start) > WINDOW_MS) return [];
    const one = (c: Competitor) => isTeam(c, r.team1Name, r.team1Tag);
    const two = (c: Competitor) => isTeam(c, r.team2Name, r.team2Tag);
    const straight = one(a) && two(b);
    const flipped = one(b) && two(a);
    return straight === flipped ? [] : [{ row: r, flip: flipped }];
  });
  return found.length === 1 ? found[0] : null;
}

/** Index into Match.sides for one of Cito's team numbers. Null for none or another team. */
const sider = ({ row, flip }: Pair) => (teamId: string | null): 0 | 1 | null =>
  teamId === null ? null : teamId === row.team1Id ? (flip ? 1 : 0) : teamId === row.team2Id ? (flip ? 0 : 1) : null;

/** A map's name as players write it: "dust2" and "de_dust2" give "Dust2". */
export function mapLabel(name: string | null | undefined): string | null {
  const n = (name ?? '').trim().replace(/^de_/i, '');
  return n ? n[0].toUpperCase() + n.slice(1) : null;
}

const toPlayer = (p: RawMapPlayer): MapPlayer[] =>
  p.playerName && p.kills !== null && p.deaths !== null ? [{ name: p.playerName, kills: p.kills, deaths: p.deaths, adr: p.adr, rating: p.rating }] : [];

/** Best rating first; a line with no rating last. Equal ratings: more kills first. */
const byRating = (x: MapPlayer, y: MapPlayer): number => (y.rating ?? -1) - (x.rating ?? -1) || y.kills - x.kills;

/**
 * Each played map of the match, in Match.sides order. Null when Cito's maps do not give PandaScore's series score:
 * a wrong pairing, or data still changing, is worse than none. A map whose winner differs from PandaScore's game is left out.
 */
export function toMaps(m: Match, pair: Pair, raw: RawMap[]): MapDetails[] | null {
  const sideOf = sider(pair);
  const played = raw
    .filter((x) => x.status === 'completed' && x.team1Score !== null && x.team2Score !== null)
    .sort((x, y) => x.mapNumber - y.mapNumber);
  const wins = [0, 0];
  for (const x of played) {
    const s = sideOf(x.winnerTeamId);
    if (s === null) return null;
    wins[s] += 1;
  }
  if (wins[0] !== m.sides[0].score || wins[1] !== m.sides[1].score) return null;

  const both = <T,>(one: T, two: T): [T, T] => (pair.flip ? [two, one] : [one, two]);
  return played.flatMap((x): MapDetails[] => {
    const g = m.games.find((y) => y.number === x.mapNumber);
    if (!g || g.status !== 'finished' || g.winner !== sideOf(x.winnerTeamId)) return [];
    const h1 = x.team1Halves;
    const h2 = x.team2Halves;
    const side = (s: 0 | 1) => x.playerStats.filter((p) => sideOf(p.teamId) === s).flatMap(toPlayer).sort(byRating);
    return [{
      number: x.mapNumber,
      name: mapLabel(x.mapName) ?? `Map ${x.mapNumber}`,
      rounds: both(x.team1Score!, x.team2Score!),
      halves: h1?.length === 2 && h2?.length === 2 ? both<[number, number]>([h1[0], h1[1]], [h2[0], h2[1]]) : null,
      pick: sideOf(x.pickTeamId),
      players: [side(0), side(1)],
    }];
  });
}

/** The map veto, in the order it was made. A step whose map or team is not known is left out. */
export function toVeto(pair: Pair): VetoStep[] {
  const sideOf = sider(pair);
  return [...pair.row.veto].sort((x, y) => x.order - y.order).flatMap((v): VetoStep[] => {
    const map = mapLabel(v.mapName);
    if (!map) return [];
    if (v.action === 'decider') return [{ action: 'left', side: null, map }];
    const side = sideOf(v.teamId);
    if ((v.action !== 'pick' && v.action !== 'ban') || side === null) return [];
    return [{ action: v.action, side, map }];
  });
}
