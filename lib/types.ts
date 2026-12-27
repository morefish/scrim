// Our own data shapes. The rest of the app uses only these.
// Nothing outside lib/pandascore knows PandaScore's field names, so the data source can be swapped later.

export type Tier = 's' | 'a' | 'b' | 'c' | 'd';
export type MatchStatus = 'upcoming' | 'live' | 'finished' | 'canceled' | 'postponed';

export interface Game {
  id: number;
  slug: string;
  name: string;
}

/** A team, or a solo player in one-on-one games. */
export interface Competitor {
  kind: 'team' | 'player';
  id: number;
  name: string;
  short: string | null;
  logo: string | null;
  logoDark: string | null;
  country: string | null;
  /** The logo's hue, 0 to 359, from the saved list (lib/team-color.ts). Null: a logo with no colour. Left out: a team not on the list. */
  hue?: number | null;
}

export interface Side {
  competitor: Competitor;
  score: number;
}

/** One game (map) inside a series. The free data gives the winner and the length, nothing more. */
export interface SeriesGame {
  number: number;
  status: 'upcoming' | 'live' | 'finished';
  /** Index into Match.sides. */
  winner: 0 | 1 | null;
  minutes: number | null;
  startedAt: string | null;
}

export interface Stream {
  host: string;
  language: string;
  url: string;
  embedUrl: string | null;
  /** The data source marks one stream per match as the official one. The others are listed without that mark. */
  official: boolean;
}

/** An event is the whole competition ("PGL Major Singapore 2026"). A stage is one part of it ("Group D"). */
export interface EventRef {
  id: number;
  name: string;
  league: string;
  logo: string | null;
}

export interface Match {
  id: number;
  game: Game;
  event: EventRef;
  stage: { id: number; name: string };
  /** The round of the stage it is played in. Left out when the match's name does not say. */
  round?: number;
  tier: Tier | null;
  status: MatchStatus;
  /** best_of 5 ends when a side wins 3. first_to 3 also ends at 3 wins. */
  format: { type: 'best_of' | 'first_to'; games: number };
  startsAt: string | null;
  endedAt: string | null;
  /** Zero, one, or two entries. Fewer than two means an opponent is not decided yet. */
  sides: Side[];
  /** Index into sides. */
  winner: 0 | 1 | null;
  forfeit: boolean;
  games: SeriesGame[];
  /** Every listed stream, best one first: the official one, then English, then other languages. */
  streams: Stream[];
}

export interface Player {
  id: number;
  handle: string;
  firstName: string | null;
  lastName: string | null;
  country: string | null;
  role: string | null;
  age: number | null;
  birthday: string | null;
  photo: string | null;
  active: boolean;
}

export interface PlayerProfile extends Player {
  team: Competitor | null;
  game: Game | null;
}

export interface Team extends Competitor {
  game: Game | null;
  players: Player[];
}

export interface Lineup {
  team: Competitor;
  players: Player[];
}

export interface Stage {
  id: number;
  name: string;
  startsAt: string | null;
  endsAt: string | null;
  teamCount: number;
  hasBracket: boolean;
  prizePool: string | null;
  lineups: Lineup[];
}

export interface Event extends EventRef {
  game: Game;
  /** The highest tier among its stages. */
  tier: Tier | null;
  startsAt: string | null;
  endsAt: string | null;
  region: string | null;
  /** Where it is held, as a two-letter country code. Null for online events. */
  country: string | null;
  setting: 'online' | 'in_person' | 'mixed' | null;
  /** Different teams across all stages. 0 when the source does not say. */
  teamCount: number;
  stages: Stage[];
}

/** What a match page shows around the match itself. A part that could not be loaded is null, and the rest still shows. */
export interface MatchMore {
  /** One entry per side of the match, in the same order. Null for a side whose lineup is not listed. */
  lineups: (Lineup | null)[] | null;
  /** Other matches of the same stage: the ones nearest to now, in start order. `total` counts every other match of the stage. */
  stage: { matches: Match[]; total: number } | null;
  /** Earlier matches between the same two teams, latest first, with the sides in this match's order. */
  meetings: Match[] | null;
}

// In-game details of finished Dota 2 games (Phase 7b). They come from OpenDota, not PandaScore, and only some games have them.

export interface Hero {
  id: number;
  name: string;
  /** The wide portrait, 256 × 144. Null when the data has no safe address for it. */
  picture: string | null;
  /** The small square icon, 32 × 32. */
  icon: string | null;
}

/** One pick or ban of a draft. */
export interface DraftStep {
  pick: boolean;
  /** Index into Match.sides: the side that picked or banned. */
  side: 0 | 1;
  hero: Hero;
}

export interface GamePlayer {
  /** The player's pro name. Null when the data has none: their account name is not shown. */
  name: string | null;
  hero: Hero;
  kills: number;
  deaths: number;
  assists: number;
  /** The six item slots at the end of the game, in slot order. An empty slot is null. */
  items: (Item | null)[];
  /** The neutral item at the end of the game, or null. */
  neutral: Item | null;
}

/** A Dota 2 item. */
export interface Item {
  id: number;
  name: string;
  /** On Valve's image host. Null when the list of items has no picture of the expected shape. */
  picture: string | null;
}

/** What OpenDota adds to one finished game of a series. */
export interface GameDetails {
  /** The game's number in the series, as in Match.games. */
  number: number;
  /** OpenDota's number for this game. */
  sourceId: number;
  /** Index into Match.sides: the side that played Radiant. The other played Dire. */
  radiant: 0 | 1;
  /** Kills of each side, in Match.sides order. */
  kills: [number, number];
  /** Picks and bans, in the order they were made. Empty when the data has no draft. */
  draft: DraftStep[];
  /** The five players of each side, in Match.sides order. Each side's in the order its heroes were picked. */
  players: [GamePlayer[], GamePlayer[]];
  /** Length by the game clock, which stops for pauses. */
  minutes: number;
}

// The maps of the biggest finished CS2 matches (2026-12-11). They come from Cito, not PandaScore.

/** One player's line on one CS2 map. */
export interface MapPlayer {
  name: string;
  kills: number;
  deaths: number;
  /** Average damage per round. */
  adr: number | null;
  /** Cito's own rating, not HLTV's. */
  rating: number | null;
}

/** What Cito adds to one finished map of a CS2 series. */
export interface MapDetails {
  /** The game's number in the series, as in Match.games. */
  number: number;
  /** As "Ancient". */
  name: string;
  /** Rounds won by each side, in Match.sides order. */
  rounds: [number, number];
  /** Rounds won by each side in the first and second half, in Match.sides order. Overtime rounds are the rest. Null when not known. */
  halves: [[number, number], [number, number]] | null;
  /** Index into Match.sides: the side that picked the map. Null for the map left over. */
  pick: 0 | 1 | null;
  /** Each side's players, in Match.sides order, best rating first. */
  players: [MapPlayer[], MapPlayer[]];
}

/** One step of a CS2 map veto. */
export interface VetoStep {
  action: 'pick' | 'ban' | 'left';
  /** Index into Match.sides. Null for the map left over. */
  side: 0 | 1 | null;
  /** As "Dust2". */
  map: string;
}

/**
 * The details found for a match's finished games. A game that was not found is missing from the list.
 * Dota 2 fills `games`. CS2 fills `maps` and `veto` (and leaves `games` empty).
 */
export interface MatchDetails {
  games: GameDetails[];
  maps?: MapDetails[];
  /** In the order the steps were made. Empty when Cito has none. */
  veto?: VetoStep[];
}

/** One row of a stage's standings table. */
export interface StandingRow {
  rank: number;
  competitor: Competitor;
  /** Matches won and lost. */
  wins: number;
  losses: number;
  /** Games won and lost inside those matches. */
  gameWins: number;
  gameLosses: number;
}

/** One match of a bracket, with where its two sides come from. */
export interface BracketMatch {
  match: Match;
  /** What the data source calls this match: "Upper Bracket Semifinal 1", "Grand Final". Empty when it has no name of its own. */
  label: string;
  /** The matches whose winner or loser plays here. Empty for a first-round match. */
  from: { id: number; takes: 'winner' | 'loser' }[];
}

// What each page loads. A part that could not be loaded is null, and the rest still shows.

export interface TeamPage {
  team: Team;
  /** Coming and live matches, soonest first. */
  upcoming: Match[] | null;
  /** Finished matches, latest first. */
  results: Match[] | null;
}

export interface PlayerPage {
  player: PlayerProfile;
  /** The team's coming matches, or the player's own in a one-on-one game. */
  upcoming: Match[] | null;
  /** The matches this player played in, latest first. */
  results: Match[] | null;
}

/** What an event page shows for one of its stages. A bracket stage has a bracket, any other stage has standings. */
export interface StagePage {
  standings: StandingRow[] | null;
  bracket: BracketMatch[] | null;
  /** Every match of the stage, in start order. */
  matches: Match[] | null;
}

// Small cards for search results and for the list of things a visitor follows.
// They hold just enough to show a row before any other data has loaded.

export interface TeamCard {
  id: number;
  name: string;
  short: string | null;
  logo: string | null;
  logoDark: string | null;
  /** The game's name. A club has a separate team, with its own id, in each game it plays. */
  game: string | null;
}

export interface PlayerCard {
  id: number;
  name: string;
  realName: string | null;
  photo: string | null;
  game: string | null;
  team: { id: number; name: string } | null;
}

export interface EventCard {
  id: number;
  name: string;
  league: string;
  logo: string | null;
  game: string | null;
}

export interface SearchResults {
  teams: TeamCard[];
  players: PlayerCard[];
  events: EventCard[];
}

/** An event for lists: every stage with its dates, but no teams or lineups. */
export type EventSummary = Omit<Event, 'stages'> & { stages: Pick<Stage, 'id' | 'name' | 'startsAt' | 'endsAt'>[] };
