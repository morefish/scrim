# Esports Tracker — Brief

Status: APPROVED 2026-12-05 | Amended after Phase 0 on 2026-12-06 | Amended 2026-12-06: website first, not phone first (see section 8) | Look approved 2026-12-06 (section 1) | Amended in Phase 2 on 2026-12-06 (server cache, schedule by day; see section 8) | Amended in Phase 3 on 2026-12-06 (what the home page shows; see section 8) | Amended in Phase 4 on 2026-12-06 (following, search, stream links; see section 8) | Date: 2026-12-05

Working title: `esports-tracker`. Name is an open question (see 8).

---

## 1. Restatement

A website, built for a desktop browser first and responsive down to phones, that answers one question fast: **"what's happening in esports right now, and how are my teams doing?"**
It shows live, recent, and upcoming matches across nine esports in one timeline (about 15 until Phase 9b).
The user's favorite teams, players, and tournaments sit at the top, and their games come first.
Every match has a Watch button to the official stream, and the match page embeds it where allowed.
Team, player, and tournament pages are short and factual: roster, results, form, bracket.
It is for Collin and friends first. It may go public later, so nothing in the build should block that.
It is **not** a wiki. It does not try to match Liquipedia's depth. It beats Liquipedia on speed, focus, and moving between games.

### Product principles (the creative brief)

These come from what makes Apple Sports work, adapted to esports.

1. **Score in one second.** Opening the app shows scores. No splash, no feed, no menu first.
2. **Favorites first.** A favorite's live match is the featured card. "Your teams" tops the side column on desktop and comes right after Live now on phones. *(Reworded 2026-12-06 to match the approved layout. Since 2026-12-16 Your teams is off the home page for now; followed teams still come first everywhere.)*
3. **One schedule, all games.** One day at a time, mixed across games, grouped by event. Game tabs narrow it. No per-game silos. *(Reworded 2026-12-06.)*
4. **Two taps to anything.** Home → match. Home → team. Never a "transition page."
5. **Always a way to watch.** A live match without a Watch button is a bug.
6. **Quiet.** No ads, no betting, no news feed, no prose. Numbers, names, logos, times.
7. **Spoiler-safe.** One toggle hides every score and result, for people watching the VOD later.

### Look and feel (approved by Collin, 2026-12-06)

The reference build is `mockups/index.html`. Where this text and the mockup disagree, the mockup wins.

**Idea.** A quiet, neutral page. The only strong color comes from the teams. Scores are the largest thing on any card.

**Color**

| Token | Dark (default) | Light | Used for |
|---|---|---|---|
| Page | `#0B0C10` | `#EDEFF3` | Background |
| Surface | `#14161C` | `#FFFFFF` | Cards |
| Raised | `#272B35` | `#E3E6ED` | Selected day, initials tiles, switches |
| Line | white at 7.5% | near-black at 8.5% | Card borders, row dividers |
| Text | `#F3F4F7` | `#0D0F15` | Names and scores. Also the fill of the main button |
| Text 2 | `#A6ABB8` | `#4E5463` | Secondary text |
| Text 3 | `#6C7281` | `#858B9A` | Meta, labels, the losing side |
| Live | `#FF4259` | `#E01E3C` | Live dot and label only |
| Favorite | `#FFC83D` | `#DE9F00` | Star only |

- No brand accent color. The main button is text-colored: white on dark, black on light.
- No per-game colors. Games are named in text.
- Team color is sampled from each logo. It is a soft glow on live cards, the match header, and the stream panel (36% strength on dark, 26% on light). List rows never get it.

**Type**

One family, Archivo (variable), in three widths. No monospace. No all-caps except the LIVE label.

| Role | Width | Weight | Size |
|---|---|---|---|
| Scores | Expanded, 120–125% | 800 | 136px match header, 116px featured card, 30px live card, 19px rows |
| Section titles | 112–115% | 750–780 | 24px sections, 18px card titles |
| Team names | Normal | 620–680 | 21–26px on big cards, 15–16.5px in lists |
| Body and meta | Normal | 400–600 | 15px body, 13–13.5px meta |

**Layout**

- Max width 1296px. Header: wordmark, search. (The theme switch went on 2026-12-16: the site is dark only. The Hide scores switch is off since Phase 9b.)
- Game tabs sit under the header and stay pinned while scrolling. Games with live matches show a red dot and a count. This is how you move between esports.
- Home has two columns. Main column: Live now, then Schedule. Side column (380px, stays in view): Events. (Your teams, then Big events, until 2026-12-16.)
- Under 1120px wide it becomes one column, in this order: Live now, Schedule, Events.
- Under 720px wide it is the phone layout. Search becomes an icon. Schedule rows stack the two teams.

**Components**

- **Featured live card.** Teams face each other. Logos 108px, score in the middle, a pill per game, Watch button. Team-color glow and faint oversized logos behind. A favorite's live match is featured first.
- **Live card.** Two stacked team rows with scores, for the other top-tier live matches.
- **Also live.** A compact list of lower-tier live matches.
- **Schedule.** Day buttons (yesterday to three days ahead). Every tier is listed: there was a "Lower tiers" switch until 2026-12-08, when Collin asked for one list with the bigger events higher. One card per event. A row reads: status or time, team, score, team, meta. Winner bold, loser dimmed. Long events show six rows and a "Show all" button.
- **Your teams.** One row per followed team: live score, next start time, or last result. (Off the home page since 2026-12-16, its code kept.)
- **Events** (was Big events, 2026-12-16). Three tabs: Ongoing, Upcoming, Finished. A row: the game's tile, the organiser's logo and name, and one short line (the stage or the live count, the start date, or the end date).
- **Match page.** Wide header: logos 128px, score or start time, Follow buttons. Left: stream panel, then a Games table. Right: Lineups, then more matches from the same stage.
- **Cards.** 20–26px corners, 1px border, no shadows.
- **Logos.** Dark one-color logos are flipped to white on dark backgrounds. A team with no logo gets an initials tile. An undecided team gets a dashed circle.
- **Hide scores.** Big scores become thin dashes. List rows show "vs".
- **Motion.** The live dot pulses and team color fades in. Nothing else moves. Reduced-motion settings are respected.

### Features in scope

| Area | What it does |
|---|---|
| Home dashboard | Live now, Events, and the day's schedule (Your teams is off for now, 2026-12-16) |
| Schedule | Day buttons. Local time zone. Game tabs. Every tier, bigger events higher |
| Live updates | Status and series score refresh without reload (see risk R1) |
| Favorites | One-tap star on teams, games, players, tournaments. Stored on the device |
| Trending (shown as "Big events") | Running tournaments ranked by tier, live status, and how many favorites are in them. The exact rule is in section 8, "Changes during Phase 7" |
| Match page | Series score, per-game results, lineups, head-to-head, stream embed, Watch button |
| Team page | Logo, roster, last 10 results, form (W/L), upcoming matches, current tournaments |
| Player page | Handle, name, nationality, role, team, photo, team's recent matches |
| Tournament page | Bracket or standings, schedule, teams, prize pool, tier |
| Search | Find any team, player, or tournament |
| Spoiler-free mode (the "Hide scores" switch) | Hides scores and results everywhere |
| ~~Light and dark theme~~ | Dark only since 2026-12-16 (Collin: "This is just going to be a dark mode site") |
| Deep-history link | "Full history on Liquipedia ↗" on team and player pages |

Ideas added beyond the request: spoiler-free mode, trending ranking, head-to-head, team form, the Liquipedia link-out, local time zones.

---

## 2. Done-when

The project is done when all of these are true and shown with evidence.

1. Home shows today's matches from every covered game in one schedule. Live matches lead the page. A favorite's live match is the featured card. Your teams is visible without scrolling on a desktop screen.
2. A live match's status and series score change on screen with no reload, within 60 seconds of the data source changing. *(R1 confirmed. The source itself trails the stream by roughly one to five minutes.)*
3. Starring a team, game, player, or tournament takes one tap and survives a reload. Starred items reorder the home screen.
4. Every match with a known stream has a Watch button. The match page plays the Twitch or YouTube stream inline when an embed exists.
5. Team page shows logo, roster, last 10 results, form, and upcoming matches.
6. Player page shows handle, name, nationality, role, team, and photo where the source has them.
7. Tournament page shows a bracket or standings table, plus schedule and teams.
8. Trending shows running tournaments, ordered by a written, testable rule.
9. Spoiler-free toggle hides every score and result on every page.
10. Built for desktop widths (1280px and up) first. Still usable at 360px wide. Lighthouse performance ≥ 90 on the home page.
11. Stays under 1,000 PandaScore requests per hour with 20 people using it. Shown by a request counter in the server log.
12. The API key is not in the client bundle. Shown by searching the build output.
13. "Source: PandaScore" is visible in the app.
14. Friends can open a URL in a desktop or phone browser and use it.

**"That's not it" signals:**
- It takes more than two taps to see a favorite team's score.
- Any page reads like a wiki article.
- Games feel like separate sites.
- The home screen needs scrolling before a score appears.
- Ads, odds, or news show up.

---

## 3. Non-goals

Not building these. Each is a deliberate cut.

- **Native iPhone or Android apps.** Website only. An installable (home-screen) version moved to Later on 2026-12-06.
- **Accounts and login.** Favorites live on the device in v1.
- **Advanced stats** (per-map, per-player, K/D, economy, drafts). The data costs about €400 per game per month. *(Amended 2026-12-07, Phase 7b: one exception. A finished Dota 2 game shows its draft, each player's hero, the sides, and the kill score, from OpenDota at no cost. Amended again 2026-12-09 (Collin: "can we add their items too"): and each player's six items and neutral item at the end of the game. Amended again 2026-12-11 (Collin: "How about we just use this data for the tier 1 matches for now"): a finished top-tier CS2 match shows each map's name, rounds, and halves, each player's kills, deaths, ADR, and Cito's rating, and the map veto, from Cito's free plan. Everything else here stays cut.)*
- **Career history and transfer timelines.** That is Liquipedia's data. We link out instead.
- **News, articles, editorial.**
- **Betting odds, predictions, pick'em.**
- **Comments, chat, social features.**
- **Wiki editing or user-submitted data.**
- **Fighting games and battle royales** (Street Fighter, Tekken, Smash, Apex, Fortnite). Different data source and layout. Parked under "Later."
- **Push notifications in v1.** They need a database and a scheduler. Parked under "Later."
- **Scraping** Liquipedia, HLTV, VLR.gg, or any site. Against their terms and fragile.
- **Monetization.** Nothing ad- or payment-related gets built now.

---

## 4. Prior art

### What I searched

Esports data APIs, existing multi-game trackers, open-source tracker repos, Liquipedia's API terms, Twitch embed rules.

### Data sources

| Source | Verdict | Why |
|---|---|---|
| **PandaScore, free "Fixtures" plan** | **Use as the backbone** | €0. 1,000 requests/hour. ~15 titles in one data shape. Schedules, results, brackets, standings, rosters, basic team and player info. |
| Liquipedia (LPDB API) | Do not use | Free access is only for open-source, non-commercial sites that don't "duplicate Liquipedia features." Paid self-serve plans are paused. Scraping HTML is banned. **Refused our free-access request on 2026-12-10** ("replicate core features of Liquipedia"). |
| PandaScore paid plans | Not now | Historical stats from €400/game/month. Live feeds from €1,000/game/month. |
| GRID Open Access | No | Was a free non-commercial tier. Checked 2026-12-07: the page now lists only paid commercial plans. |
| OpenDota | **Used from Phase 7b** | Free, no key, 60 calls/min and 3,000/day. Dota 2 only. Finished pro games only, s-tier confirmed, d-tier not listed. Paired with PandaScore by start time and team names (`docs/DATA-NOTES.md`, "Phase 7b checks"). |
| Cito API (cs2-api.org) | **Used from 2026-12-11, free plan, top-tier CS2 only** | 500 calls a month, 200 a day, 10 a minute. Maps, rounds, halves, player stats, and the veto of finished CS2 matches; live map and round too (not used: the free plan cannot afford it). Paired with PandaScore by team names or short names and the start time; the maps must give PandaScore's series score (`docs/DATA-NOTES.md`, "Cito CS2 check"). **It does not name where its data comes from**, and it names no company. |
| start.gg | Possible later | Free with a token. Fighting-game brackets. |
| vlrggapi, lolesports (unofficial) | Avoid | Scrapers and undocumented endpoints. They break without notice. |
| Abios | No | No public pricing or free tier found. |

### Existing products

| Product | What it is | Why it doesn't close the gap |
|---|---|---|
| Strafe | Web + app, 10 games, cross-game calendar | Web nav is dominated by betting and casino content. App has ads and coin purchases. |
| Escore | App, ~28 games, clean, favorites, brackets | Phone app only. No web dashboard. Very new (7 ratings). |
| Liquipedia app | App, ~15 games, spoiler-free mode | Reviews: "Wasted spaces, useless transition pages," ads, events missing vs. the site. |
| Liquipedia site | Deepest data anywhere | One wiki per game. No cross-game "today" view. |
| Juked | Was the closest match to this idea | Shut down November 2022 when funding fell through. |
| theScore esports | Scores + content | Most staff laid off November 2025. |
| bo3.gg | CS2/Valorant/Dota stats site | Could not load it (blocked automated access). Not assessed. |

### Open-source starting points

None fit. The closest is `roninii/esportacus` (Vue + PandaScore favorites tracker), which is small and not Next.js. The `awesome-esports` lists are useful for per-game libraries later.

### Recommendation

**Build the app. Do not build the data.** Use PandaScore's free plan behind a thin adapter, so the source can be swapped or supplemented later without touching the UI.

Lesson from Juked and theScore: this category does not fund itself easily. Keep running costs at zero.

---

## 5. Reference set

Collin's reference is Apple Sports. It is the primary bar. The rest support it.

| Reference | The specific thing to take |
|---|---|
| **Apple Sports** (primary) | Opens straight to scores. Favorites decide the order. Yesterday/Today/Upcoming tabs. One tap from a score to watching it. Nothing on screen that isn't a score, a name, or a time. |
| **Strafe web calendar** | A single match list mixing all games, with the game shown as a small icon on each row rather than a section header. |
| **Liquipedia app** | Spoiler-free mode. Also the anti-pattern: screens that exist only to lead to other screens. |
| **Escore** | Bracket rendering for every format (single/double elimination, round robin, Swiss, GSL groups) and a follow system covering teams, players, and tournaments. |
| **VLR.gg / HLTV match pages** | Density. Lineups, map scores, and head-to-head on one screen with no tabs. *(From memory, not re-checked this session.)* |

Collin: if you have other references, add them here. Yours outrank mine.

---

## 6. Stack and tools

Toolchain found on this machine: Node 24.15, npm 11.12, git 2.54. Nothing new needs a system install.

### Proposed stack

| Piece | Choice | One-line why |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | Server routes hide the API key and cache responses. One project for UI and API. |
| Styling | Tailwind CSS v4 and shadcn/ui (on Base UI), since Phase 11 | Plain CSS until 2026-12-16 (Collin's choice on 2026-12-06). Collin chose the move after a look at Base UI, shadcn/ui and Aceternity ("leaning more towards C"). The old styles stay, in a CSS layer of their own, while the pages are rebuilt. |
| Client data | TanStack Query | Polling, caching, and background refresh are built in. |
| Server cache | A small in-memory cache in our own server code (`lib/cache.ts`) | All users share one cached copy, so user count doesn't multiply API calls. No database needed. Replaced the Next.js fetch cache in Phase 2 after testing (see section 8). |
| Favorites storage | Browser localStorage | No accounts in v1. |
| Brackets | Our own layout, in plain CSS. No package. | Decided in Phase 6. `brackets-viewer.js` was the candidate. It wants the data in its own shape and brings its own look, and the bracket came to about 80 lines of rules and 30 of CSS. See "Changes during Phase 6". |
| Stream embeds | Official Twitch and YouTube iframes | Twitch requires HTTPS and a `parent=<our domain>` parameter. |
| Tests | Vitest | Unit tests on the data normalizers, using saved real API responses. |
| Hosting | Vercel Hobby (free) | Zero config for Next.js. Hobby tier is non-commercial only (see A7). |

Every package gets proposed with a one-line why before it is installed. Nothing is installed without Collin's OK.

### Request budget (1,000/hour limit)

| Call | Refresh | Requests/hour |
|---|---|---|
| Running matches | 30 s | ~120 |
| Matches for one day, near today | 1 min | ~60 per day. A visitor's local day can touch two days of data, so ~120. |
| Matches for one day, further away | 5 min | ~12 per day someone is looking at |
| Events under way (running series) | 15 min | ~4 |
| Events coming up (for search) | 1 hour | 1, only when someone searches |
| Search (Phase 4) | Each search kept 24 h | 2–4 per new search |
| Next and last matches of followed teams (Phase 4) | 15 min | 8 per distinct set of followed teams |
| A match page (Phase 5) | The match itself: 1 min on the server, and the page asks every 10 min until it is played. A live match comes from the running list and costs nothing. Other matches of the stage: 10 min. Lineups and recent meetings: 1 h. | 3 to open a live match, 4 for any other (up to 2 more when the stage has over 100 matches). After that, per match page someone keeps open: about 8 an hour while live, about 14 before it starts, 0 once it is over. |
| A team page (Phase 6) | The team: 1 h. Its matches: 15 min. The page asks every 10 min. | 2 to open. Up to 5 an hour while someone keeps it open. |
| A player page (Phase 6) | The player and their team: 1 h. Their matches and the team's: 15 min. | 4 to open for a player on a team, 2 for a solo player. Up to 10 an hour while open. |
| Dota 2 game details (Phase 7b), from OpenDota, not PandaScore | OpenDota's latest pro games: 5 min. A game: 1 day. Heroes, items (since 2026-12-09), and the list of teams: 1 day. One team's games: 1 hour. The page asks every 5 min while a game is still missing, for 3 hours after the match. | 0 PandaScore calls. OpenDota, from its own allowance of 3,000 a day: about 5 to open a three-game match, 0 to open it again the same day. |
| CS2 maps of a finished top-tier match (2026-12-11), from Cito, not PandaScore | In Next's shared cache (on Vercel: shared by every server instance, kept through deploys). The day's list of Cito's matches: 2 hours while the day is recent, 30 days after. A match's maps: 30 days; not kept while a played map misses its score or players, until 6 hours after the end (then 30 minutes in memory between tries). | 0 PandaScore calls. Cito, from 500 a month: 2 to open a match the first time, 0 after, for every visitor. About 160 a month in a busy month. A guard stops at 8 a minute, 60 a day, and when Cito says fewer than 50 are left. |
| An event page (Phase 6) | Its stages: 15 min. The open stage's standings or bracket: 5 min. Its matches: 10 min. A stage that ended over a day ago is loaded once. A stage that has not started is loaded again every 30 min. | 2 to open on a bracket stage, 3 on a table stage (up to 2 more when the stage has over 100 matches). Up to 22 an hour while a stage that is still being played stays open. |

Expected total: about 250–350/hour while people are using the site, and zero when nobody is. Headroom is large.
Updated in Phase 2: the schedule asks for whole days by date, not for pages of the upcoming and past lists.
Updated in Phase 4: search and followed teams are optional calls. They may use at most 300 calls an hour between them, and they stop once 800 of the 1,000 are used. Scores are never held back. The followed-teams cost grows with the number of visitors who follow different sets of teams. That is fine for friends. Before going public, cache per team instead of per set.
Updated in Phase 5: match pages are optional calls too, and share the same 300 an hour. Twenty people each keeping a different match page open, none of them live yet, would use about 280 an hour. Opening about 75 different matches that are not live, within one hour, uses it up too. Both are close to the cap. When the cap is reached, match pages pause for up to an hour and scores carry on. Before going public: a limit per visitor.
Updated in Phase 6: team, player, and event pages are optional calls too, and share the same 300 an hour. A visitor who opens page after page of different teams uses 2 calls each, so about 150 different teams in an hour reach the cap. Then these pages, match pages, and search pause for up to an hour. Scores carry on. A number no team or player has costs 1 call, and that answer is kept as long as a good one. Fine for friends. The limit per visitor that Phase 5 asked for before going public covers this too.

### Skills, MCP servers, and agents

| Tool | When |
|---|---|
| `frontend-design` skill | Phase 1 visual directions, and every UI phase. |
| `scripts/browser-check.mjs` (since Phase 3) | After each UI phase: starts the built site, opens it in a hidden Edge window, takes screenshots at desktop width and at 360px, tests auto-refresh, and reads console errors. This is the "evidence" step. It needs no installs. `claude-in-chrome` stays as the fallback. |
| Open Design MCP (enabled 2026-12-06) | An independent design review before the UI gates (Phases 3 and 7). First drafts of pages that have no mockup yet (team, player, event) in Phase 6, starting from the approved mockup so they match. Not for pages already approved. Each run takes 5–30 minutes. |
| `code-review` / `simplify` skills | Before each phase gate. |
| `security-review` skill | Before deploy (API key handling, embed parameters). |
| `dataviz` skill | Only if form sparklines or stat charts are added. |
| `web-fetch` agent | Reading API docs when a field or limit is unclear. |
| `Explore` agent | Later, once the codebase is big enough to need sweeps. |
| Image generation MCP (ideogram / gpt-image) | App icon, if wanted. Optional. |

### Secrets

Collin creates the PandaScore key and puts it in `.env.local`. I never read that file. I provide `.env.example` with the variable name only.

---

## 7. Assumptions

Calls I made without asking. Correct any of these cheaply now.

| # | Assumption | Cost if wrong |
|---|---|---|
| A1 | No accounts. Favorites stay on one device and don't sync. | Medium. Adding sync later means a database and auth. |
| A2 | No push notifications in v1. | Low. It's an add-on phase. |
| A3 | No betting odds, ever, in this version. | Low. |
| A4 | Dark by default, with a light theme switch. Changed 2026-12-06 with the approved mockup. | Low. |
| A5 | English only. | Low. |
| A6 | "Bio and history" means: basic facts plus match history we compute from results, with a link to Liquipedia for the rest. | **High if Collin expected Liquipedia-depth pages.** That data is not legally available at $0. Accepted with the brief, 2026-12-05. |
| A7 | Hosting on Vercel's free tier is fine while this is personal. It must move (or upgrade) before any revenue. | Low. A few hours. |
| A8 | "Me and friends" means under ~20 people. | Low. The cache design holds well past that. |
| A9 | The adapter layer is the only "public later" preparation. No other future-proofing gets built. | Low. |
| A10 | Counter-Strike coverage is CS2 (PandaScore still names its endpoints `/csgo/`). | Low. |
| A11 | Polling every 30–60 s is "live" enough. No play-by-play. | Medium. True live costs €1,000/game/month. |
| A12 | Friends reach it by a shared URL with no password. | Low. |

---

## 8. Open questions

### Answered by the Phase 0 data spike (2026-12-06) — see `docs/DATA-NOTES.md`

| # | Question | Answer |
|---|---|---|
| R1 | Series score while a match is running? | **Yes.** Updates trail the stream by roughly one to five minutes. |
| R2 | Stream and embed URLs on matches? | **Yes.** Twitch, Kick, YouTube. Under half are flagged official. |
| R3 | LoL, CS2, Dota 2, Valorant on the free plan? | **Yes.** |
| R4 | Player fields on free? | Handle, name, nationality, age, birthday, photo. Role is patchy. No career history. |
| R5 | Tournament tier? | **Yes.** `s` to `d`, on every match. |
| R6 | Final results on free? | **Yes.** |
| R7 | Rate limit? | **1,000/hour confirmed.** |

### Changes to this brief from Phase 0

- **"Tournament" means the whole event.** PandaScore splits an event into stages (Group A, Playoffs). Trending and the tournament page work at the event level, with stages inside.
- **The timeline is tier-sorted.** About 60% of matches are low tier. Home shows the top three tiers by default, plus anything involving a favorite.
- **Kick is a third stream host** (19% of streams). Embedding it is to be checked in Phase 5. Fallback is a link out.
- **Only official streams feed the Watch button.** English first, other languages one tap away.
- **Finished matches:** YouTube links are labelled "Replay." Twitch and Kick links are labelled "Channel."
- **Match lineups come from the event roster.** Team rosters are oversized and don't mark starters.
- **Per-game detail is winner and duration only.** No map names or round scores on the free plan.
- **Prize pool is shown when present,** which is under a third of the time. It is not used for ranking.
- **Teams without a logo** (about 10%) get an initials tile.

### Changes after the Phase 1 review (2026-12-06)

Collin rejected the first mockups and changed the platform decision.

- **Website first.** Design for a desktop browser. It must still adapt to phones. This replaces "phone-first" from intake.
- **Installable app is out of v1.** It was a phone-first feature. Moved to Later.
- **Mockup round 1 is retired.** Three phone-framed directions (Scorebug, Ledger, Now line). Collin's verdict: the UI did not look good.
- **Mockup round 2 is approved.** One direction, shown as a real page at `mockups/index.html`. Collin, 2026-12-06: "This looks a lot better, yes." Its colors, type, and layout are in section 1.
- **Light theme switch is kept.** Collin saw it in round 2 and did not object. Assumption A4 is updated. Cheap to remove if he changes his mind.
- **Home order changed.** Live now leads, with a favorite's live match featured. Your teams moved to the side column. Principle 2 and done-when #1 are reworded to match.
- **The schedule is one day at a time** with day buttons, not Yesterday / Today / Upcoming tabs. Principle 3 is reworded to match.
- **Per-game accent colors are dropped.** Games are named in text.

### Changes during Phase 2 (2026-12-06)

- **Plain CSS, not Tailwind.** Collin's choice. The stack table is updated.
- **The server cache is our own, not the Next.js fetch cache.** A test against the real API showed two problems with the Next.js cache. After a quiet spell the first visitor was handed old scores. And six visitors arriving together caused about twelve PandaScore calls, not two. The replacement is about 20 lines in `lib/cache.ts`. It never hands out an expired answer, and six visitors together cause two calls (measured).
- **Risk carried to Phase 8.** That cache lives in the server's memory. A host that runs several copies of the server gives each copy its own cache. Count the PandaScore calls per hour after deploying. Add a shared cache only if the count is too high.
- **The schedule asks for whole days by date.** PandaScore accepts a date range on `/matches`. One call returned all 72 matches of a day. This replaces paging through the upcoming and past lists. The request budget table is updated.
- **Tier cannot be filtered on PandaScore's side for matches.** The call is rejected. We filter by tier in our own code. Tier filtering does work for tournaments.
- **Team match history works.** `/teams/{id}/matches` returns a team's past and coming matches. "Last 10 results" is covered.
- **"Tournament" is called Event in our code**, with Stages inside. This follows the Phase 0 finding that PandaScore's "tournament" is one stage of an event.
- **Versions installed:** Next.js 16.5, React 19.3, TypeScript 7, Vitest 5. Also React's browser package and three type-definition packages, which the four named packages need.

### Changes during Phase 3 (2026-12-06)

Built earlier than planned:

- **A basic Big events list.** The approved layout has two columns, and this list is the second one. It shows events in tier s, a, or b that are under way, best tier first. The real ranking rule (favorites, live status) is still Phase 7.
- **The light and dark switch.** It was in the approved mockup's header and cost little.

Different from the mockup:

- **Big events says "On now", not "This week".** The list holds events that are under way. It does not hold events that start later in the week.
- **The Watch button opens the official stream in a new tab.** The mockup has two buttons (match page, stream). The match page is Phase 5. The second button comes back then.
- **Rows and cards are not links yet**, so they have no hover highlight. Both arrive with the match page in Phase 5.
- **The header has no search box and no Hide scores switch yet.** Search is Phase 4. Hide scores is Phase 7.
- **No "Your teams" panel yet.** Phase 4.

Rules decided while building:

- **Canceled and postponed matches are hidden** from the schedule.
- **Matches with no team known yet are counted, not listed.** Each event shows one line, such as "4 more matches, teams to be decided".
- **An event with more than 7 matches in a day is shortened** to its unfinished matches and its last few results, with a "Show all" button.
- **The chosen game and day are not kept in the page address.** A reload goes back to All games and today. Revisit in Phase 5, when people start leaving the page and coming back.
- **The schedule's day is the visitor's local day.** The page asks our server for that exact range.

Technical choices:

- **TanStack Query installed** (5.108), approved by Collin. Live matches refresh every 30 seconds. The day's schedule refreshes every 60 seconds near today and every 5 minutes further out.
- **Big events reads PandaScore's list of running series**, not its list of running tournaments. The tournaments list dropped the CS2 Major on a rest day between two stages. The series list keeps it and says when the next stage starts. It carries no teams, so the list shows no team count. See `docs/DATA-NOTES.md`.
- **Logo colors are still read in the browser**, as in the mockup. No image library was needed. Logos load as PandaScore's 200-pixel copies (about 8 KB each, not 24 KB), falling back to the full size, then to initials.
- **The font (Archivo) is served by our own site**, using the font loader built into Next.js. Nothing loads from Google when a page is viewed.
- **A browser check script** (`scripts/browser-check.mjs`) is the evidence step for UI phases. It needs no installs.
- **The schedule's data route takes one day at a time, from 3 days ago to 4 days ahead.** That is everything the day buttons can ask for. A wider window would let one visitor or crawler use up the PandaScore hourly allowance for everyone. Widen it only together with longer caching for past days.
- **An independent code review ran before the gate.** Five of its six findings are fixed. The sixth is in `PROGRESS.md` under Phase 5: a match that just ended can say "Live" in the schedule for up to about 2 minutes.

Not done:

- **The Open Design review planned before this gate did not run.** The Open Design server failed to connect in the session. Run it before Phase 4 starts, or fold it into the Phase 7 review.

### Changes during Phase 4 (2026-12-06)

Asked for by Collin:

- **Links to every site a match is streamed on.** This replaces the Phase 0 rule "only official streams feed the Watch button". The main Watch button is still the stream PandaScore marks official. Next to it are buttons for the same language on other sites (for example YouTube beside Twitch), one per site. PandaScore marks one stream per match as official and does not say which of the others are official too, so only that one is labelled "Official stream". See `docs/DATA-NOTES.md`.
- **Streams in other languages: later.** They are already in the data for each match. They go on the match page in Phase 5, as a list by site and language. A "my language first" setting is not scheduled.
- **Q4 answered:** Collin mainly watches Dota 2 and CS2. They are the test favorites and the examples.

How following works:

- **Teams, players, events, and games can be followed.** The list is kept in the visitor's own browser. There are no accounts. Nothing about it is sent to our server except the team numbers, to ask for those teams' matches. It does not move between devices.
- **Where to follow:** a star beside each team on the featured card; a star on each event in the schedule and in Big events; a Follow button on every search result; and the Your teams panel, which suggests teams playing today and lists the games.
- **A followed team's live match is the featured card**, whatever the size of its event. A small match that would sit under "Also live" moves to the top.
- **Your games come first everywhere.** *(Changed 2026-12-06 after Collin's Phase 4 review. Collin asked that other games, for example Call of Duty, sit lower for someone who watches Dota 2 and CS2, and fill in only when nothing is on.)*
  - A game is yours when you picked it, or when you follow a team, a player, or an event in it. Picking it by hand is still the only thing that switches its button on.
  - The order everywhere is: what you follow, then your games, then the rest. This holds for the game tabs, the live cards, "Also live", the schedule, Big events, and the suggested teams.
  - **The schedule** shows a followed team's match even with Lower tiers off (the switch went on 2026-12-08; every tier is listed now). Within each of the three levels, events with a live match come first, then bigger events. Before this change a live event in any game came before your games.
  - **The featured card** goes to your games whenever one of them has a match on, even a small one. Only that one small match moves up. The other small matches stay in "Also live", because CS2 has small cups running most of the day and a card for each would bury the page. When your games have nothing on, another game fills the featured card.
  - Nothing is hidden. Smaller matches in your games still need the Lower tiers switch to show in the schedule. (Until 2026-12-08: the switch is gone, and the schedule lists every tier.)
- **Big events** shows a followed event at the top, even a small one.
- **Your teams** shows one line per team or player: the live match, else the next match, else the last result. A followed player shows their team's match. The panel tops the side column on desktop and sits between Live now and the schedule on phones.
- **First visit:** on desktop the panel offers six games and four teams playing today. On phones it is one sentence and a button, so the schedule is not pushed down.
- **A followed live match appears in up to three places** (featured card, Your teams, schedule). Kept: each place answers a different question, and the star ties them together.

How search works:

- **One box in the header.** Teams, players, and events. The "/" key jumps to it. On phones it is an icon that opens over the header.
- **A search is sent 0.7 seconds after the last letter, or at once on Enter.** Each new search costs PandaScore calls, so a pause between two letters must not send one.
- **Results cannot be opened yet.** Team, player, and event pages are Phase 6. Until then a result can only be followed.
- **A club is a separate team in each game**, so every result shows its game. Results for one club come in the order of the game tabs.
- **Ranking is ours.** PandaScore has no popularity figure. The rules are in `docs/DATA-NOTES.md`.
- **Events found by search are the ones under way or coming up.** Past events are not searchable yet.

Technical choices:

- **No new packages.**
- **Two new data routes:** `/api/search` and `/api/following`. Both refuse input the page never sends, at no cost in PandaScore calls.
- **A guard on optional calls** (see the request budget above).
- **`/api/events` now returns events of every size.** The page decides which to show, because that depends on what the visitor follows.
- **The featured card lines up from the top.** When one team name wraps onto two lines, the logos and names still sit level.
- **The light-theme star is darker than approved:** `#B88300`, not `#DE9F00`. The approved color was too faint on white for a small star (2.3 to 1; it is now 3.3 to 1). The dark-theme star is unchanged. Collin can ask for the brighter one back.
- **An independent code review ran before the gate.** Eight of its nine findings are fixed. The ninth is in `PROGRESS.md` under Phase 6: a followed player with no team gets no match lookup.

Not done:

- **The Open Design review has not run.** The server was down for most of the phase. Collin reconnected it at the end, and it answers. A run takes 5 to 30 minutes, so it waits for Collin's yes. If not run now, it stays planned before the Phase 7 gate.

### Changes during Phase 5 (2026-12-06)

Both done-when checks pass. A live match page played its official stream inside the page (Kick, YouTube, and Twitch, one live match each). A finished match page showed the winner and length of each game. Evidence is in `PROGRESS.md`.

What a visitor gets:

- **Every match opens a page.** A tap anywhere on a match row or card opens it: the featured card, the live cards, "Also live", schedule rows, and the rows of "Your teams". The buttons inside a row (stars, stream links) still do their own thing.
- **The match page** has the two sides with the score (or the start time), a Follow button for each side, the stream, a Games table, the lineups entered for the event, the other matches of the stage, and recent meetings of the two teams.
- **Streams play inside the page, after one press.** Twitch, YouTube, and Kick. Any other site is a link out. Nothing is loaded from a stream site before the visitor presses play.
- **Every listed stream has a button**, other languages included (Collin asked for these in Phase 4). The official stream comes first, then English, then the rest.
- **A tap on the featured card** opens the match page with the stream already started, when the stream plays inside the page. Each site the match is on also keeps a link out. (Until 2026-12-11 a "Watch live" button did this, beside a line naming the stream. Collin removed both: "clicking on the card itself does the same thing".)
- **After a match ends:** a YouTube stream is offered as "Replay" and plays inside the page. A Twitch or Kick stream is offered as "Channel" and links out, because that address shows whatever the channel is showing now.
- **The way back keeps your place.** The game tab, the day, and the lower-tiers switch are the same after a visit to a match page.
- **A match that ends turns to Final at once on the home page.** Before, its schedule row could say Live for another minute or two.

How it differs from the brief:

- **"Head-to-head" is "Recent meetings".** PandaScore cannot be asked for the matches between two teams. We look through the latest 100 finished matches of either team, so an older meeting is not found. For busy teams that covers a few months. The win count shown is over the meetings listed, not all time.
- **Per-game results are the winner, the length, and the start time.** Maps, rounds, and kills are not in the free plan (finding 9 in the data notes).
- **A replay can start before the match does.** It is the recording of the whole broadcast, and the data has no time offset.
- **One-on-one games** (solo players) get no lineups card and no recent meetings card.
- **Scores are not hidden on the match page.** The hide-scores switch is Phase 7.

Technical choices:

- **No new packages.**
- **Two new data routes:** `/api/match/<number>` (the match, light) and `/api/match/<number>/more` (lineups, stage, meetings). Only the number is taken from the visitor, and it must be 1 to 9 digits. The stage and the teams are read from the match. Each part of "more" can fail on its own, and the rest still shows.
- **A live match costs no extra call.** It is read from the running list that every visitor shares. The page also watches that list to know the moment a match starts or ends.
- **A match that has not started is asked for every 10 minutes**, not every minute near its start. The running list says when it starts, at no cost. A match that is over is never asked for again.
- **The stage's other matches follow the running list too.** That list is loaded rarely. Live scores are laid on top of it in the browser, and a match that has just ended is asked for by its number, the same way as on the home page (`lib/use-ended.ts`).
- **Stream addresses from the data are not trusted.** Each is checked against the three known player shapes and built again from its parts (`playerAddress` in `lib/match-page.ts`).
- **"Watch live" is remembered in the page, not in the address.** The match page starts the stream only when the featured card was pressed in the same tab (the "Watch live" button until 2026-12-11). A link that is copied, typed, reloaded, or opened in a new tab waits for a press on play. So nobody can be sent a link that starts a stream by itself.
- **The home page's choices live above the pages** (`app/providers.tsx`), so they survive a visit to a match page. They are not saved across a reload.
- **The tab title** ("Team A vs Team B") is set in the browser once the match has loaded. A shared link shows "Match · Scrim" until then.
- **A "page does not exist" page** in the site's own style (`app/not-found.tsx`).

An independent code review ran before the gate (one review agent, read-only). It found no crash, no wrong score, no leak of the key, and nothing unsafe in how stream addresses or match numbers are handled. It found one real fault that Phase 5 had caused on every page, and eight smaller ones. All nine are fixed, each with a test or a browser check. The table is in `PROGRESS.md`. The fault: the new link that covers a match row had the same style name as the open search box, so on a desktop the open search box jumped to the top-left corner and covered the logo. The browser check had passed, because it only read the search results. It now measures where the box is.

Known limits, accepted for now:

- A stage of more than 300 matches shows only its first 300 in "More from the stage".
- When a match starts, the home page can ask for it once by number (one call), because the day's list can be ahead of the running list for up to 30 seconds.
- Match pages share 300 calls an hour with search and followed teams (see the request budget). Fine for friends. A limit per visitor is needed before going public.

### Changes during Phase 6 (2026-12-06)

The done-when check passes. All three page types show real data for two games (Dota 2 and CS2), with a standings table and a bracket in each. Evidence is in `PROGRESS.md`.

What a visitor gets:

- **A team page.** The next match (or the live one), the matches after it, results with a win or loss on each, the roster, and the events the team has played in. The last five results show as squares in the header.
- **A player page.** Name, country, role, team, the team's next match, the matches the player played in, and teammates. A solo player (StarCraft) has their own coming matches and no team.
- **An event page.** Tier, dates, place, prize pool, number of teams, and one tab per stage. A table stage shows standings (matches and games, won and lost), the stage's matches, and the teams with the lineups they entered. A bracket stage shows the bracket. (Since 2026-12-11, Collin: each stage starts with its teams, right under the stage tabs; a tap on a team opens the players it entered with, its name opens the team page.)
- **The bracket** is rounds from left to right, with lines from each match to the next. A double-elimination bracket shows the upper bracket, the grand final, and the lower bracket. An empty slot says where its team comes from: "Winner of Quarterfinal 2", "Loser of Upper Final". On a phone the bracket is a list, round after round.
- **One link out.** "Full history on Liquipedia" on each page opens Liquipedia's search for that name.
- **Names are links everywhere.** Search results, Your teams, Big events, the schedule's event names, and the match page's team names, lineup players, and event name all open the new pages. A tap on a result opens its match.
- **Follow from the page.** Each page has a Follow button for its team, player, or event.

How it differs from the brief:

- **"History" is the latest 40 matches.** Anything older is on Liquipedia. There are no statistics: no win rates, no ratings, no trophies. The data does not hold them on the free plan.
- **No "bio".** The page shows what PandaScore has: handle, real name, country, role, and photo.
- **Standings have no points and no mark for who goes through.** The data has neither.
- **A player's matches are what the data lists for them**, and for some players that list stops months back (see the data notes). Every row has its date. The "Last 5" squares are left out when the latest result is over 60 days old.
- **A player's "next match" is their team's.** The data lists a player's matches only once they are played.
- **A bracket's rounds are worked out by the site**, since the data does not name them. Three real shapes are tested. One with byes has not been seen.
- **The brief said "tournament page".** The site calls it an event, as everywhere else. One event has several stages. A stage is what PandaScore calls a tournament.

Open Design:

- **The first run failed at once.** Open Design's default agent had no balance. The run was started again with the Claude agent installed on this machine. Nothing was paid.
- **The drafts came back after about 24 minutes**: a team page, a player page, and an event page. They agree with what was built on the big choices: next match first, results second, roster in a side column, one stage at a time, the bracket in bands.
- **Three ideas were taken from them:** lines between the rounds of a bracket, a name on every bracket match, and the bracket as a list on phones.
- **Not taken:** results grouped by event, a count over the last ten results, and standings cut to the top eight. Each is a fair choice. They are listed for the Phase 7 design review.
- The drafts are in the Open Design project `scrim-pages`. They used made-up sample values, and their 360px layout scrolls sideways. They are drafts, not evidence.

Technical choices:

- **No new packages.** The bracket is our own rules and CSS. `brackets-viewer.js` was not added.
- **Four new data routes:** `/api/team/<number>`, `/api/player/<number>`, `/api/event/<number>`, and `/api/event/<number>/stage/<number>`. Numbers must be 1 to 9 digits. A stage must belong to the event it is asked under, or the answer is 404 with no further call.
- **Each part of a page can fail on its own.** A team page with no match list still shows the roster.
- **Live scores cost nothing extra.** Each page lays them on from the running list, like the match page does.
- **Three items carried from earlier phases are done:** a followed solo player is now looked up by their own number, a followed player's saved team is brought up to date when their page is opened, and one-on-one matches get "Recent meetings".

Known limits, accepted for now:

- A stage of more than 300 matches lists its first 300, and says so.
- The first stage of an event decides the place shown in the header. Stages can name different regions.
- King of Glory and Wild Rift pages have no Liquipedia link.
- A bracket wider than the screen scrolls sideways between 721px and about 1100px. On phones it is a list.

Code review (one independent review, read-only, before the gate):

- It found no crash, no wrong score, no leak of the key, and no call that skips the cache or the hourly guard.
- **Fixed, the two that mattered.** (1) A number no team, player, or match has is now remembered as long as a good answer (an hour for a team), not 10 seconds, and a team that does not exist costs one call, not two. (2) Tests now pin that every new call is cached and counts against the 300 optional calls an hour.
- **Fixed, smaller.** An empty bracket slot names the feeder whose team has not arrived, also after a walkover. A called-off bracket match says "Canceled" or "Postponed". An open stage that has not started is loaded again every 30 minutes, not every 5. A stage with no end date counts as on for two weeks, not forever. Two open tabs can no longer rewrite a followed player's saved team back and forth. The star beside a followed team in an event's Teams list is yellow, not grey. The word "Team", "Player", or "Event" stays in the top line on phones. Match names from the data that start with a small letter get a capital.
- **Not fixed, by choice.** There is still no limit per visitor: about 75 different player pages in an hour would use up the 300 optional calls and pause pages and search for everyone, though not scores. It is a Phase 8 item, before the site goes public. A bracket with byes can still lay out oddly; none was on to test with.

### Changes during Phase 7 (2026-12-06)

Phase 7 is done. Collin closed it on 2026-12-07. The parts are below, in the order they were built.

**Lighthouse (the done-when measure), 2026-12-06, version 13.7.0, home page:** a slowed phone scores 94, a desktop 99. The first run gave the phone 90: the biggest text on the page, the Your teams first-visit text, was drawn only once the page was running, at 2.7 s. That text is now in the page from the first paint (0.8 s), hidden for a visitor who follows a team. Lighthouse still flags one thing: the page moving when nothing is live (0.157 on its phone). `scripts/lighthouse.mjs` runs it; Lighthouse 13.7.0 is fetched by `npx`, is not installed in the project, and is started without the PandaScore token. How the text is hidden for a follower: `<html>` carries `data-mine` and the height of the followed rows, set before the first paint (`app/layout.tsx`) and kept true after every follow and unfollow (`lib/use-following.ts`). A second independent code review read this fix: no serious defect, eight small findings, four fixed, four left by choice (a damaged saved list, a rare extra row of game chips, one frame after the built-in error page, a Lighthouse run that hangs). They are listed in `PROGRESS.md`.

**Lighthouse after the design fixes, 2026-12-07: a slowed phone 99, a desktop 99.** The "Up next" card first dropped the phone to 86. The browser's "biggest thing drawn" became a team logo on the card, at 4.1 s: a 64px logo that its soft shadow made count as 181px, and that can only be fetched after the match data. The 94 above was measured while nothing was live, so no such logo was on screen. Three changes: on phones the glow under the two big logos is its own layer, not a shadow of the logo; the faint oversized logo behind cards and page headers is painted on a canvas (`Ghost` in `components/Logo.tsx`), which a browser does not time as content; the page connects to the logo host early. Nothing loads faster for it. The number measures the first-visit text again (0.8 s), as it did on 2026-12-06. The card's own content arrives with the data, about 2 seconds on a slowed phone. Movement while loading measured 0.03 to 0.07 everywhere that night (it was 0.131 on a slowed phone); what is left is the cards of other live matches arriving under the big card.

**Corrected on the morning of 2026-12-07: that movement follows how much is live.** With 7 matches live in two games, a slowed phone measured 0.137 in the browser check, and Lighthouse gave the phone 94 (movement 0.148) and the desktop 98. On a phone the Your teams card starts just inside the first screen, and the extra live cards push it off: 539px that morning, 271px the night before. The done-when (90 or more) passed at both hours. By Claude's own sum, not a measurement, a very busy hour would put the phone at about 90, on the bar. Not fixed: the way out changes the approved phone layout (for example, the other live matches as one line of a fixed height that opens on a tap), so it was put to Collin at the gate. Collin closed the phase without picking a way out, so it stays as it is, to be looked at on a real phone in Phase 8.

**Hide scores (the spoiler-free switch).** One switch in the header, on every page. The choice is saved in the browser. It is applied before the page is first drawn, so a score never flashes.

With the switch on, these are hidden:

- Every series score. A big score becomes two thin dashes. A list row shows "vs".
- Who won. No W or L, no dimmed loser, no "Last 5" squares, no head-to-head tally.
- The result of each game, and which game a live series is on. How many games a series ran gives the result away: two games in a best of three is a sweep.
- "Forfeit". It reads "Final".
- Standings, whole. The card says so.
- In Your teams, a score. It reads "Playing" or "Played".

These stay: team names, the event, the day and time, "Live" and "Final", "Best of 3", lineups, and the stream.

The choice is kept in step across open tabs: switch it on in one, and the others hide scores at once.

Three limits, by choice:

- A bracket still shows who went through to the next round. Hiding that means hiding the bracket. The same goes for who a team plays next.
- The stream is not ours. A live stream shows the score. A replay's title or length can give it away.
- A finished match still says "Final", so it is clear the match is over.

**The trending rule ("Big events").** An event is listed when it is running, it passes the game tab, and one of these is true: it is tier S, A, or B; it is followed; or a followed team or player is seen playing in it. The team of a followed player counts too. "Seen" means a side of a match the page already has: a live one, or a followed team's next or last match. No extra call is made. The day picked in the schedule is left out, so looking at another day does not reorder the list. The order is:

1. Followed events.
2. Events a followed team or player is playing in. More of them first.
3. Events in a followed game.
4. The rest.

Ties go to the higher tier, then to more live matches, then to the earlier start. The rule is `eventRows` in `lib/home.ts`, pinned by tests in `lib/home.test.ts`.

**Loading, nothing on, and failure.** Every page was already built with all three. Phase 7 checked them in the browser and added one:

- Loading: placeholder blocks, marked as loading for screen readers. No error text.
- Nothing on: the page says so, and what to try. "No LoL matches on Sunday, December 6. Pick another day."
- The data cannot be had: the page says so, says it keeps trying, and comes back by itself. No reload.
- New: a refresh of live scores fails while scores are on screen. The scores stay. The note beside "Live now" changes from "updated 9:09 PM" to "no update since 9:09 PM, still trying". The same when the device is offline, or when nothing has arrived for 90 seconds.

**How steady the home page is while it loads.** The browser's own measure of movement: 0.1 or less is good, over 0.25 is poor.

- Fixed: the Your teams card and the schedule's day buttons no longer push things down when the page starts. Each has a placeholder of the final size. For a returning visitor the card's size is read from the saved follow list before the first paint.
- A desktop went from 0.095 to 0.058 on a first visit. With two teams followed it measures 0.071.
- **Open.** A phone on a slow connection measures 0.131 when nothing is live. All that is left on a desktop is the same thing. The "Live now" placeholder is as tall as a live match. With nothing live it shrinks, and the rest of the page moves up. With a match live it does not. The page cannot know which before it asks. The ways out change how the page loads or looks, so they wait for Collin and the design review.

**The browser check.** Three new steps: Hide scores on every kind of page (22), loading, nothing on, and failure (23), and the home page's movement, timing, and weight as it loads (24). `--load` runs step 24 alone. Step 22 first proves it can see scores with the switch off, then requires none with it on. When no match is live, it hands finished matches to its own test browser as live, so the live cards and a live match page are still looked at. It says so in its output.

Code review (one independent review, read-only):

- It read every component for a place where a score, a winner, a record, a game result, or a game number is drawn without asking the switch. It found none, also not in the words read out by a screen reader or in the tab's title.
- **Fixed.** (1) A second open tab went on showing scores after the switch was turned on in the first. (2) The saved choice is now the truth, not the mark on the page, which the page can lose after an error screen. (3) The "no update" note did not show when the device was offline or a request hung. (4) The team of a followed player did not count for Big events, though it did for the schedule. (5) Big events reordered when another schedule day was picked. (6) The switch looked off for a moment on a slow reload with Hide scores on. (7) The Your teams placeholder was the wrong size with eight or more teams, and with events followed but no team.
- **Not fixed, by choice.** A stage whose end date is over a day past is no longer refreshed, even if a late match is still played in it; a reload shows it. Big events can reorder once, when the followed teams' matches arrive.

**Design review (Open Design, 2026-12-06). Agreed: all fifteen (Collin: "All"). Built 2026-12-07.** The review was given 18 real screenshots, the stylesheet, and the components. It returned `docs/design-review/phase-7/review.md` and one page, `docs/design-review/phase-7/home-up-next.html`. Fifteen fixes, most valuable first:

1. Fill the empty "Live now" slot with an "Up next" card of the live card's size. This is its answer to the jump above.
2. One height for the Live slot in every state.
3. Hidden scores read as "vs" and "Score hidden", not as grey dashes that look like loading.
4. The faintest grey text gets one new value per theme, so it passes the 4.5 contrast bar.
5. The format ("Best of 3") is said once per event card when every match shares it.
6. Lineups move into the match page's main column.
7. In Big events, a live line takes the place of the dates line.
8. The Live note says when only lower-tier matches are live.
9. Small match rows get a little bigger.
10. The third-place match sits under the final.
11. A team's results are grouped by event.
12. No text under 13px; five small sizes in place of nine.
13. Phone: header order, all five days visible, event names wrap.
14. Team and player headers: the faint logo sits behind the logo. No grey initials plate for an event with no logo.
15. Loading placeholders breathe.

It also says: keep the whole standings table, and do not add a won and lost count to a team's results. Both are followed. The tier labels ("S-tier") stay.

**How the fifteen were built, where it differs from the review or adds something.** These are judgment calls made while building. Collin has not yet seen them.

- **"Up next" means the next one.** The review said the highest tier first. Built: a followed team's match first, then the earliest bigger match with both sides known; the tier only breaks a tie. A big final tomorrow night should not hide a match that starts in ten minutes. The rule is `nextUp` in `lib/home.ts`.
- **Where its data comes from.** The home page now always holds today's matches, also while another day is open in the schedule. Tomorrow's are asked for only when today has no match left to show. Cost: at most one more cached day per visitor, refreshed by the server once a minute for today and no more often for tomorrow. No new PandaScore route.
- **One settle, not two.** While the next match is still being looked for, the placeholder stays. The slot has one height in every state: placeholder, live card, "Up next" card, and the box of words when nothing is on or scores cannot be had. It is 388px, and 420px on phones, where a real live card measured 418 to 438px. The box of words is tall for two lines of text; it shows only when a game has no bigger match today or tomorrow.
- **The heading follows the card.** With an "Up next" card the heading reads "Up next", also when only lower-tier matches are live. The note then says "2 lower-tier matches live", and their card is titled "Live now".
- **Hidden scores.** The big score becomes "vs", with "Score hidden" under it. The small live cards drop the score. Rows in lists already said "vs".
- **Third place.** In a bracket of four or more first-round matches it hangs under the final, in the final's column. A smaller bracket has no room there, and neither has a bracket that plays for more places, so those get a line of their own below the bracket.
- **Format once per event card.** Only when every match of the event that day shares it, the ones with no teams yet included.
- **Small match rows.** Bigger on wider screens. Phones keep 14px text and 20px logos, or five-letter team names are cut short at 360px. The rows are taller everywhere.
- **Team results.** The event is named once above each run of its matches. The list is not regrouped, so "latest first" stays true.
- **Event headers.** The initials plate is hidden for an event with no logo. Teams and players without a picture keep theirs.
- **Text sizes.** 12 and 12.5 became 13; 13.5 became 14; 14.5 became 15; 15.5 became 16. The faint grey is now `#828898` on dark and `#666C7B` on light. The review's dark value, `#7F8595`, was still 4.47 on a bracket box.
- **Third code review (2026-12-07), of these fixes.** No score leak with Hide scores on. Ten findings, eight fixed. Left by choice: on a phone the Tab key reaches search before the Hide scores switch, though the switch is seen first (the order comes from styles); today's matches are asked for every minute also while another day is shown (the server's 60-second cache bounds the cost). The table is in `PROGRESS.md`.
- **Not built.** Shorter standings rows (offered by the review, not one of the fifteen). The pulsing logo dot (the review itself advised against it for now).

### Changes during Phase 7b (2026-12-07)

Collin OK'd the plan on 2026-12-07, with hero pictures and the kill score. The data check, the pairing rule, and what OpenDota gives are in `docs/DATA-NOTES.md`, "Phase 7b checks".

What a visitor gets:

- **On a finished Dota 2 game, an open button in the Games card** ("Game 1 ⌄"). Open, it shows each side, in the same order as the match header: Radiant or Dire, "First pick", the side's kills, its five players in the order their heroes were picked (hero portrait, player, hero, kills/deaths/assists), and its seven bans. Then the length by the game clock, and "Draft, heroes, and kills from OpenDota".
- **It works during a live series too**, for the games already played, once OpenDota has them.
- **Nothing changes for other games**, for d-tier Dota 2 leagues OpenDota does not list, or for a game that does not pair surely. They look as before, with no button and no message.
- **Hide scores hides it all.** The details are not even asked for while the switch is on.

How it differs from the plan:

- **No draft timeline.** The order of picks shows as the order of each side's players, plus a "First pick" tag. A strip of all 24 picks and bans in order was left out. Say if it is wanted.
- **Kill scores are in the opened panel only**, not as a column of the Games table.
- **Player names are Dota's pro names**, from OpenDota. Some players register odd ones ("ɹǝʞɹɐd⚔️"). PandaScore's lineup has plain names, but the two share no player number, so they are not swapped.

Technical choices:

- **A second data source.** `lib/opendota/` is the only code that calls OpenDota. No key. A guard stops at 50 calls a minute and 2,500 a day (OpenDota allows 60 and 3,000, for our whole server). Every answer is trimmed before it is kept: a game from about 300 KB to the fields shown.
- **One new route:** `/api/match/<number>/details`. Only the number is taken from the visitor. A match that is not Dota 2 answers with no games and causes no OpenDota call.
- **One new config file, approved by Collin:** `next.config.ts` lets our server resize hero portraits from Valve's hero folder, and nothing else. A game's 24 pictures came to 13 KB. No new package: the resizer ships with Next.
- **What it costs:** opening a Dota 2 match page with finished games costs 1 call for OpenDota's latest pro games (kept 5 minutes, shared), 1 for the hero list (kept a day), and 1 per game (kept a day). A game older than about three days costs up to 3 more (the list of teams, kept a day, and each team's games, kept an hour). PandaScore calls are unchanged: the details keep a finished match 6 hours, so asking again costs no PandaScore call.

Code review (one independent review, read-only, before the gate): no wrong draft found, no leak with Hide scores on, no server code in the browser. Eight findings, all fixed. The ones that mattered: when two OpenDota games qualified, the nearer won (a remade game, or a main team and its academy at the same hour, could have shown the wrong draft); now an exact name beats a looser one, and a level tie shows nothing. And each re-ask for missing details cost a PandaScore call; now it costs none. The table is in `PROGRESS.md`.

### Changes during Phase 7c (2026-12-07)

Collin OK'd the plan on 2026-12-07 ("Ok with plan 7c").

- **Live now shows a fixed amount.** Phones: the featured card, then one line ("18 more live · CS2 11 · Dota 2 5"). Wider screens: the featured card, at most 2 more cards, at most 3 "Also live" rows, then the line if anything is left. The line is 48px whatever it says. It opens the rest under itself and closes it again. Each visit starts closed. A followed match (team, player, or event) is never behind the line. Rule: `liveRoom` in `lib/home.ts`.
- **The featured card's slot on phones is 440px** (it was 420px). A two-line team name and its follow star made a real card 439px ("Aurora Gaming" at the CS2 Major).
- **A busy hour on demand:** `fixtures/live-busy.json` (19 real matches made live) and `--busy` in the browser check. Lighthouse cannot be given it, so Lighthouse at a busy hour needs a real one.
- **Fixed on the way:** a React warning on the dev server (`key` after a `{...spread}` in three stream links).
- **Known limits:** a team name of three lines, or a third stream-site button that wraps, still makes a phone's featured card taller than 440px, so the page moves a little when it arrives (as before 7c). The line's game counts are cut short on narrow phones ("Dota 2 5…").

Code review (one independent review, read-only, before the gate): no leak with Hide scores on, no match shown twice or lost. Eight smaller findings: seven fixed (the line could come back already open; "16 matches live" said where "16 more live" was meant; the spoken name left out "Show"; very large text could spill out of the line; step 27 checked only upper bounds, missed game numbers, and counted elements rather than matches), one kept as a known limit (three-line names). The table is in `PROGRESS.md`.

### Changes during Phase 9 and 9b (2026-12-07)

- **A new look, same layout (Phase 9).** Option A of the Open Design review (a cool ink page, live cards lit by their teams' colours through a fine weave), with option B's typeface (Big Shoulders for the name, titles, and scores) and its "S" mark, in red. Each game has a tile in its own colour beside its name. The faint giant logos behind cards are gone. The review is in `docs/design-review/phase-9/`.
- **Collin's notes after seeing it (Phase 9b, plan OK'd 2026-12-07):**
  - **Nine games:** CS2, LoL, Dota 2, Valorant, Call of Duty, Overwatch, Rocket League, R6 Siege, PUBG. King of Glory, MLBB, StarCraft II, Wild Rift, EA FC, and Brood War are left out ("I don't follow those"): the data routes drop them. Their pages still open by address.
  - **Fighting games** are wanted later. PandaScore covers none (its list is exactly the 15 games), so they need another source (start.gg, under "Later").
  - **Hide scores is switched off**, its code kept ("I might add it back in at a later point"). `HIDE_SCORES` in `lib/hide-scores.ts` says how to bring it back.
  - **Games are no longer followed directly.** A followed team, player, or event brings its game first; "Put these games first" is gone, and games saved before are not read.
  - **"In person" reads "LAN".**
  - **The featured card is live whenever anything is live.** When no S, A, or B-tier match is live, the best live lower-tier match takes the card, where it used to show the next big match ("Up next"). Collin: "I'd rather it not be left blank if there's a live event ongoing." Rule: `splitLive` in `lib/home.ts`.
  - **Overwatch's tile shows its emblem** (from Blizzard's Overwatch 2 logo on Wikimedia Commons). ~~Call of Duty keeps "CoD": its official logo is lettering, unreadable at tile size.~~ Changed 2026-12-08: see below.
- **After the deploy (2026-12-08, Collin's notes):**
  - **Call of Duty's tile shows a "C":** the first letter of its 2023 wordmark, cut unchanged from the official file (on Wikimedia Commons as `File:Call_of_Duty_logo_2023.svg`). Rocket League and R6 Siege still show their codes.
  - **"Lower tiers" reads "Tier 2"** on the "Also live" card's note. What it covers is unchanged (every event below B tier).
  - **The schedule's switch is gone; every tier is listed** (Collin: "instead of having a toggle for tier 1 and tier 2 matches we have it all together, but tier 1 tournaments/matches will be higher up on the schedule if they're both going on at the same time. Just one less button to press"). The order was already that: within each level (followed, your games, the rest), events with a live match first, then by tier, then by start. So when a tier 1 and a tier 2 event are both on, tier 1 is higher; a tier 2 event that is live stays above a tier 1 event that has not started. Rule: `scheduleGroups` in `lib/home.ts`.
  - **The featured card's slots are 413px on desktop and 458px on phones** (were 388px and 440px). Found by the check: Phase 9's bigger team names wrap when long ("Spirit Academy Green": two lines on desktop, three on a phone), and the card then outgrew its placeholder, so the page jumped. Now smaller matches can take the card (Phase 9b), long names are common there. A four-line name on a phone still outgrows it (a known limit).
  - **A player's country is a flag** (Collin: "anywhere it states what country they're from, can we have a flag icon instead"): on a player's page, in team rosters, and in match lineups (which showed the bare code, "UA"). Hovering shows the country's name, and screen readers read it. A code with no flag (old or special ones, such as SU or UK) shows the name as before. Team countries stay words (Collin asked for players). Drawings: `flag-icons` (MIT), OK'd by Collin as the one new package; its styles load only on player, team, and match pages.
  - **A player with no photo has a blank profile picture** (a plain head and shoulders) instead of initials, everywhere a player is shown. Team logos keep their initials.
  - **A little motion (Phase 9d, Collin: "Can we add some subtle animations to the site? Just to give it a little flare"; built 1–6 of the plan, "skip the breathing edge").** A changed live score pops; the follow star bounces with a gold ring; the featured card lifts on hover, row logos grow, buttons press in; after a pick of day or game, events fade up one after another; the highlight behind the chosen tab and day glides; after a page change the new page fades and drifts in (from the right going forward, from the left going back), while the header and tabs stay put. CSS only, no package. (Page changes were view transitions at first; their pictures of the tall home page showed squashed on Collin's screen, so the real page moves instead.) Nothing animates on the first paint, and nothing at all for people who ask for less motion.
  - **Player photos from Liquipedia: not now.** Asked for ("a lot of profile pictures missing for star players"), but Liquipedia does not allow reading its pages by script; its data API needs the same approval as Deadlock, and each photo there has its own licence. Under "Later" with Deadlock.
  - **Deadlock is wanted, not now.** PandaScore does not cover it. Liquipedia does (Night Shift edition by edition), but free use of its data API needs an approved request and an open-source repo, and the repo is private. Under "Later".
- **2026-12-09, Collin's notes:**
  - **The stream before and after a match** (Collin: "have it go 'live' like 15 minutes or so before the actual start time. Because the stream starts before the match begins with some lead up. Also, have like 10 minutes after the match ends if it's the last one for the day"). A bigger or followed match with a stream joins Live now 15 minutes before its start, tagged "Pre-show", with its start time where the score goes and the Watch button. It stays until it really starts, at most an hour late, but not while another match is live on its stream. After it ends it stays 10 minutes, tagged "Post-show", with its final score, unless the next match on its stream is already live or in its pre-show. Ranking: a pre-show like a live match; a post-show after every match still to be played. The game tabs' counts and the "N matches" note still count only matches being played. The match page plays the stream over the same stretch. No new PandaScore calls: the pre-shows and post-shows come from today's list, which the home page already loads, so Live now waits for that list too. Rules: `onAir` and `streamOn` in `lib/home.ts`; checked by step 29 of the browser check.
  - **The word "tier" is off the site** (Collin: "It can still be in the backend so you know what matches are higher tier than others, but I don't think it's necessary for users to see"). Gone: "S-tier" on schedule events, Big events, and event pages; "Tier 2" on the "Also live" card; "lower-tier" in Live now's note (now "smaller"). The data keeps the tier for ordering, as before. The browser check fails if the word shows on the home page, tomorrow's schedule, an event page, or Live now.
  - **Rocket League's tile shows its shield** (Collin: "Is there no Rocket League logo we can add to the icon?"). Simple Icons has none; Commons has only wordmarks, but `File:Rocket_League_logo.svg` holds the shield emblem as its own shapes. The shield (with the car cut into it) and the ball are drawn in one colour, unchanged. That file is CC BY-SA 4.0, so the drawing is too, and the footer credits it ("Rocket League shield: Psyonix, cut from the original, CC BY-SA 4.0", with links). Still Psyonix's trademark: on the "before going public" list with the other game logos. R6 Siege still shows its code.
- **2026-12-11, CS2 maps from Cito** (Collin: "How about we just use this data for the tier 1 matches for now", then "yes" to the plan in `PROGRESS.md`). "Tier 1" taken as PandaScore's top tier. On a finished top-tier CS2 match, each row of the Games card has a second line: the map's name, and under the winner the round score, winner first ("13–10"). The line is kept, empty, from the start, so nothing moves when the maps arrive. The open button shows, per side: its rounds, its halves, "Their pick", and five players with K–D, ADR, and Cito's rating, best first; then the whole map veto, and "Maps, rounds, and player stats from Cito". Smaller CS2 matches and live CS2 maps are left out: the free plan cannot afford them. Code: `lib/cito/` (the only code that calls Cito), `isCs2Detailed` in `lib/match-page.ts`, `components/MapDetail.tsx`; checked by step 30 of the browser check.
- **2026-12-16, a cleaner home page** (Collin: "I think it's too verbose in areas ... it should be obvious to the people coming here what the site is for"; plan in `PROGRESS.md`, "This is ok to build"):
  - **Live now has no note.** "4 matches · updated 1:39 AM" is gone. Only when updates stop does a note show ("No update since 1:39 AM, still trying").
  - **Under an event's name in the schedule, only the stage:** "Playoffs", "Group D", "Group Stage" for several groups, "Group Stage · Playoffs" for two stages on one day. The game's name (its tile shows it) and "Best of 3" are gone from the schedule; the match page still says the format. Rounds ("Upper Bracket Semifinal") are in each match's own name in the data and are not shown (Collin did not answer; the stage only was the default).
  - **Your teams is off the home page**, its code kept ("I might come back to it later"). `components/Home.tsx` says how to bring it back; the browser check has `YOUR_TEAMS`. The stars stay, and followed teams and events still come first everywhere.
  - **Dark only** ("get rid of the option to switch between dark and light mode"). The switch, the light colours, and `lib/theme.ts` are gone; a browser that saved "light" gets the dark page.
  - **Events replaces Big events**, with three tabs. Ongoing: as Big events was. Upcoming: only PandaScore's top tier ("tier 1 important tournaments"), starting in the next 14 days ("a week or two out"), soonest first. Finished: the bigger events (top three tiers), for 3 days after they end ("a couple few days"), newest first. An event still under way shows only in Ongoing. Rows are one short line: the dates, team count, Online/LAN, and region are gone. Upcoming uses the upcoming list search already asks for (no new call); Finished asks PandaScore's past list at most once an hour per server, only once someone opens the tab. Not shown: a finished event's winner (the list gives only its number). Rules: `upcomingEvents` and `finishedEvents` in `lib/home.ts`; checked by step 2 of the browser check. (Changed in Phase 11, below: one pane, no Finished.)
- **2026-12-16 and 17, Phase 11: Tailwind CSS and shadcn/ui** (Collin, after a look at Base UI, shadcn/ui and Aceternity: "Kinda leaning more towards C", then "Yes, this is ok to start"). The plan and its steps are in `PROGRESS.md`.
  - **The look, drawn first and approved** (desktop "Yes, it's approved", phone "Approved"): `docs/design-review/phase-11/` (`home.html`, `phone.html`, `notes.md`). The site keeps its character (team colours, Big Shoulders, game tiles, the red S) inside shadcn's parts. Decided on the way: the woven texture on the featured card only; each team's colour coming in from its own end of a live row, with no colour behind the logos in rows; stream sites as bare icons; the Events card as one pane, Ongoing (the stage) then Upcoming (the start date), no Finished tab and no "N live"; the Events pane level with the featured card.
  - **Following is switched off across the site** ("Remove the favoriting feature entirely from the site for now, we might add it back in later"), its code kept like Hide scores: no stars, and teams followed before no longer first. Done 2026-12-17 (step 3, piece 1): `FOLLOWING` in `lib/use-following.ts`.
  - **Events is one pane** (step 3, piece 2, 2026-12-17): Ongoing (each event's stage, never "N live") then Upcoming (the start date), both asked for with the page. The Finished tab is gone with its code: `finishedEvents`, `fetchPastSeries`, `?when=finished`, the past-events sample and `scripts/verify-events.mjs`, which saved it.
  - **Step 2, the set-up (2026-12-17, on the branch `redesign`):** Tailwind through its Turbopack loader (Next's own docs), shadcn's `cn`, class-variance-authority, lucide-react and tw-animate-css; `components.json` (style `base-nova`, the Base UI one); the `@/` path alias. The old styles sit in the layer `legacy`, below Tailwind's classes; Tailwind's reset waits for step 6. Every page drew the same with the old and new CSS (`scripts/css-same.mjs`).
  - **Steps 3 to 5, the pages (2026-12-17 and 18), each approved at its gate:** the home page, the match page (built straight from the home page's look, no drawing), then the team, player and event pages. Collin's notes on the way: no "Show all" anywhere (long lists grow as they scroll, short ones show everything, the event's matches say "Show more"); fewer words in the cards' corners; match rows of two lines with the win or loss in green or red; the event's matches by day; a team's players in a pop-over; no Team card on a player page. Committed on `redesign` (`d68c64b`).
  - **Step 6, the old styles out (2026-12-18):** the rules from before Phase 11 left their layer `legacy`; the few no code used went, the rest (team light, logos, game tiles, pulse, placeholders, the parts of switched-off features) joined `@layer components`. Tailwind's reset and shadcn's base rules are on. Every page drew the same, pixel for pixel, with the old CSS and the new (`scripts/css-same.mjs`; the search box got back the 2px the reset took). The player page no longer loads its team (one PandaScore call less), and 20 class names nothing read came off the elements.
  - **The whole browser check runs only before the site goes live (Collin, 2026-12-18),** after he heard its streams: at the gates, the steps that cover the change. Its hidden Edge is muted.
  - **A bug found on the way, on the live site:** a player whose name starts with a space (" emptiness死") froze their page: the tab-title hook set the title again on every change it made itself. Fixed in `lib/use-title.ts` (the title is built as the browser reads it back).

### Still open (checked in the phase named)

Nothing. The last item, whether group-stage standings include a win-loss record, was answered in Phase 6: they do.

### For Collin (not blocking Phase 0)

| # | Question | Blocks |
|---|---|---|
| Q1 | Will you create a free PandaScore account and API key? | Phase 0. |
| Q2 | Do you have a Vercel account, or want a different host? | Phase 8. |
| Q3 | Name. Candidates: **Killfeed**, **Scrim**, **Overtime**. Or yours. | Nothing until Phase 7 (icon, title). |
| Q4 | Which games and teams do you personally follow? I'll use them as the test favorites. | **Answered 2026-12-06:** mainly Dota 2 and CS2. |

### Before any public or paid launch (not now)

- PandaScore's terms bar distributing raw data "for commercial purposes." Showing it on a website for information is allowed. Ads are not addressed. Ask PandaScore in writing before earning anything.
- Team logos and player photos are other people's trademarks and likenesses. Fine for a private tool. Needs a look before going public.
- Vercel Hobby forbids commercial use.
- OpenDota's terms (credit, caching, commercial use) were not found as text in Phase 7b. Read them in a browser. Dota 2 hero pictures are Valve's.
- Cito's free plan excludes "Build commercial products", and Cito does not say where its CS2 data comes from. If it copies HLTV, the site rests on scraped data. Ask Cito before going public, and take a paid plan before earning anything.

---

## 9. Phases

One phase at a time. Each ends with evidence and a STOP for review.

### Phase 0 — Data spike (no UI)
Call the real API with Collin's key. Save sample responses. Answer R1–R7.
- **Done when:** `docs/DATA-NOTES.md` answers R1–R7 with real response excerpts, and sample JSON is saved for running, upcoming, and past matches, one team, one player, and one tournament with a bracket.
- **STOP.** If R3 fails (no big four), or R1 and R6 both fail, the brief gets re-scoped before anything else.

### Phase 1 — Visual direction
Static mockups of the home page and one match page, using the saved sample data. Desktop width first, phone width checked.
Round 1 (three phone-framed directions) was rejected. Round 2 is one desktop-first direction.
- **Done when:** Collin approves a direction, and its colors, type, and card layout are written into this brief.
- **Done 2026-12-06.** Collin approved round 2. The look is recorded in section 1.
- **STOP.**

### Phase 2 — Scaffold and data layer
Next.js project. Server-side PandaScore client with caching. Normalized types (Game, Match, Team, Player, Tournament) behind an adapter.
- **Done when:** an internal endpoint returns normalized matches for today; normalizer tests pass against the saved samples; the key is absent from the client bundle.
- **Done 2026-12-06.** All three checks passed. Collin gave the go-ahead for Phase 3.
- **STOP.**

### Phase 3 — Home dashboard
Schedule with day buttons, Live now section, game tabs, auto-refresh. Built to match `mockups/index.html`.
- **Done when:** screenshots at desktop width and at 360px show real matches; a live match updates with no reload; console is clean.
- **Done 2026-12-06.** All three checks pass. Evidence is in `PROGRESS.md` and `docs/evidence/phase-3/`. Collin accepted it and gave the go-ahead for Phase 4. What differs from the mockup is listed in section 8.
- **STOP.**

### Phase 4 — Favorites and search
Star anything. Your teams panel on home. Search for teams, players, tournaments. First-run picker.
- **Done when:** starring persists across reload and reorders home; search finds a known team and player.
- **Built 2026-12-06.** Both checks pass. Evidence is in `PROGRESS.md` and `docs/evidence/phase-4/`. Waiting for Collin's review. What was decided while building is in section 8.
- **STOP.**

### Phase 5 — Match page and streams
Series score, per-game results, lineups, head-to-head, Watch button, inline stream.
- **Done when:** a live match page plays its official stream inline, and a finished match shows per-game results.
- **STOP.**

### Phase 6 — Team, player, and tournament pages
Roster, form, history, upcoming. Bracket or standings. Liquipedia link-out.
- **Done when:** all three page types render from real data for at least two different games, including one bracket and one standings table.
- **Done 2026-12-06.** The check passes for Dota 2 and CS2. Evidence is in `PROGRESS.md` and `docs/evidence/phase-6/`. Collin moved on to Phase 7 ("Let's go with phase 7 first"). What differs from this brief is in section 8, "Changes during Phase 6".
- **STOP.**

### Phase 7 — Trending, spoiler-free, polish
Trending rule. Spoiler toggle. Empty, loading, and error states. Performance pass.
- **Done when:** Lighthouse performance ≥ 90 on home; spoiler mode hides every score on every page.
- **Done 2026-12-07.** Collin: "Ok to close phase 7." Both checks pass. Lighthouse on the home page: 99 on a slowed phone and 99 on a desktop at a quiet hour, 94 and 98 with 7 matches live. Hide scores: the browser check finds nothing that gives a result away on any page, real live matches included. The design review ran, and its fifteen fixes are built. Details are in section 8, "Changes during Phase 7". Evidence is in `PROGRESS.md` and `docs/evidence/phase-7/`.
- **STOP.**

### Phase 7b — In-game match details (Dota 2)
Added 2026-12-07. Collin asked for it on 2026-12-06 and approved the plan on 2026-12-07, with hero pictures and the kill score. A finished Dota 2 game on the match page opens to show the draft, each player's hero with its picture, Radiant or Dire, and the kill score. The data comes from OpenDota (free, no key), behind its own adapter (`lib/opendota/`). It is the site's second data source. A match page must look as it does today when there are no details. Steps: a data check with no UI, the adapter, a route, the page, Hide scores, the gate. The tick list is in `PROGRESS.md`.
- **Done when:** a finished Dota 2 match page shows every game's draft, heroes, sides, and kill score, the same as OpenDota says; a CS2 match page is unchanged; Hide scores leaks nothing; the PandaScore budget is unchanged.
- **Not in it:** live Dota 2 games (they need a Steam key) and CS2 (no free source found). Both are decided at this phase's gate.
- **Done 2026-12-07** (Collin: "OK to close"). The done-when passes. Evidence is in `PROGRESS.md` and `docs/evidence/phase-7b/`. What was decided while building is in section 8, "Changes during Phase 7b". Found at the gate and not caused by this phase: with 19 matches live, the home page scores 71 to 75 on Lighthouse's phone (Phase 7's bar is 90), because of the live cards. Collin agreed to fix that before Phase 8. The plan is in `PROGRESS.md`, "Phase 7c plan", and goes into this section once approved.
- Live Dota 2 and CS2 details: not scheduled. Live Dota 2 needs Collin's own Steam key (Collin added one to `.env.local` on 2026-12-07).
- **STOP.**

### Phase 7c — The home page at a busy hour
Added 2026-12-07. Collin agreed to it at the 7b gate ("Sure") and OK'd the plan ("Ok with plan 7c"). With 19 matches live, the live cards arriving after the page loads pushed the rest of the page down, and Lighthouse gave the phone 71 to 75. Now "Live now" shows a fixed amount and the rest waits behind one line of a fixed height ("18 more live · CS2 11 · Dota 2 5"), which opens in place. Phones: the featured card and the line. Desktop: the featured card, at most 2 more cards, at most 3 "Also live" rows, then the line. A live match of a followed team always shows. The plan and its steps are in `PROGRESS.md`.
- **Done when:** with 12 or more matches live, Lighthouse gives 90 or more on phone and desktop, and step 24 moves 0.1 or less on a desktop, a desktop with followed teams, and a slowed phone. With 2 or fewer extra matches the desktop looks as it does today. Hide scores leaks nothing. The whole browser check exits 0.
- **Changes the approved layout** on phones, and on desktops at busy hours.
- **Done 2026-12-07** (Collin: "Close phase 7c."). The done-when passes, except Lighthouse with 12 or more really live: not measured, because none was live, and the saved busy hour cannot be given to Lighthouse. Collin paused Lighthouse until the site is live ("is it really necessary at this point?"); it is then run against the real address. Evidence is in `PROGRESS.md` and `docs/evidence/phase-7c/`. What was decided while building is in section 8, "Changes during Phase 7c".
- **STOP.**

### Phase 8 — Deploy for friends
Deploy, set the key on the host, share the URL. Run the security review first.
- **Done when:** a friend opens the URL in their own browser and stars a team; the server log shows requests under budget.
- **STOP.** Project done-when checklist (section 2) gets walked end to end.

### Phase 12 — The refined look (OK'd by Collin, 2026-12-26; every page built, and put live, 2026-12-27; the speed step live 2026-12-28)
Today's layout with its own identity: a neutral near-black ground, team colours as whole areas, Mona Sans with numerals cut from the logo's S, a 12-column grid, and motion that opens from the line between the two teams. The drawings, the steps and what changes are in `PROGRESS.md`, "Phase 12 plan". Until all its pages are built, "Look and feel" above and the Phase 11 notes describe the site.
- **Done when:** every page matches its drawing at 1440px and 360px; Lighthouse on the live address is 90 or more on a slowed phone; page movement is 0.1 or less; nothing the site does today is lost.
- **Changed with the speed step (2026-12-27):** the server keeps the live list 20 seconds (it was 30) and Vercel's network 10 more, so visitors share it; the page still asks every 30. The sum stays within the 60 seconds of section 2, rule 2.
- **STOP** after the speed step, the home page, the match page, the other pages, and before going live.

**Changed after it went live (Collin, 2026-12-28):** a player with no picture has a generic silhouette; long lists of matches start with 10 rows and grow by 5 as they scroll; a finished match offers only a recording, never the channel it was on, and nothing when there is none. This replaces "Channel" links after a match (Phase 5) and the schedule showing a whole day at once.

### Later (not scheduled, not approved)
Installable (home-screen) app. Push notifications. Accounts and favorite sync. Fighting games and battle royales via start.gg (Street Fighter 6 and Tekken 8 were built as Phase 10, then shelved before the deploy, maybe for a separate fighting-game site: Collin, 2026-12-08; the work is on the local branch `fighting-games`). Deadlock (Collin, 2026-12-08: "eventually it will be added"). Player photos where PandaScore has none (Collin, 2026-12-08). Both were planned through Liquipedia's data API, which refused us free access on 2026-12-10, so neither has a source now. Dota 2 deep stats via OpenDota. Calendar export. Public launch and licensing review.

**In-game match details** (asked for by Collin on 2026-12-06, "maybe that's something down the line"). For CS2: the map, the round score, the side each team is on. For Dota 2: the draft, each player's hero, Radiant or Dire. The same for live and finished matches. What was found is in `docs/DATA-NOTES.md`, "In-game details". In short:

- Dota 2, finished games: free from OpenDota, and confirmed with a real game.
- Dota 2, live games: probably free from Valve, with a Steam key. Not tested.
- CS2: not free from PandaScore (from about €400 a month). GRID's free tier for non-commercial projects is the one lead, and is not checked.

**Now Phase 7b, approved 2026-12-07** (see section 9): finished Dota 2 games first, then a decision on live Dota 2 and on CS2. The plan as it was first written: its own phase right after Phase 7 (Collin, 2026-12-06: "Let's go with phase 7 first"), opening with a plan for Collin to OK, and a short data check. It breaks the "one data source" rule of this brief, so each game's details would sit behind their own adapter, and a match page must still work when they are missing.

---

## Sources

- PandaScore pricing: https://pandascore.co/pricing
- PandaScore terms: https://pandascore.co/terms-and-condition
- PandaScore plan reference: https://developers.pandascore.co/docs/plan-reference
- PandaScore rate limits: https://developers.pandascore.co/docs/rate-and-connections-limits
- Liquipedia API terms: https://liquipedia.net/api-terms-of-use
- Liquipedia API offerings: https://liquipedia.net/api
- GRID Open Access: https://grid.gg/open-access/
- OpenDota API: https://www.opendota.com/api-keys
- Twitch embed docs: https://dev.twitch.tv/docs/embed/
- Strafe: https://www.strafe.com/
- Escore: https://escore.app/en
- Liquipedia app (App Store): https://apps.apple.com/us/app/liquipedia/id1640722331
- Juked shutdown: https://esportsinsider.com/2022/11/esports-app-juked-shuts-down-acquisition-deal-falls-through
- theScore esports layoffs: https://esportsadvocate.net/2025/11/layoffs-hit-thescore-esports/
- Apple Sports (Daring Fireball): https://daringfireball.net/2024/02/apple_sports
- esportacus repo: https://github.com/roninii/esportacus
