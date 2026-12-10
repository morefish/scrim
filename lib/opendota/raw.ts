// OpenDota's response shapes, limited to the fields we read.
// Checked against the saved samples in fixtures/opendota (scripts/verify-details.mjs).

/** One row of /proMatches: a finished pro game, newest first. */
export interface RawProMatch {
  match_id: number;
  /** Unix seconds. */
  start_time: number;
  radiant_name: string | null;
  dire_name: string | null;
}

/** One row of /teams: OpenDota's 1,000 teams with the best rating. */
export interface RawTeam {
  team_id: number;
  name: string | null;
  tag: string | null;
  /** Unix seconds. */
  last_match_time: number | null;
}

/** One row of /teams/{id}/matches: a game of that team, newest first. */
export interface RawTeamMatch {
  match_id: number;
  start_time: number;
  /** Whether this team played Radiant. */
  radiant: boolean;
  opposing_team_name: string | null;
}

export interface RawPickBan {
  is_pick: boolean;
  hero_id: number;
  /** 0 is Radiant, 1 is Dire. */
  team: number;
  order: number;
}

export interface RawGamePlayer {
  isRadiant: boolean;
  hero_id: number;
  kills: number;
  deaths: number;
  assists: number;
  /** The pro name. `personaname` (the account name) is never read. */
  name?: string | null;
  /** Item numbers at the end of the game, by slot. 0 is an empty slot. */
  item_0?: number | null;
  item_1?: number | null;
  item_2?: number | null;
  item_3?: number | null;
  item_4?: number | null;
  item_5?: number | null;
  item_neutral?: number | null;
}

/** One entry of /constants/items, which is keyed by the item's inner name. */
export interface RawItem {
  id: number;
  dname?: string | null;
  /** A path on Valve's image host, such as "/apps/dota2/images/dota_react/items/blink.png?t=1593393829403". */
  img?: string | null;
}

/** /matches/{id}, trimmed to these fields when it arrives: the whole answer is about 300 KB. */
export interface RawGame {
  match_id: number;
  start_time: number;
  /** Seconds of game clock. */
  duration: number;
  radiant_win: boolean;
  radiant_score: number;
  dire_score: number;
  radiant_name?: string | null;
  dire_name?: string | null;
  radiant_team?: { name?: string | null } | null;
  dire_team?: { name?: string | null } | null;
  picks_bans: RawPickBan[] | null;
  players: RawGamePlayer[];
}

/** One entry of /constants/heroes. */
export interface RawHero {
  id: number;
  localized_name: string;
  /** Paths on Valve's image host, such as "/apps/dota2/images/dota_react/heroes/antimage.png?". */
  img?: string | null;
  icon?: string | null;
}
