# Data Notes — Phase 0 spike

Run: 2026-12-06 00:32 UTC | Source: PandaScore free plan | 13 API calls
Script: `scripts/spike-pandascore.mjs` | Samples: `fixtures/pandascore/`

**Verdict: the free plan supports the product in the brief. No re-scope needed.**

---

## Answers to R1–R7

| # | Question | Answer | Evidence |
|---|---|---|---|
| R1 | Series score while a match is running? | **Yes.** | 5 of 6 running matches had a non-zero series score. Each game in the series carries its own status and winner. |
| R2 | Stream and embed URLs? | **Yes.** | 85 of 106 running and upcoming matches had streams. Each entry has `raw_url`, `embed_url`, `language`, `official`, `main`. |
| R3 | Big four on the free plan? | **Yes.** | `/lol`, `/csgo`, `/dota2`, `/valorant` all returned 200 with a match. The generic `/matches/*` endpoints return every game in one call. |
| R4 | Player fields? | **Good.** | Handle, first and last name, nationality, age, birthday, photo URL, role, active flag. No career history. |
| R5 | Tournament tier? | **Yes.** | `tier` is `s`, `a`, `b`, `c`, or `d`. It is also on every match, at `match.tournament.tier`. |
| R6 | Final results? | **Yes.** | 97 of 100 past matches were `finished` with a score and `winner_id`. 3 were `canceled`. |
| R7 | Rate limit? | **1,000/hour confirmed.** | Headers after the run: `x-rate-limit-used: 13`, `x-rate-limit-remaining: 987`. |

### R1 example (live at the time)

```
[Valorant] Lower Bracket Final: ELE vs Mafiosos | bo5 | results 2-1
  games: finished, finished, finished, running, not_started
```

### How fresh is "live"?

The six running matches were last updated by the source 45 to 261 seconds before the fetch.
That is not a measured delay against the real game. It shows updates land within minutes, not seconds.
**Expect scores to trail the stream by roughly one to five minutes.** Polling faster than every 30–60 seconds gains nothing.

---

## Findings that change the plan

### 1. A "tournament" is a stage, not an event

PandaScore's hierarchy is **League → Serie → Tournament**.

| Level | Example |
|---|---|
| League | Call of Duty League |
| Serie | Kickoff Classic 2027 |
| Tournament | Group A, Group B, Group C, Group D |

One event shows up as several "tournaments." A match's display name needs all three levels (`tournament.name` alone is just "Playoffs").

**Change:** the Trending list and the "tournament page" work at the **serie** level, with stages inside. The brief's wording is updated.

### 2. Most matches are low tier

| Tier | Past 100 | Upcoming 100 |
|---|---|---|
| s | 23 | 26 |
| a | 8 | 4 |
| b | 9 | 5 |
| c | 36 | 29 |
| d | 24 | 36 |

About 60% of matches are tier c or d. An unfiltered timeline would bury the matches people care about.

**Change:** the home timeline sorts by tier and shows s, a, b by default. Tiers c and d appear when a favorite is playing or when the user asks for everything.

### 3. One page of results covers about a day

- 100 past matches spanned 23.5 hours.
- 100 upcoming matches reached only 38 hours ahead.
- 39 of the 100 upcoming matches had an opponent still to be decided.
- One "upcoming" match was scheduled two weeks in the past. Stale entries exist.

**Change:** Yesterday and Upcoming tabs need two to five pages each, or a server-side tier filter. Drop upcoming matches whose start time is long past. Still well inside the request budget.

### 4. Many listed streams are not official

- 394 stream entries across 206 matches.
- Hosts: Twitch 271, Kick 74, YouTube 46, Bilibili 3.
- Only 175 are flagged `official`. The rest are co-streams and community casts.
- 230 are English. 21 other languages appear.
- 12 entries have no `embed_url`.
- Twitch embeds arrive as `https://player.twitch.tv/?channel=NAME`. We must append `&parent=<our domain>`.

**Change:** the Watch button picks the official main stream, English first, with other languages one tap away. **Kick is 19% of entries** and was not in the brief; whether its player embeds cleanly is to be checked in Phase 5. When there is no embed, link out.

### 5. Finished matches keep stream links, but most are not replays

89 of 100 past matches still list streams. A Twitch or Kick link points at the channel, which will be showing something else by then. Only YouTube watch links are real replays.

**Change:** on finished matches, label YouTube links "Replay" and channel links "Channel."

### 6. Lineups come from the event roster, not the team roster

- A team's own roster listed 12 players, all marked active. It does not say who starts.
- Tournaments carry an `expected_roster` per team with realistic sizes: 5 for Dota 2 and Counter-Strike, 5–7 for Overwatch, 4–5 for Call of Duty.

**Change:** match-page lineups use the tournament's `expected_roster`. The team page shows the full roster.

### 7. Roles are patchy

- Dota 2: positions 1–5 present.
- Overwatch: some players have a role, some don't.
- Counter-Strike, Call of Duty, Valorant: none in the samples.

**Change:** show a role when it exists. Never leave an empty slot for it.

### 8. Logos and short names are sometimes missing

Of 340 team entries: 34 had no logo (10%), 51 had no acronym (15%), 139 had a dark-mode logo.

**Change:** fall back to initials on a plain tile. Use the dark-mode logo when there is one.

### 9. Per-game detail is thin, as expected

Each game in a series gives: winner, length in seconds, start and end time. **No map names. No round scores.** Those are in the paid plans.

**Change:** none. The match page shows "Game 1 — Team A, 76 min." This matches the brief's non-goals.

### 10. Prize pools are mostly empty

Only 10 of 35 running tournaments had a prize pool. None of the three tier-s events did.

**Change:** show prize pool when present. Do not use it to rank Trending.

### 11. The "running tournaments" list has stale entries

1 of 35 began over 60 days ago and has no end date. The spike happened to pick it for the bracket sample (an April 2025 Rocket League group).

**Change:** ignore running tournaments with no end date or a start date far in the past.

### 12. Brackets and standings

- Bracket matches carry `previous_matches` with `winner` or `loser` links. That is enough to draw a bracket tree.
- Standings rows held only `rank`, `team`, `last_match`. No wins, losses, or points in this sample.

**Answered in Phase 6:** group-stage standings do include a win-loss record. See "Phase 6 checks" below.

---

## Other facts worth keeping

- Match statuses seen: `not_started`, `running`, `finished`, `canceled`. Forfeits are flagged.
- All 340 opponents were teams. No solo-player matches in the samples, though StarCraft will have them.
- Game slugs differ from URL prefixes (`league-of-legends` vs `/lol`, `cs-go` vs `/csgo`). Use the generic endpoints and filter by game, rather than per-game URLs.
- Counter-Strike is named "Counter-Strike" with slug `cs-go`. It is CS2.
- League slugs are unreliable for display (`valorant-vct-2021-north-america-stage-1-challengers-1` for VCT). Use names.
- Team `location` and player `nationality` are two-letter country codes.
- An unauthenticated call returns `403 {"error":"Token is missing"}`.

## Phase 2 checks

Run: 2026-12-06 10:15 UTC | 9 API calls | Script: `scripts/verify-filters.mjs`
New samples: `matches-day.json` (one whole UTC day), `team-matches.json` (one team's history).

| Question | Answer | Evidence |
|---|---|---|
| Filter matches by date on PandaScore's side? | **Yes.** | `/matches?range[begin_at]=<start>,<end>` returned 72 matches for one UTC day in one call. All 72 were inside the range. `range[scheduled_at]` works too. |
| Does a day's list mix every status? | **Yes.** | 13 finished, 8 running, 51 not started, in one list. |
| How many of a day's matches are top tier? | **28 of 72.** | s 18, a 5, b 5, c 22, d 22. |
| Filter matches by tier on PandaScore's side? | **No.** | `filter[tier]` and `filter[tournament_tier]` both returned 400, "Provided attributes do not exist for this resource." Filter on `match.tournament.tier` in our code. |
| Filter tournaments by tier? | **Yes.** | `/tournaments/running?filter[tier]=s,a,b` returned 9, all s, a, or b. |
| Matches of one stage? | **Yes.** | `/matches?filter[tournament_id]=<id>` returned 5, all from that stage. |
| A team's match history? | **Yes.** | `/teams/{id}/matches?sort=-begin_at` returned past and coming matches together, newest first. `/matches?filter[opponent_id]=<id>` gives the same rows. |
| How does paging end? | Cleanly. | Every list carries an `x-total` header with the full count. A page past the end is an empty list. |

**Change:** the schedule asks for whole UTC days by date range. This replaces finding 3's plan of two to five pages of the upcoming and past lists. A visitor's local day touches at most two UTC days.

## Phase 3 check: which list shows the big events?

Run: 2026-12-06 19:08 UTC | Script: `scripts/verify-filters.mjs` (step 5) | New sample: `series-running.json`

| Question | Answer | Evidence |
|---|---|---|
| Does `/tournaments/running` list every big event that is under way? | **No.** It lists stages, and only stages that are being played right now. | The PGL Major Singapore (CS2, S-tier, Nov 23 – Dec 13) was missing. Its Stage 3 had ended that morning and its Playoffs start on Dec 10. |
| Does `/series/running` keep an event between its stages? | **Yes.** | 28 running series. The PGL Major was in the list, with all four of its stages and their dates. 4 of the 28 were between stages. |
| What does a series carry? | Name, league, game, dates, and every stage (name, dates, tier, region, online or in person). **No teams.** | So a team count is not available from this list. |
| Is everything in `/series/running` really running? | **No.** | King Pro League Spring 2027 was listed, but its only stage ended on Sep 19. We drop a series when all of its stages ended more than a day ago. |
| Can series be filtered by tier? | Not tried. Tier lives on the stage, not on the series. | We take the best tier among an event's stages and filter in our own code. 5 of the 28 had a stage in tier s, a, or b. |

**Change:** the Big events list reads `/series/running`, not `/tournaments/running`. Same cost: one call every 15 minutes.

## Phase 4 checks: search, followed teams, streams

Run: 2026-12-06 | Scripts: `scripts/verify-search.mjs` (12 calls) and two follow-ups (8 calls) | New samples: `search-teams.json`, `search-players.json`, `search-leagues.json`, `teams-upcoming.json`, `teams-past.json`, `series-upcoming.json`

### Search

| Question | Answer | Evidence |
|---|---|---|
| Is there a search for teams and players? | **Yes.** `search[name]=` on `/teams` and `/players`. It matches any name that contains the text, ignoring case. | "spirit" returned 24 teams. "yator" returned Yatoro. |
| Can a team be found by its short name? | **Yes, but not reliably.** `search[acronym]=` exists for teams. | "navi" by name finds no Natus Vincere team. By short name it finds 17 teams. |
| Is a club one record? | **No. One record per game**, and the records do not agree with each other. | Natus Vincere is 12 teams. Its short name is "NAVI" in CS2, "Navi" in LoL, and "Na`Vi" in Dota 2, so a short-name search for "navi" misses the Dota 2 team. The CS2 team is named "Spirit" and the Dota 2 team "Team Spirit". |
| What order do results come in? | Newest record first. A famous old team falls off the first page. | `sort=-modified_at` puts teams that are still active first. It works on teams and players. |
| Is there a popularity or ranking field? | **No.** | Ranking is ours. |
| Can a search be limited to one game? | Yes: `/dota2/teams?search[name]=`. | Not used. One search across all games costs fewer calls. |
| Is there a search for events? | Only by series name (`/series?search[name]=`), which misses the league name. `/leagues?search[name]=` works but each league carries up to 222 series. | Not used. |
| How many events are coming up? | `/series/upcoming` returned 7. | Small enough to hold in memory. |

**What we do:**

- Search teams by name and, for one short word, by short name. Search players by name. Two or three calls.
- Drop filler words before searching team names ("team spirit" looks for "spirit"), so both spellings of a club are found.
- When a short name finds a club whose full name does not contain what was typed ("navi" finds "Natus Vincere"), search once more by that full name. This is what finds the Dota 2 team. One more call.
- Compare short names by letters and digits only, so "Na`Vi" counts as "navi".
- Rank: closest name first, then teams that have players, then the order of the game tabs, then most recently changed. Show the game on every result.
- Events are matched in our own code against the running and upcoming series we already hold. No call per search.
- Each search is kept for 24 hours.

### Matches of several teams at once

| Question | Answer | Evidence |
|---|---|---|
| Can one call return the next matches of several teams? | **Yes.** `/matches/upcoming?filter[opponent_id]=A,B&sort=begin_at`. A match is returned when either team plays in it. | Two Call of Duty teams: 15 upcoming matches. |
| And their latest results? | **Yes.** `/matches/past?filter[opponent_id]=A,B&filter[status]=finished&sort=-end_at`. | Without the status filter, canceled matches with no start time come first. |

**What we do:** "Your teams" asks for both lists for the whole set of followed teams: two calls per set, kept 15 minutes. Each list holds 50 matches, so with many followed teams a team that plays rarely may have no row from these lists.

### Streams (a closer look at finding 4)

In a sample of 206 matches, 182 had exactly one stream marked `official` and 24 had none. No match had two. The other 217 listed streams are not marked. They are a mix of:

- the same broadcast on another site (the CS2 Major on YouTube as well as Twitch),
- official broadcasts in other languages (Russian, Portuguese, Ukrainian, Turkish, Spanish, Thai, Vietnamese, and more),
- community and co-streams.

PandaScore gives no field that tells these apart. The biggest events list the most.

**Change:** every listed stream is kept, in this order: the official one, then English, then other languages. The home page links the official stream, plus streams in the same language on other sites, one per site. Only the one PandaScore marks is called "Official". Other languages are in the data and are offered on the match page (Phase 5).

## Phase 5 checks: one match, its stage, past meetings, and stream players

Checked on 2026-12-06 with `scripts/verify-match.mjs` (5 calls). Samples saved: `match.json`, `tournament.json`, `tournament-matches.json`, `meetings.json`. The match is Cloud9 New York against M80 Boston (Call of Duty), live at 2–2 in game 5 when captured.

### What each call gives

| Need | Call | Notes |
|---|---|---|
| One match | `GET /matches/{id}` | The same fields as a row in a list. Nothing extra. |
| Lineups for the match | `GET /tournaments/{id}` → `expected_roster` | One entry per team in the stage, with its players. This is finding 6 again: the lineup entered for this event, not the team's current roster. |
| Other matches of the stage | `GET /matches?filter[tournament_id]={id}&sort=begin_at&per_page=100` | Full rows, with teams and scores. The `matches` list inside `/tournaments/{id}` has no teams or scores, so it is not enough. |
| Past meetings of two teams | `GET /matches/past?filter[opponent_id]=A,B&filter[status]=finished&sort=-end_at&per_page=100` | **This returns every match of either team**, not only the ones they played against each other. PandaScore has no "both of these" filter. The sample returned 84 matches, of which 1 was a meeting. |

**What we do:**

- A live match is taken from the running list, which every visitor already shares. So a live match page costs no call for the match itself.
- Past meetings are picked out of the latest 100 finished matches of either team. **A meeting older than that is not found.** For busy teams that is a few months. The card is titled "Recent meetings" for this reason. Only the meetings are kept in memory, not the whole half-megabyte answer.
- Meetings are looked up by team number. A one-on-one game (solo players) gets no lineups card and no meetings card.
- The other matches of a stage are read 100 at a time, up to three pages. A league season can run past 100 matches, and the list is in start order, so one page would show only the oldest. **A stage of more than 300 matches is cut off at 300.** No sample is that long, so the cut-off has not been seen in real data.
- The stage's list is kept 10 minutes. On the page, live scores in it come from the running list, and a match that has just ended is asked for by its number.
- PandaScore sometimes lists the same stream twice for one match (match 1817168: `twitch.tv/pgl_cs2`, once marked official and once not). One copy is kept, the official one. An address with and without a closing "/" counts as the same stream.
- An event can run several streams on one site in one language (DreamLeague: four English Twitch channels). The buttons add the channel name to tell them apart.

### Stream players inside our page

| Site | Player address | Result |
|---|---|---|
| Twitch | `https://player.twitch.tv/?channel=NAME&parent=<our host>` | Plays. It refuses unless `parent` names the site it is shown on. `127.0.0.1` and `localhost` are accepted, so it works in development. |
| YouTube | `https://www.youtube.com/embed/VIDEO` | Plays, live and as a recording afterwards. |
| Kick | `https://player.kick.com/NAME` | Plays. Kick sends no header that forbids showing it inside another site. |
| Bilibili | none we have checked | Link out only. |

All three were played inside the real match page in a headless browser on 2026-12-06 (`scripts/browser-check.mjs`, step 12): the video clock advanced 5 seconds in 5 seconds, with sound, after one click.

The player address in the data is not used as it comes. It is taken apart, checked against these three shapes, and built again from its parts (`playerAddress` in `lib/match-page.ts`). Anything else is offered as a link out. Nothing is loaded from a stream site until the visitor presses play.

A YouTube video number is exactly 11 characters. YouTube has two other players whose names are also 11 characters, `embed/live_stream` (a channel's live player) and `embed/videoseries` (a playlist). They need more than a video number and would show a dead player, so both are refused and offered as a link out. Neither appears in the samples.

After a match ends, a Twitch or Kick address is the channel, which is showing something else (finding 5). Only a YouTube address is a recording. So a finished match offers "Replay" inside the page for YouTube, and "Channel" as a link out for the others. The recording is of the whole broadcast, and PandaScore gives no time offset, so it can start before the match does.

## In-game details: what is free, and what is not

Collin asked on 2026-12-06 for details inside a match: for CS2 the map, the round score, and which side each team is on; for Dota 2 the draft, each player's hero, and Radiant or Dire. Not built. This is what was checked.

| What | Where it could come from | Free? | Checked? |
|---|---|---|---|
| Any of it from PandaScore | Their paid plans | **No.** The free plan gives a game's winner, length, and start time (finding 9). PandaScore does hold the rest: `detailed_stats` is true for 112 of 123 CS2 games and 28 of 29 Dota 2 games in our samples. Their plan reference puts CS2 game details in "Historical" and rounds in "Basic Live". The brief's research priced those from €400 and €1,000 a month per game. | Read from the samples and the plan reference. Prices not checked again. |
| Dota 2, finished games | OpenDota, `GET /api/proMatches` then `GET /api/matches/{match_id}` | **Yes.** No key. The answer's headers allow 60 calls a minute and 3,000 a day. | **Yes, 2 real calls.** A DreamLeague game from the same day (Froglings against Team Resilience, match 9124853730) came back with the whole draft in order (24 picks and bans, each with hero and team), each player's hero, Radiant or Dire, kills, deaths and assists, the kill score (39–24), and the length. |
| Dota 2, live games | Valve's Steam Web API, `GetLiveLeagueGames` | Free, but it needs a Steam key, which belongs to a Steam account. | **No.** Old examples show picks, bans, heroes, and the score for both sides. Whether it still answers that way is not confirmed. |
| CS2, live or finished | No free official source was found. HLTV has no API, and copying its pages is against its terms. GRID had a free tier for non-commercial projects ("Open Access"); **checked 2026-12-07: its page now lists only paid commercial plans** (see "Phase 7b checks"). A few small third-party services advertise free CS2 data; none is verified. | **Not found.** | Search only. |

Two things a build would need to solve:

- **Matching.** PandaScore's free data has no Valve match number on a game. A PandaScore game would be paired with an OpenDota match by the two team names and the start time. OpenDota groups games of one series (`series_id`), which helps.
- **Hero names and pictures.** OpenDota gives hero numbers. The names and pictures come from a second list (`/api/heroes`, or Valve's own files).

## Phase 6 checks: teams, players, events, standings, brackets

Checked on 2026-12-06 with real calls. These answer the two items that were still open: standings fields, and solo players.

### What each call gives

| Call | What came back | Kept for |
|---|---|---|
| `/teams/{id}` | The team with its current players (handle, real name, country, role, photo). | 1 h |
| `/players/{id}` | The player with `current_team` and the game. A solo player has no team. | 1 h |
| `/teams/{id}/matches?filter[status]=not_started,running,finished&sort=-begin_at&per_page=40` | Coming and played matches in one list, with the event and stage on each. Team Spirit: 1 coming and 39 played, of 950 in all. | 15 min |
| `/players/{id}/matches`, same filters | **Only matches that were played.** A player on a team has no coming matches of their own, so the page shows the team's next match. A solo player (SHIN, StarCraft II) has both. | 15 min |
| `/tournaments?filter[serie_id]={id}&sort=begin_at` | Every stage of one event, finished ones too, each with its teams and the lineups entered. DreamLeague Season 30: Group Stage and Playoffs. PGL Major Singapore: Stage 1, 2, 3 and Playoffs. | 15 min |
| `/tournaments/{id}/standings` | See below. | 5 min |
| `/tournaments/{id}/brackets` | See below. | 5 min |

### Standings (answers finding 12)

- **A stage with a table has a win-loss record.** Each row has `rank`, `wins`, `losses`, `game_wins`, `game_losses`. DreamLeague's Group Stage: 24 rows. The PGL Major's Stage 1 (Swiss): 16 rows.
- **A bracket stage does not.** Its rows have only `rank`, `team`, and `last_match`. The site shows the bracket there and no table.
- Ties share a rank: 1, 2, 2, 2, 5.
- There are no points, and nothing says which places go through. The table shows matches and games, won and lost.
- If the standings call answers 404, the site shows "no standings table yet", not an error. This was not seen in a real call.

### Brackets

- Each match has a `name` such as "Upper Bracket Quarterfinal 2: A vs B", and `previous_matches` with `winner` or `loser` links.
- Three shapes were seen, and each is a test:
  - **Double elimination** (DreamLeague Playoffs, 14 matches): names start "Upper Bracket", "Lower Bracket", or "Grand Final".
  - **Single elimination with a match for third place** (PGL Major Playoffs, 8 matches): "Quarterfinal 1" to "3rd place decider" and "Grand final".
  - **A group played as a small bracket** (Call of Duty, 5 matches): two opening matches with no name, then "Winners match", "Elimination match", "Decider match".
- The data does not say which round a match is in. The site works it out: a match's round is how many matches lead up to it.
- A match with no teams yet still has its links, so an empty slot can say "Winner of Semifinal 1".
- The stages of one event can disagree on details. DreamLeague's prize pool is only on its Playoffs stage, and the two stages name different regions. The event page takes the place from the first stage, the prize pool from the first stage that names one, and the highest tier. It counts each team once across all stages.

### A player's own match list can stop months back

Compared on 2026-12-06, each player's latest 40 matches with their team's:

| Player | Their own list ends | Their team's list ends | Team results missing from the player's list |
|---|---|---|---|
| donk (CS2, Spirit) | Dec 6 | Dec 6 | 0 of 39 |
| ZywOo (CS2, Vitality) | Dec 5 | Dec 5 | 0 of 39 |
| Yatoro (Dota 2, Team Spirit) | Dec 6 | Dec 6 | 7 of 39 |
| Faker (LoL, T1) | Dec 5 | Dec 5 | 5 of 40 |
| s1mple (CS2, BC.Game) | Nov 25 | Oct 30 | 3 of 40. His list is the newer one. |
| **broky (CS2, FaZe)** | **May 30** | Nov 26 | **39 of 40** |
| **aspas (Valorant, FUT)** | **Aug 31** | Oct 24 | **40 of 40** |

- Most lists are current. Some are not, and the data does not say why. A player's list seems to follow the lineups entered for each event (finding 6), not the team they are on now.
- **What the site does:** a player's page lists "the ones they played in", with the date on every row. The "Last 5" squares are left out when the latest result is over 60 days old, for teams and players alike. Old results are history, not form.
- **What it cannot do:** say whether a player will play in their team's next match.

### Recent meetings of two solo players

`/matches/past?filter[opponent_id]=A,B` takes player numbers too. SHIN and sOs: 100 rows of 368, one match with both. So one-on-one matches now get "Recent meetings" on the match page, the same way teams do.

### Liquipedia

The site links to Liquipedia's own search for the name, in that game's wiki: `https://liquipedia.net/<wiki>/index.php?search=<name>`. Nothing is read from Liquipedia. King of Glory and Wild Rift have no link, because their wiki names were not confirmed.

## Phase 7b checks: pairing PandaScore's Dota 2 games with OpenDota (2026-12-07)

`scripts/verify-details.mjs`, run three times: 2 PandaScore calls and up to 13 OpenDota calls a run, no key for OpenDota. The first run paired nothing, because of a slip in the script, not the data (see "PandaScore's newest-first list" below).

### The answer

**8 of 10 finished games paired, all 8 on both team names.** The 2 that did not pair are d-tier games (Esports Pro Circuit), from a league OpenDota does not list at all. Counted another way, every finished match of the last 3 days that OpenDota's list reaches back to: **s-tier, 36 of 36 paired** (all DreamLeague Season 30); **d-tier, 0 of 1**. In the first run, 10 d-tier games of EPL World Series Southeast Asia (November) found no OpenDota match at all within 30 minutes. No a-, b-, or c-tier Dota 2 match was played in those 3 days, so where OpenDota's cover stops between s and d is not known.

For the 8 paired games, OpenDota and PandaScore agree on the winner in all 8, and on the length in all 8 (once PandaScore had corrected two of its own; see below).

### The pairing rule

1. Take OpenDota's matches that began within 10 minutes of the PandaScore game. All 8 pairs began between 177 seconds before and 4 seconds after PandaScore's time. The script looked within 30 minutes; other matches of the same DreamLeague round began within seconds of each other, so time alone is not enough.
2. Of those, the one whose two team names match PandaScore's two sides, either way round (OpenDota names the Radiant and Dire teams, which swap between games). A name matches when, ignoring case, punctuation, and the words team, esports, gaming, and club, one contains the other. "Aurora" matched "Aurora Gaming".
   - **Added 2026-12-09:** failing that, a match where one team's name is exactly the same and no other name matches at all, if it is the only one. Found on the live site: DreamLeague's playoff 1w Team vs Xtreme Gaming showed no details, because PandaScore says "1w Team" and OpenDota "1win", and "1w" is too short to match by part (three letters at least, so "OG" does not match "Ogre Club"). A team plays one game at a time, so one exact name within 10 minutes is enough. A match with both names always wins over it. That day, 6 of 11 finished Dota 2 matches had details on the live site; with this, 7. The other 4 were d-tier leagues OpenDota does not list.
3. Check: OpenDota's winner must be PandaScore's winner. If not, show nothing. A wrong draft is worse than none.

OpenDota also numbers each series (`series_id`). The games of one PandaScore match share one number (4 matches checked: 3, 3, 2, and 2 games, all the same as PandaScore). Pairing one game finds the rest.

### What OpenDota gives for one game (`GET /matches/{match_id}`)

- **The draft:** `picks_bans`, 24 rows in order: 10 picks and 14 bans, each with the hero and the team (0 is Radiant, 1 is Dire). Captains Mode (`game_mode` 2) in all 8.
- **Each player:** `hero_id`, Radiant or Dire, kills, deaths, assists, and `name`, the pro name ("Yuma", "Fayde"). `personaname` is the Steam account name ("oooohoooyyyy"): do not show it. All 80 players had a pro name.
- **Each player's items at the end (checked 2026-12-09, shown since):** `item_0` to `item_5` (0 is an empty slot), `backpack_0` to `backpack_2`, `item_neutral`, and `item_neutral2` (the neutral's enhancement). The site shows the six slots and the neutral item. Names and pictures come from `GET /constants/items` (522 items, about 350 KB, keyed by inner name, each with its number, `dname`, and `img`), trimmed and kept a day. The pictures are in Valve's item folder, 88 × 64 and about 9 KB each; OpenDota adds `?t=…` (two items `?3`), which the site drops. Saved: `fixtures/opendota/items.json`, and the item fields in both saved games.
- **The kill score:** `radiant_score` and `dire_score` (27–27, 31–21, 14–39).
- **The teams:** `radiant_team` and `dire_team`, each with OpenDota's own team number, name, and tag.
- **Size:** 260 to 314 KB a game, mostly a minute-by-minute record we do not need. Our server must keep only the fields above (the saved samples are about 6 KB) and send the page less.
- All 8 had their replay read by OpenDota (`version` set). A match whose replay is not read yet still has the draft and heroes from Valve; this was not seen, so it is not confirmed.

### Heroes

`GET /constants/heroes`: 127 heroes, with the name and two pictures. All 54 heroes seen in the 8 games are in it. The pictures are on Valve's image host:

| Picture | Size | Weight |
|---|---|---|
| `img`, the wide portrait | 256 × 144 | 61 KB |
| `icon` | 32 × 32 | 5 KB |

Valve's host sends no cache rule and no rule against being shown on other sites. Twenty wide portraits for one game would weigh about 1.2 MB, too much to show at a small size. To decide in step 4: the 32px icon, or the portrait shrunk by our own server.

### Finding older games

OpenDota's pro list (`/proMatches`) gives 100 matches a page, newest first. That was 31 pro matches a day this week, so one page covers about 3 days. Older games can be found in a team's own list (`/teams/{team_id}/matches`: Team Nemesis has 306 matches, back to March 2025), with OpenDota's team number taken from a paired game or from its list of teams (`/teams`: 1,000 teams, 10 of the 12 PandaScore teams found by name or tag; the 2 not found are d-tier). A query route (`/explorer`, SQL by start time) also works; not planned.

### How soon OpenDota has a game

Three games that ended 46 to 127 minutes before the run were all there, with the replay read. Not measured more closely: how soon after the end a game first appears. The page must say "not ready yet" for a game that just ended.

### PandaScore's newest-first list

`/dota2/matches/past?sort=-end_at` with no range puts matches with no end time first: the first run got 40 stale d-tier rows from November (status finished, no start or end time). With `range[end_at]=<from>,<to>` it gives the latest finished matches. Use a range whenever sorting by a time that can be empty.

### PandaScore's game length can be wrong for a few minutes

Two games 3 read 66 and 56 minutes on PandaScore at 18:43 UTC; OpenDota said 48 and 39. Two minutes later PandaScore said 48 and 39. The pauses in those games were 0 and 1 minute, so it was not pauses. PandaScore seems to set a game's end late when the series ends, then correct it. The match page asks for a finished match only once, so a visitor who opens it in those minutes keeps the wrong length until a reload.

### Terms

- **Limits:** OpenDota's answers say 60 calls a minute and 3,000 a day without a key (`x-rate-limit-remaining-minute`, `x-rate-limit-remaining-day`). The limit is per caller: our server's calls for all visitors share it.
- **Terms of use, credit, caching, commercial use:** not found. The API page and the docs are drawn by script and could not be read as text. The site's language file has the page's wording with the numbers left out. The API's own description says only that a key raises the limits. The code is MIT; nothing says what licence covers the data. **The site will say "Dota 2 details: OpenDota" beside "Source: PandaScore".** Read the terms in a browser before going public.

### CS2 (GRID)

`grid.gg/open-access/` no longer describes a free tier. The page is now "Plans & Pricing" and says "Every plan on this page is commercial and custom-priced to the use case." The only free access it mentions is for professional LoL and Valorant teams. Its CS2 data covers the events in its rights deals (IEM, ESL Pro League, BLAST, CCT), live and past. **No free CS2 source is known.**

**Checked again 2026-12-08** (Collin asked about live CS2 round scores): `grid.gg/open-access/` and the old application form `grid.gg/open-access-application-form/` both redirect to "Plans & Pricing", whose plans are commercial ("rights holders, sportsbooks, prediction exchanges, and media"); the only free access it names is official Riot data. A comparison at `cs2-api.org/compare/` (dated 3 Oct 2026, run by one of the providers it ranks, so not neutral) states live round-by-round data for none of its seven providers, and lists: PandaScore live from about €1,000 a month; GRID custom-priced; Abios and Oddin.gg unpublished; odds-api.io from about $65 a month; Valve's Steam Web API free but without pro matches; its own "CS2 API" free at 500 requests a month with a 60-second delay, "for building and testing", paid from $19 a month. **Still no free, legitimate source of live CS2 round scores.** Liquipedia has each finished map's name and score, entered by hand, not live, but it refused us free API access on 2026-12-10.

## Live Dota 2 checks

`scripts/verify-live-dota.mjs` makes one call each to the live site's `/api/live`, OpenDota's `/live`, and Valve's `GetLiveLeagueGames` (Steam key), then compares them. **No pro match has been live during a run yet, so which source gives what for a live pro match is still unknown.**

| When (UTC) | Live on the site | OpenDota `/live` | Valve `GetLiveLeagueGames` | Evidence |
|---|---|---|---|---|
| 2026-12-10 03:20 (dry run) | none | 100 games, none with a league or a team name | 200: 10 live league games, most with both teams named, all 10 picks, 10 heroes on the scoreboard | `docs/evidence/live-dota/dry-run-2026-12-10-0320utc.txt` |
| 2026-12-11 01:51 | none | 100 games, none with a league or a team name | 200: 0 live league games | `docs/evidence/live-dota/data-check-2026-12-11-0151utc.txt` |

What is known so far: the Steam key works, and Valve's list holds league games with team names, the draft, and heroes. OpenDota's free list has shown no league game in either run.

## After Liquipedia's refusal: other sources (2026-12-10)

Collin asked for other ways to get CS2 match details, player photos, and Deadlock. Research only, nothing built. [V] means read on the official page, or a real call. [S] means a search snippet or a third party.

### CS2 match details

No free, official source covers tier 1. GRID is said to hold exclusive rights to official data from ESL FACEIT Group's events (IEM, ESL Pro League) since IEM Cologne 2025 [S: GRID's announcement, 30 Jul 2025]. The cheap services do not say where their data comes from.

| Source | What it gives | Cost | Terms and risk |
|---|---|---|---|
| Cito API (runs cs2-api.org) [V] | Finished: maps, map scores, who picked each map, player K/D/ADR/rating. Live: current map, score, round, side, on a 60-second delay. Tier 1 to 3. | Free: 500 calls a month, 200 a day, 30 days of history; "Build commercial products" not included. Starter $19 a month: 1 game, 10,000 calls, 60-second delay. | "You may display data obtained from our API in your applications." Paid plans need no credit. Data "compiled from third-party and publicly accessible sources": the upstream is not named, so it may come from HLTV. No company name or address; Illinois law; terms dated Nov 2026. |
| BALLDONTLIE CS API [V] | Finished only: veto, map scores, side per round, player stats, from 2023. No live data. | Match data needs the $39.99 a month plan. | The clearest terms: display allowed in free or paid apps, no credit. Source not named. |
| FACEIT Data API [V] | Finished matches played on FACEIT (ESEA and smaller events). No tier-1 LAN events. No live scores. | Key from FACEIT's App Studio; price and limits not stated. | No terms found. |
| GGScore [V] | Finished: maps, rounds, player stats. | Free 3 calls a day; $11.99 a month for 100 a day. | Source not named. |
| Steam `ICSGOTournaments_730` [S] | Majors' Pick'Em layout only. No maps or rounds. | Steam key. | Valve's own. Not useful here. |

Ruled out: GRID Open Access (free only for pro LoL and Valorant teams), HLTV and anything built on scraping it, bo3.gg (no documented API), Abios (now a sportsbook product), SportDevs (domain gone), odds services (odds, or scores only "where available", from £49 a month), ESL, BLAST, and PGL (no public API).

### Player photos: Wikidata and Wikimedia Commons

- **Coverage [V, real queries]:** 25 of 25 star players were found on Wikidata, and 20 of them (80%) have a photo. Missing: sh1ro, Yatoro, Nisha, aspas, Demon1. Across all professional gamers on Wikidata, about 1 in 5 has a photo.
- **Matching:** PandaScore gives no ID that Wikidata holds, so the key is handle plus game, confirmed by real name or country. Handles clash (NiKo matched two people), so matching should be done once, offline, and star players checked by hand.
- **Credit:** every photo needs one: author, licence (CC BY 2.0 to 4.0, two CC BY-SA), and a link to the file. Commons' API gives these for each file (`prop=imageinfo`, `extmetadata`).
- **Loading:** fetch a standard thumbnail size (e.g. 120px) once, on our server, with a User-Agent that names the site. Wikimedia allows loading its pictures directly in browsers but does not recommend it.
- **Quality:** faces are clear, but the photos are often old (mostly around 2020, some from 2014 and 2018).
- Other sources: Openverse had none of the missing players. FACEIT and Steam avatars are pictures the players choose, often not a face.

### Deadlock

- **Night Shift**, the weekly main series, publishes on SLMN.GG (`dlns.slmn.gg`) [V], which has no public API. Its streams are on `twitch.tv/deadlocknightshift` [V].
- **start.gg [V, one call with our key]:** Deadlock is game 81319. It had 4 tournaments in the 6 months to 2026-12-10, the biggest with 6 entrants, and none of them Night Shift.
- **Challonge** hosts some one-off events. Its free API allows 500 calls a month, and it is not clear whether it can read other organisers' brackets.
- **DTV API (`dtv.gg/en/developers`) [V]:** matches, scores, maps, and tournaments. Free key: 60 calls a minute, 10,000 a month, "side projects, testing". The request is reviewed, and you sign in with Steam. Its tournament data is "Liquipedia (CC BY-SA 3.0)", so it would bring back the data Liquipedia's API refused us, under a share-alike licence.
- **deadlock-api.com [V]:** public matchmaking games only. Nothing on tournaments.
- **Valve** publishes nothing for Deadlock esports.

### Cito CS2 check (2026-12-11)

`scripts/verify-cito.mjs` ran at 02:46 UTC. It used 4 of the free plan's 500 calls a month; Cito's counter said 497 left. Output: `docs/evidence/cito/check-2026-12-11-0246utc.txt`. Cito's answers sit in `fixtures/cito/`, which git ignores.

- **Finished matches.** 2 of the site's bigger CS2 matches finished from Dec 9 to Dec 11, both PGL Major quarterfinals. Cito has both, with the same series scores: G2 2–0 NIP and FUT 0–2 Natus Vincere.
  - The script paired only FUT vs Natus Vincere. It missed G2 vs NIP because PandaScore calls the team "NIP" and Cito "Ninjas in Pyjamas", with "NIP" only as its tag. A real build must also compare Cito's tags.
  - Cito lists Dec 11's first Major match as Vitality vs 1win. The site lists THE ONE vs Vitality. It may be one team under two names; not checked.
- **Maps (FUT vs Natus Vincere).** Ancient 10–13 and Dust2 11–13, both won by Natus Vincere. This agrees with PandaScore's game winners. Each map had its halves (for example 4–6 and 8–5), 10 player lines (kills, deaths, ADR, rating), and a veto of 7 steps.
- **Live.** The one CS2 match live on the site, LAG Gaming vs Voca (C-tier, ESL Challenger League NA), was in Cito's live list. It had the map (Nuke), the map score, the round, and which team was CT. Its state call gave 4–8, round 12, Voca on CT, and 10 players.
  - **Delay:** Cito's latest snapshot was about 80 seconds old (free plan: 60-second delay).
  - Cito's tracking says it polled this match 848 times in 45 minutes, about every 3 seconds.
- **Where the data comes from is still not said.** The `source` field reads only "cito" on matches and "live" on live data.

### CS2 maps on the site (2026-12-11)

Built from Cito's free plan for finished top-tier CS2 matches (plan in `PROGRESS.md`, OK'd by Collin). What the build found in Cito's answers:

- **The day list already holds each map** (name, score, halves, winner, who picked it), but not the players. So a match costs 2 calls: its day's list, then its maps (`/cs2/matches/{id}/maps`) for the player lines. One day's list was 37 rows and 359 KB; one match's maps 258 KB, mostly bomb events and weapon counts the site drops. Both are far under Vercel's 2 MB limit for a cached item; the site caches the trimmed answer anyway.
- **Map names:** the maps call says "Ancient" and "Dust2"; the veto says "ancient" and "dust2". The site writes both as the first.
- **A map the series did not need** is listed with status "map_not_played" and no score. It is left out.
- **Rating is Cito's own** ("cito_rating_1"), not HLTV's. The site labels the column "Rating", with "Cito's own rating" on hover.
- **Pairing rule** (`lib/cito/normalize.ts`): start times within 3 hours (PandaScore's is the real start, Cito's the planned one: 12:24 and 12:00 for FUT vs Natus Vincere); both teams match by name or Cito's tag, one way round and not the other; no second Cito match qualifies. Then Cito's map winners must give PandaScore's series score, and a map whose winner is not PandaScore's winner of that game is left out. The series score is checked on the maps, not the day list, because the list may be up to 2 hours old.
- **Checked on a local build** (`docs/evidence/cs2-maps/route-check.txt`): both Major quarterfinals paired, G2 vs NIP by the tag. FUT vs Natus Vincere: Ancient 10–13 and Dust2 11–13, as PandaScore says. G2 vs NIP: Nuke 13–10 and Anubis 13–9. 3 Cito calls the first time (493 left), none when asked again, and none after the server restarted (`route-check-after-restart.txt`): the shared cache held.

## Not yet verified

| Item | Check in |
|---|---|
| A bracket with byes, and one with more than 16 teams | When one is on. The layout rules have tests for odd shapes, but no real sample. |
| Standings of a round-robin league with points (LoL leagues) | Phase 7. No sample was on today. |

## Licensing reminder

`fixtures/pandascore/` holds raw API responses. PandaScore's terms bar passing raw data to third parties. Keep the repository private while these files are in it.

Cito's answers are never in the repository: `fixtures/cito/` is git-ignored, and the tests use made-up answers in Cito's shape. Cito's terms forbid passing its data on "as a data feed or API".

`fixtures/opendota/` holds OpenDota answers, trimmed to the fields the site reads. Their terms were not found (see "Phase 7b checks"). Hero pictures are Valve's. Both need a look before going public.
