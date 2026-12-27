// PandaScore's response shapes, limited to the fields we read.
// Checked against the saved samples in fixtures/pandascore.

export interface RawGame {
  id: number;
  name: string;
  slug: string;
}

export interface RawTeam {
  id: number;
  name: string;
  acronym?: string | null;
  location?: string | null;
  image_url?: string | null;
  dark_mode_image_url?: string | null;
  current_videogame?: RawGame | null;
  players?: RawPlayer[];
  modified_at?: string | null;
}

export interface RawPlayer {
  id: number;
  name: string;
  first_name?: string | null;
  last_name?: string | null;
  nationality?: string | null;
  role?: string | null;
  age?: number | null;
  birthday?: string | null;
  image_url?: string | null;
  active?: boolean | null;
  current_team?: RawTeam | null;
  current_videogame?: RawGame | null;
  modified_at?: string | null;
}

export interface RawOpponent {
  type: 'Team' | 'Player';
  opponent: RawTeam & RawPlayer;
}

export interface RawSeriesGame {
  position: number;
  status: string;
  length?: number | null;
  begin_at?: string | null;
  winner?: { id: number | null; type?: string | null } | null;
}

export interface RawStream {
  main: boolean;
  language: string;
  official: boolean;
  raw_url: string;
  embed_url?: string | null;
}

export interface RawLeague {
  id: number;
  name: string;
  image_url?: string | null;
}

export interface RawSerie {
  id: number;
  full_name: string;
}

export interface RawStage {
  id: number;
  name: string;
  tier?: string | null;
  type?: string | null;
  region?: string | null;
  /** Where it is held, as a two-letter country code. Empty for online stages. */
  country?: string | null;
  begin_at?: string | null;
  end_at?: string | null;
  prizepool?: string | null;
  has_bracket?: boolean | null;
  serie_id: number;
}

export interface RawMatch {
  id: number;
  /** "Round 5: NAVI vs XG". Not in every sample. */
  name?: string | null;
  status: string;
  match_type: string;
  number_of_games: number;
  begin_at?: string | null;
  scheduled_at?: string | null;
  end_at?: string | null;
  forfeit?: boolean | null;
  winner_id?: number | null;
  videogame: RawGame;
  league: RawLeague;
  serie: RawSerie;
  tournament: RawStage;
  opponents: RawOpponent[];
  results: { team_id?: number; player_id?: number; score: number }[];
  games: RawSeriesGame[];
  streams_list: RawStream[];
}

/** A whole event, as the series endpoints return it: with every stage, past and future, but no teams. */
export interface RawSerieFull extends RawSerie {
  begin_at?: string | null;
  end_at?: string | null;
  videogame: RawGame;
  league: RawLeague;
  tournaments: RawStage[];
}

/** PandaScore calls a stage a "tournament". */
export interface RawTournament extends RawStage {
  videogame: RawGame;
  league: RawLeague;
  serie: RawSerie;
  teams?: RawTeam[];
  expected_roster?: { team: RawTeam; players: RawPlayer[] }[];
}

/** One row of a stage's standings. A group stage has the win and loss counts. A bracket stage has only the rank. */
export interface RawStanding {
  rank: number;
  team?: RawTeam | null;
  player?: RawPlayer | null;
  wins?: number | null;
  losses?: number | null;
  game_wins?: number | null;
  game_losses?: number | null;
}

/**
 * One match of a bracket. It has no game, league, event, or stage of its own: those are the stage's.
 * `name` reads "Upper Bracket Semifinal 1: TBD vs TBD". `previous_matches` says whose winner or loser plays here.
 */
export interface RawBracketMatch extends Omit<RawMatch, 'videogame' | 'league' | 'serie' | 'tournament'> {
  name: string;
  previous_matches?: { match_id: number; type: string }[] | null;
}
