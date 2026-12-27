# Esports Tracker (working name "Scrim")

A website that shows live, recent, and coming esports matches across nine games (`GAMES` in `lib/home.ts`), with followed teams first. Data comes from PandaScore; OpenDota (Dota 2) and Cito (big CS2 matches) add in-game details.

## Start here

1. Read `docs/BRIEF.md` (the agreed plan) and `PROGRESS.md` (where the work stands). Do this before anything else.
2. Work one phase at a time. Stop at each gate with evidence, and wait for the OK.
3. When the work drifts from the brief, update the brief and say so.
4. `AGENTS.md` still applies: this Next.js is newer than you know. Read `node_modules/next/dist/docs/` before writing Next-specific code.

## Stack

Next.js 16 (App Router), React 19, TypeScript (strict), TanStack Query 5, Vitest. Styles in `app/globals.css`: Tailwind CSS v4 (since Phase 11, 2026-12-17) (its Turbopack loader in `next.config.ts`) and shadcn/ui on Base UI (`components.json`, `lib/utils.ts`, the `@/` alias; packages `cn`, `class-variance-authority`, `lucide-react`, `tw-animate-css`, `@base-ui/react` (for the Popover, since 2026-12-17; `npx shadcn add` wrote `components/ui/popover.tsx` but did not install it), and `shadcn` for adding components), with Tailwind's reset and shadcn's base rules (since step 6, 2026-12-18). Fonts through `next/font` (since Phase 12: Mona Sans, and the site's own numerals, `app/fonts/`, as `--font-f`; Big Shoulders and Instrument Sans before). Country flags from `flag-icons` (MIT, since 2026-12-08; its styles are imported by `components/Flag.tsx` only, so the home page does not load them). No other packages: ask before adding one.

## Commands

| What | Command |
|---|---|
| Type-check | `npx tsc --noEmit` |
| Tests | `npx vitest run` |
| Build | `npm run build` |
| Key is in no file sent to browsers | `node --env-file-if-exists=.env.local scripts/check-bundle.mjs` |
| Whole site in a real browser | `node --env-file-if-exists=.env.local scripts/browser-check.mjs docs/evidence/phase-N` |
| Only the match page: steps 12 to 16 (about 110 s; it plays a stream when a match is live) | add `--match` |
| Only the home page: steps 1 to 7 and 28, no stream opened (about 60 s) | add `--home` |
| Only the page-load step (about 35 s) | add `--load` |
| Only steps 17 and later | add `--pages` |
| Only step 26, Dota 2 game details (about 40 s) | add `--details` |
| Steps 24 and 27 with a saved busy hour, 19 live (about 90 s) | add `--busy` (with `--load` too: step 24 only) |
| Only step 29, the stream before and after a match (about 30 s) | add `--around` |
| Only step 30, the maps of a big finished CS2 match, from Cito (about 30 s) | add `--cs2` |
| A CSS change leaves every page looking the same (Phase 11): save the pages from one build, then compare after another build | `node --env-file-if-exists=.env.local scripts/css-same.mjs snap <dir>` (after `npm run build`; reuse the first folder's `pages.json` in the second), then `node scripts/css-same.mjs compare <before> <after> <out>` |
| Team colours read from their logos again (about 16 PandaScore calls; writes `lib/team-hues.json`) | `node --env-file-if-exists=.env.local scripts/team-hues.mjs [folder for a sheet of 40 teams]` |
| Lighthouse, phone and desktop | `node --env-file-if-exists=.env.local scripts/lighthouse.mjs docs/evidence/phase-N`. **Paused until the site is live** (Collin, 2026-12-07); then run against the real address. |

The browser check exits 0 on a full pass, 2 when it passed but could not try something ("NOT TESTED"), 1 on a failure.

## Rules for this project

- **Never open `.env.local`.** It holds the PandaScore token. Scripts load it themselves with `--env-file-if-exists`. Never print the token.
- **PandaScore allows 1,000 calls an hour.** A whole browser check uses about 120, `--load` about 10, Lighthouse 4.
- **Cito allows 500 calls a month** (free plan, `CITO_API_KEY` in `.env.local`, never printed). The site keeps Cito's answers in Next's shared cache, so the browser check usually costs none: it prints the Cito calls the server made. Never call Cito in a loop or a test.
- **The whole browser check runs only before the site goes live (Collin, 2026-12-18: "Yeah that would be better").** At the gates and between them, run only the steps that cover the change (`--home`, `--match`, `--pages`, `--load`, `--details`, `--busy`, `--around`, `--cs2`) or a small check that opens no stream, and say which ran. The whole check takes about 15 minutes and 120 PandaScore calls, and plays streams (muted since 2026-12-18 by `--mute-audio`).
- **Port 3210** is used by the browser check and by Lighthouse. Run one at a time. Both need a fresh `npm run build` first.
- **Port 3000** is the dev server. If one is already running, do not start a second.
- A server started from Git Bash survives `kill`. Start and stop servers from a Node script, as the check scripts do.
- The hidden test browser is Edge, started locked down so it does not sign in or sync. The flags are in `scripts/browser-check.mjs`. Keep them.
- Commit and push only when asked.

## Where things live

- `lib/*.ts`: the rules, as plain functions with tests beside them (`home.ts` for the home page, `page-rules.ts` for team, player, and event pages, `following.ts`, `match-page.ts`). Put logic here, not in components.
- `lib/pandascore/`: the only code that talks to PandaScore. `lib/cache.ts` keeps answers so visitors share calls.
- `lib/opendota/`: the only code that talks to OpenDota (Dota 2 drafts and heroes, since Phase 7b). No key, but 3,000 calls a day for the whole server: its guard stops at 2,500.
- `lib/cito/`: the only code that talks to Cito (maps and player stats of finished top-tier CS2 matches, since 2026-12-11). It uses `unstable_cache`, not `lib/cache.ts` alone: 500 calls a month cannot be spent once per server instance. Its answers are never saved in the repository (terms); its tests use made-up answers.
- `app/api/`: the site's own data routes. Browsers only ever call these.
- `components/`: client components. `Home.tsx` loads the home page's data and hands it down.
- `fixtures/pandascore/`: saved real answers, used by the tests.
- `fixtures/live-busy.json`: a busy hour (19 live) for the browser check's `--busy` and step 27. Real matches made live by `scripts/make-busy-live.mjs`.
- `docs/evidence/phase-N/`: screenshots and check outputs for each gate.
- `docs/design-review/`: the design review and its drawn page.
- `mockups/`: the approved look, as static pages.

## Things that are easy to break

Phase 12 (the refined look, 2026-12-27) has changed every page. Where a line below disagrees with these, these are right:

- **Live is always a circle (`LiveDot`, `.lv-dot`), and only live is** (Collin, 2026-12-26). Red (`#FF4F5C`) is for live and the open tab, nothing else.
- **Live now is the big card and at most four rows** (`LIVE_ROOM`, the same on a phone), then the 48px line. Its rows and the schedule's are one component, `components/MatchRow.tsx`; bigger matches have the class `lc`, smaller ones `low`. The big card is 328px tall, 290px on a phone, and so is its placeholder.
- **Team colours come from `lib/team-hues.json`, on the server** (`Competitor.hue`). A team not in it is read from its logo already on the page (`useTeamColors`), with no extra download. `lib/team-color.ts` keeps white text at 4.5:1 or more on every colour: change a lightness there and run its tests.
- **A full load opens from the centre line** (`useOpening`, `.opening`, `.hero.open`, `.row.part`). It plays once, never on a refresh of the data, and nothing keeps moving after it but the live ring. While it waits, the schedule is hidden until Live now is in, or it jumps down the page when live rows arrive.
- **The score, the dash and the dividing line never move under the mouse** (Collin, 2026-12-26: the dash "starts to crash into the numbers").
- **A row's two outer columns stay equal in width**, or its centre leaves the page's centre line.
- **The match page's header is 288px tall, 232px on a phone, and so is its placeholder** (`.mskel`). Its games are blocks (`.strip`, `.gp`), not a table: a game's time holds still under the mouse (Collin, 2026-12-26). Each block stands in a `.gp-at`, which is what slides in: a block turns from a `div` into a button when its details arrive, and would slide in again if it moved itself.
- **A finished match opens with its first game's details**, and `.mgrid[data-wait]` hides what is below until they are in (4 seconds at most), so nothing moves. Steps 26 and 30 hold the details back and check it.
- **A pressed match grows into its page and shrinks back (`components/grow.ts`).** It finds the same parts by class in a row (`MatchRow`, `Mini`), the big card (`LiveSection`) and the header (`MatchView`): rename one of those classes and that part stops travelling. It never runs on the browser's own Back, or with reduce motion on. Step 28 checks it both ways.
- **The home page's Events title stands level with Live now's**; the pane has no card.
- **The page's first two lists are asked for by the script in the page's head** (`ASK_EARLY` in `lib/early.ts`, speed step, 2026-12-27), and `getJson` picks the answers up. It must ask for exactly the addresses `components/Home.tsx` asks for, or each list is loaded twice: `lib/early.test.ts` checks it.
- **Vercel's network keeps the live and day lists 10 seconds and the events 60** (`shared` in `lib/share.ts`), good answers only. With it the server keeps the live list 20 seconds, not 30, so a score still changes within the brief's 60. Raise one of these and the sum breaks.
- **A logo loads only near the screen** (`useNear` in `lib/use-near.ts`: 600px on a phone, 1,400px on a wide screen), not by the browser's `loading="lazy"`, which took the whole schedule at once. An `img` with no `src` yet is one that is waiting.
- **The big card's top line (the event's name) is not part of the opening.** It is the biggest line of text on a phone, so Lighthouse times the page by it: faded in, it cost 2 seconds.
- **The team, player and event pages share one header** (`PageHead` in `components/PageParts.tsx`, classes `.phead.k-team`, `.k-player`, `.k-event`: a bare `.player` is the video's class). Left the page's subject, right `HeadMatch`, the match that matters now (live, else next, else the last result), a link to it. It is 288px tall; on a phone at least 348px, an event 332px, a player 360px. Its placeholder (`.mskel.pg`) has the same heights: change both together.
- **A row or a name that leads to a team, player or event is a `PageLink`** (`components/PageLink.tsx`) with what the list knows about it (`teamStub`, `playerStub`, `eventStub`), so the page's header is drawn at once and grows out of the row. `[data-grow]` marks the row around a name, `[data-g=name]` the name that travels, `data-to` the home page's row an event shrinks back into. In `growPage`, measure everything before the first `animate()`: the header's own shift was once counted twice.
- **A link above a row's own link (`.mlink`) needs its z-index on the part that moves under the mouse** (`.sinfo`, `.tn`), not on the link inside: a transform makes a layer, and the link was stuck under the row's button as soon as the mouse was on the row. `.sinfo` lets presses through (`pointer-events`), its links do not.
- **The event page has no Teams card beside a table**: the standings name every team, and a row opens its players over the page (`.sr`, `LineupCard`). A bracket, or a stage with no table yet, has the list (`.tm`). Stages are blocks (`.stg .gp`) in the order played, groups by letter (`stageOrder`). Round marks come from match names (`stageRounds`); where they give no round, the column says "Played", not "Rounds".
- **The event's matches come in whole days** (`stageDays`, `daysFor`): what is on and next, then a button for the results, a day at a time.
- **A player's photo stands out of the header only when it is a cut-out** (`lib/cutout.ts` reads its transparency); any other sits in a frame, and with none the first letter of the name stands there.


- **What is saved in the browser is applied before the first paint.** Hide scores (while it is on) and the room for the Your teams rows are set on `<html>` by the small script in `app/layout.tsx`. The same sums are in `lib/use-following.ts`. Change both together. The site is dark only since 2026-12-16 (Collin): no theme is stored or applied.
- **Your teams is off the home page for now (2026-12-16), its code kept.** `components/Home.tsx` says how to bring it back; the browser check has its own `YOUR_TEAMS`. Following itself is switched off too (below).
- **Events is one pane, Ongoing then Upcoming (Phase 11, 2026-12-17).** Both lists are asked for with the page, and Upcoming waits for Ongoing, so an event still under way never shows in Upcoming for a moment. Each section is `[data-section=ongoing]` / `[data-section=upcoming]` in `.s-events`, with its rows (`.erow`, the sub-line `.eline`) or one `.quiet` line. Ongoing never says "N live". The rules are `eventRows` and `upcomingEvents` in `lib/home.ts`; step 2 checks both sections against the data. The Finished list is gone (`?when=finished` answers 400). On desktop the pane starts 52px down, level with the featured card: change it with Live now's title.
- **Following is switched off for now (Phase 11, 2026-12-17), its code kept.** `FOLLOWING` in `lib/use-following.ts` says how to bring it back; the browser check has its own `FOLLOWING`. While it is off, `useFollowing()` answers an empty list, `changeFollowing` does nothing, and `Star`, `StarButton` and `FollowChip` draw nothing; a list saved earlier stays in the browser unread. The check fails on any star or Follow button on any page it opens.
- **Hide scores is switched off for now (Phase 9b), its code kept.** `HIDE_SCORES` in `lib/hide-scores.ts` says how to bring it back; the browser check has its own `HIDE_SCORES`. When it is on, it must hide every score, winner, game result, and game number on every page: a new place that shows any of these must ask `useHideScores()`, even while it is off, so it comes back whole. Step 22 searches every page for leaks. Kill counts count as results: the Dota 2 details are not even asked for while the switch is on (step 26).
- **Placeholders are as tall as what replaces them**, so the page does not jump while loading. Step 24 measures this on the home page, step 13 on a match page opened by its address, step 17 on event pages. If a card changes size, change its placeholder.
- **Live now shows a fixed amount** (`LIVE_ROOM` and `liveRoom` in `lib/home.ts`, since Phase 7c). The rest waits behind one 48px line, so a busy hour does not push the page down. A followed match always shows. Step 27 checks it with a saved busy hour.
- **Live now holds more than live matches (2026-12-09).** `onAir` in `lib/home.ts` adds pre-shows (status "upcoming") and post-shows ("finished") around a match's stream. Anything that counts live matches (the game tabs, the note, `liveCounts`) must still ask for `status === 'live'`, not take the length of the list. Live now waits for today's list as well as the live list, so those cards do not arrive late and push the page down. Step 29 checks it with made-up times on real matches.
- **The word "tier" is never shown (Collin, 2026-12-09).** The data keeps it for ordering. Say "bigger" or "smaller" instead. The browser check fails if the word shows.
- **The featured card has no "Watch live" button (Collin, 2026-12-11).** A tap on the card itself notes the press (`view.watch`; its link carries `data-watch`) when the stream plays inside our page, so the match page starts it. Steps 12 and 29 tap the card.
- **In JSX, put `key` before a `{...spread}`.** After a spread the compiler falls back to `createElement`, and React then warns about keys on the element's own children (only in the dev server, so the browser check cannot see it).
- **Lighthouse times "the biggest thing drawn".** A shadow filter on a picture makes it count as much bigger, and a picture that needs match data arrives late. So decoration is never a picture or a filter on one: the team light behind big logos and the weave on live cards are CSS layers (`::before`, `::after`). The story is in `docs/BRIEF.md`, "Changes during Phase 7". (The faint giant logos, once painted on a canvas for this reason, were removed in Phase 9.)
- **Nothing that loops may animate a property the browser has to repaint (2026-12-18).** The live dot's ring animated a box-shadow: while a match was live, a slowed phone repainted the page about 950 ms of every second, and Lighthouse's phone score fell to 77 on the live site. The ring is now its own layer (`.pulse::after`) that grows and fades: transform and opacity only, moved by the compositor. A looping animation changes transform or opacity, nothing else. `trace-home.mjs`-style tracing (Tracing domain, CPU slowed 4x) shows such a loop as paint work every second.
- **Motion never runs on the first paint (Phase 9d).** Scores pop only when they change, lists fade in only after a pick (`useMoved`), and a page fades in only when it arrives by a page change (`Main`). Page changes move the real page, not view transitions: their pictures of a tall page showed squashed on Collin's screen. Fading in the featured card or Your teams would delay what Lighthouse times. Every animation stops under reduce motion (the last rule in `globals.css`). The pieces are in `components/Motion.tsx`; step 28 checks them.
- **The site's own CSS rules sit in `@layer components`, below Tailwind's classes (Phase 11 step 6, 2026-12-18).** They are the rules a class cannot carry: the team light and weave (`.wash`), logos (`.lg`), game tiles (`.gi`), the pulse, placeholders, the bracket's tree, the motion, and the parts of switched-off features (stars, Your teams, the Hide scores switch), kept so those come back whole. A class on an element always beats them; CSS outside any layer would beat every class, so nothing goes outside a layer. Tailwind's reset (preflight) and shadcn's base rules are in `@layer base`, below everything. Tailwind makes a class from any matching word in `app/`, `components/` and `lib/`: a class name of the site's own must not be a Tailwind class, or Tailwind's wins (the star's ring is `star-ring`, the not-found link `textlink`, for that reason). Tailwind also adds its own `@keyframes spin`, `ping`, `pulse` or `bounce`, outside any layer, whenever that name is used: the site's pulse is named `live-ring`. A CSS change is proved with `scripts/css-same.mjs`; one that also changes class names on elements, by drawing the new build's pages with the old CSS and the new (compare the new snapshot first).
- **The team, player and event pages are in the same look (Phase 11 step 5, 2026-12-17, no drawing).** (Since Phase 12 their parts are in `components/PageParts.tsx`: `PageFrame`, `Back`, `PageHead`, `HeadMatch`, `Part`, `SideRow`, `MatchList`, `Roster`, `EventList`, `Waiting`; their styles are plain CSS in `@layer components`, at the end of `globals.css`.)
- **React must not reuse a placeholder's box for what replaces it (2026-12-17).** An event stage's placeholder (`.skel`, a shimmering layer of its own) was kept by React as the stage's grid, and the browser counted it as moving from the top of its layer to the page: 0.3 layout shift on a cold event, with nothing seen to move. It has its own `key` now; so has Live now's placeholder (2026-12-26: 0.19 on a phone when nothing was live or next). A placeholder swapped for a box of the same tag in the same place needs one.
- **No list says "Show all" (Collin, 2026-12-17: "I don't like having to make so many clicks").** A team's Results and a player's Recent matches start with 10 rows and grow as their end scrolls near (`useGrow` in `lib/use-grow.ts`, an empty element after the last row watched by the browser's IntersectionObserver); "After that", the event's teams, the home page's Events pane and schedule show everything. A list that grows must be the last thing in its column, or it keeps what is below out of reach. The browser check fails on any "Show all" button on any page it opens.
- **Match rows on the team and player pages are two lines (`SideRow`, Collin, 2026-12-17).** Left the W/L square (green or red, `WL` in `components/PageParts.tsx`, colours `--win-green` and `--loss-red`; the Last 5 marks share it), Live, or the day and the time; middle the opponent and under it "Event · Stage" (the event a link above the row's own link); right the score or the format, and under it the date. There are no event headings between rows. A player's match for an earlier team names both sides (`.srow.both`, no mark). Since Phase 12 it is one row with the teams' colours under the mouse, and the event's matches are the narrow rows of `Mini`.
- **A team's players on the event page open in a pop-over (Collin, 2026-12-17).** Base UI's Popover (`components/ui/popover.tsx`): the row's overlay button is its trigger, the card is drawn at the end of `<body>` (find it by `[data-lineup=<team id>]`, not inside the row), it closes on a tap outside or Esc, and nothing on the page moves. Step 17 checks all of this at 1440px and 360px.
- **Step 17 takes smaller events in a quiet week (2026-12-17).** When too few bigger events on now have their teams listed, it uses the smaller ones, biggest first; then a missing standings table or bracket is NOT TESTED, not a failure. Step 19 opens the known team's page itself (step 18 used to, before following was switched off).
- **A Tailwind class written against a `${` in a template string is never built (2026-12-17).** Tailwind reads `max-md:min-h-[254px]${up ? ...}` as one unknown word and makes no rule, with no warning. Leave a space before every `${`, or use `cn()`.
- **Working out a team's colour downloads its logo again (`useWash`, `lib/logo-tone.ts`).** Ask for it only where a card shows it: the schedule's live rows pass `fetch` off and use the colours Live now has worked out; with it on they doubled the home page's images (Phase 11, 2026-12-17).
- **A tab title must be in the form the browser reads back (`tabTitle` in `lib/use-title.ts`).** The hook puts its title back whenever the title changes; a name with a leading, trailing or double space never matched and froze the page (2026-12-17).
- **A game tile inside a line of text (`.gi.in`) is pinned to the line's top.** The sub-lines it sits in hide what spills past them (for their "…"), so a tile hanging below the line gets its bottom cut off (Phase 9). The tiles' colours are in `globals.css`, the game's class in `GAMES` (`lib/home.ts`), the logos in `components/GameMark.tsx`.
