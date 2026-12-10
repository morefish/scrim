// Turns OpenDota data into our shapes, and pairs a PandaScore game with its OpenDota game.
// The rules are in docs/DATA-NOTES.md, "Phase 7b checks". No network here.

import type { Competitor, DraftStep, GameDetails, GamePlayer, Hero, Item } from '../types';
import type { RawGame, RawHero, RawItem, RawProMatch, RawTeam, RawTeamMatch } from './raw';

/** OpenDota's game must begin this close to PandaScore's. The 8 games checked were all within 3 minutes. */
const WINDOW_SECONDS = 600;
const FILLER = new Set(['team', 'esports', 'esport', 'gaming', 'club']);

/** A name with case, accents, punctuation, and filler words dropped: "Aurora Gaming" and "Aurora" both give "aurora". */
export function core(name: string | null | undefined): string {
  return (name ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !FILLER.has(w)).join('');
}

/**
 * How surely a name in OpenDota's data is this team. 2: the same core name as the team's name or short name.
 * 1: one contains the other (three letters or more), as "Aurora" and "Aurora Gaming". 0: not this team.
 */
export function nameMatch(team: Competitor, name: string | null | undefined): 0 | 1 | 2 {
  const theirs = core(name);
  if (!theirs) return 0;
  let best: 0 | 1 | 2 = 0;
  for (const n of [team.name, team.short]) {
    const ours = core(n);
    if (!ours) continue;
    if (ours === theirs) return 2;
    if (Math.min(ours.length, theirs.length) >= 3 && (ours.includes(theirs) || theirs.includes(ours))) best = 1;
  }
  return best;
}

/** Whether a name in OpenDota's data is this team, surely or loosely. */
export const sameTeam = (team: Competitor, name: string | null | undefined): boolean => nameMatch(team, name) > 0;

/** An OpenDota game as the pairing sees it: when it began and who played each side. */
export interface Candidate {
  id: number;
  /** Unix seconds. */
  startedAt: number;
  radiant: string | null;
  dire: string | null;
}

export const fromProMatch = (r: RawProMatch): Candidate => ({ id: r.match_id, startedAt: r.start_time, radiant: r.radiant_name, dire: r.dire_name });

/** A row of one team's own list. The other side is named in the row; this team is named by the caller. */
export const fromTeamMatch = (r: RawTeamMatch, teamName: string | null): Candidate => ({
  id: r.match_id,
  startedAt: r.start_time,
  radiant: r.radiant ? teamName : r.opposing_team_name,
  dire: r.radiant ? r.opposing_team_name : teamName,
});

/**
 * The OpenDota game that is this PandaScore game, and which of the two sides played Radiant. Null when none is sure.
 * Sure means: it began within 10 minutes, and both team names match, one way round and not the other.
 * Failing that, one team's name is exactly the same and no other name matches at all: a team named differently by the two
 * sources, as "1w Team" and "1win". A team plays one game at a time, so that game is the one, if no other game qualifies.
 * Several of a round's games begin within seconds of each other, so time alone is never enough.
 * When more than one game qualifies, the one whose names match more surely wins: a main team's game beats its academy's
 * at the same hour, and any game with both names beats one with one name. Two different games left level (a remade game,
 * say) give no pair at all: a wrong draft is worse than none.
 */
export function pairGame(sides: [Competitor, Competitor], startedAt: string, candidates: Candidate[]): { id: number; radiant: 0 | 1 } | null {
  const began = Date.parse(startedAt) / 1000;
  if (!Number.isFinite(began)) return null;
  const found = new Map<number, { radiant: 0 | 1; sure: number }>();
  for (const c of candidates) {
    if (Math.abs(c.startedAt - began) > WINDOW_SECONDS) continue;
    const straight = Math.min(nameMatch(sides[0], c.radiant), nameMatch(sides[1], c.dire));
    const crossed = Math.min(nameMatch(sides[1], c.radiant), nameMatch(sides[0], c.dire));
    // Neither way round, or both ways equally (two names too alike to tell). "Alpha" against "Alpha Academy" is told apart:
    // the right way round matches both names exactly.
    if (straight !== crossed) {
      found.set(c.id, { radiant: straight > crossed ? 0 : 1, sure: Math.max(straight, crossed) });
      continue;
    }
    const one = oneNameRadiant(sides, c);
    if (one !== null) found.set(c.id, { radiant: one, sure: 0.5 });
  }
  const top = Math.max(0, ...[...found.values()].map((f) => f.sure));
  const best = [...found].filter(([, f]) => f.sure === top);
  return best.length === 1 ? { id: best[0][0], radiant: best[0][1].radiant } : null;
}

/** Which side played Radiant when exactly one of the four name checks matches, and matches exactly. Otherwise null. */
function oneNameRadiant(sides: [Competitor, Competitor], c: Candidate): 0 | 1 | null {
  // Side 0 as Radiant, side 1 as Dire (both mean side 0 played Radiant), then side 1 as Radiant, side 0 as Dire.
  const checks = [nameMatch(sides[0], c.radiant), nameMatch(sides[1], c.dire), nameMatch(sides[1], c.radiant), nameMatch(sides[0], c.dire)];
  const hits = checks.flatMap((s, i) => (s > 0 ? [i] : []));
  if (hits.length !== 1 || checks[hits[0]] !== 2) return null;
  return hits[0] < 2 ? 0 : 1;
}

/**
 * A team's OpenDota number, from OpenDota's list of teams. The same core name first; failing that, the same tag as the
 * team's short name. Of two hits of the same kind, the one that played last. Looser matching is left out on purpose.
 * A wrong team would rarely show a wrong game: every game is paired by name again, within 10 minutes, and its winner checked.
 */
export function findTeam(team: Competitor, teams: RawTeam[]): RawTeam | null {
  const name = core(team.name);
  const short = (team.short ?? '').toLowerCase();
  const latest = (list: RawTeam[]) => [...list].sort((a, b) => (b.last_match_time ?? 0) - (a.last_match_time ?? 0))[0] ?? null;
  return (name ? latest(teams.filter((t) => core(t.name) === name)) : null)
    ?? (short ? latest(teams.filter((t) => (t.tag ?? '').toLowerCase() === short)) : null);
}

const IMAGE_HOST = 'https://cdn.cloudflare.steamstatic.com';
/**
 * A picture address is built only from a path of the expected shape in Valve's hero folder. Anything else gives no picture.
 * next.config.ts lets our server resize pictures from that folder and nowhere else.
 */
export function heroPicture(path: string | null | undefined): string | null {
  // Small letters only and no empty folder ("//"): next.config.ts compares the address exactly, case and all.
  if (!path || !/^\/apps\/dota2\/images\/dota_react\/heroes\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.png\??$/.test(path)) return null;
  return IMAGE_HOST + path.replace(/\?$/, '');
}

export function toHero(id: number, heroes: Record<string, RawHero>): Hero {
  const h = heroes[id];
  return { id, name: h?.localized_name ?? `Hero ${id}`, picture: heroPicture(h?.img), icon: heroPicture(h?.icon) };
}

/**
 * An item's picture: a plain file name in Valve's item folder, and nothing else. next.config.ts lets our server resize
 * pictures from that folder with no query string, so OpenDota's "?t=…" or "?3" is dropped.
 */
export function itemPicture(path: string | null | undefined): string | null {
  const m = /^(\/apps\/dota2\/images\/dota_react\/items\/[a-z0-9_-]+\.png)(?:\?[a-z0-9=]*)?$/.exec(path ?? '');
  return m ? IMAGE_HOST + m[1] : null;
}

/** An item by its number. 0 or nothing is an empty slot. An item not in the list is named by its number, with no picture. */
export function toItem(id: number | null | undefined, items: Record<string, RawItem>): Item | null {
  if (!id) return null;
  const i = items[id];
  return { id, name: i?.dname ?? `Item ${id}`, picture: itemPicture(i?.img) };
}

/** Which side of the match won this game, by OpenDota. Index into Match.sides. */
export const winnerOf = (g: RawGame, radiant: 0 | 1): 0 | 1 => (g.radiant_win ? radiant : radiant === 0 ? 1 : 0);

/** One game's details, with every side given as an index into Match.sides. `radiant` is the side that played Radiant. */
export function toGameDetails(number: number, g: RawGame, radiant: 0 | 1, heroes: Record<string, RawHero>, items: Record<string, RawItem> = {}): GameDetails {
  const dire: 0 | 1 = radiant === 0 ? 1 : 0;
  const ours = (team: number): 0 | 1 => (team === 0 ? radiant : dire);
  const draft: DraftStep[] = [...(g.picks_bans ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ pick: s.is_pick, side: ours(s.team), hero: toHero(s.hero_id, heroes) }));
  const players: [GamePlayer[], GamePlayer[]] = [[], []];
  for (const p of g.players) {
    const name = p.name?.trim() || null;
    const slots = [p.item_0, p.item_1, p.item_2, p.item_3, p.item_4, p.item_5].map((i) => toItem(i, items));
    players[ours(p.isRadiant ? 0 : 1)].push({ name, hero: toHero(p.hero_id, heroes), kills: p.kills, deaths: p.deaths, assists: p.assists, items: slots, neutral: toItem(p.item_neutral, items) });
  }
  // Each side's players in the order their heroes were picked, so the list reads as that side's draft. A hero not in the draft goes last.
  const pickedAt = new Map(draft.filter((s) => s.pick).map((s, i) => [s.hero.id, i]));
  for (const side of players) side.sort((a, b) => (pickedAt.get(a.hero.id) ?? 99) - (pickedAt.get(b.hero.id) ?? 99));
  const kills: [number, number] = [0, 0];
  kills[radiant] = g.radiant_score;
  kills[dire] = g.dire_score;
  return { number, sourceId: g.match_id, radiant, kills, draft, players, minutes: Math.round(g.duration / 60) };
}
