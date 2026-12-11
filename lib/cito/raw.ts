// Cito's answers (cs2-api.org), trimmed to what the site uses. Only the fields read here are typed.
// The full shapes are in Cito's reference, api.citoapi.com/api/v1/openapi.json; the notes are in docs/DATA-NOTES.md, "Cito CS2 check".

/** One row of Cito's veto: a pick, a ban, or the map left over. */
export interface RawVeto {
  order: number;
  /** "pick", "ban", or "decider". */
  action: string;
  /** Null for the map left over. */
  teamId: string | null;
  /** In lower case, as "dust2". */
  mapName: string | null;
}

/** One match of Cito's day list, trimmed. */
export interface RawCitoMatch {
  /** As "cs2-match-2400790". */
  id: string;
  startsAt: string | null;
  /** "upcoming", "live", or "completed". */
  status: string;
  team1Id: string | null;
  team2Id: string | null;
  team1Name: string | null;
  team2Name: string | null;
  /** The team's short name, as "NIP" for "Ninjas in Pyjamas". */
  team1Tag: string | null;
  team2Tag: string | null;
  team1Score: number | null;
  team2Score: number | null;
  winnerTeamId: string | null;
  veto: RawVeto[];
}

/** One player's line on one map, trimmed. */
export interface RawMapPlayer {
  playerName: string | null;
  teamId: string | null;
  kills: number | null;
  deaths: number | null;
  /** Average damage per round. */
  adr: number | null;
  /** Cito's own rating ("cito_rating_1"), not HLTV's. */
  rating: number | null;
}

/** One map of a match, trimmed. */
export interface RawMap {
  mapNumber: number;
  /** As "Ancient". */
  mapName: string | null;
  /** "completed" for a played map; "map_not_played" for one the series did not need. */
  status: string;
  team1Score: number | null;
  team2Score: number | null;
  /** Rounds won in the first and second half. Overtime rounds are not in them. */
  team1Halves: number[] | null;
  team2Halves: number[] | null;
  winnerTeamId: string | null;
  /** The team that picked the map. Null for the map left over. */
  pickTeamId: string | null;
  playerStats: RawMapPlayer[];
}
