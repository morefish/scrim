# Esports Tracker (working name "Scrim")

A website that shows live, recent, and coming esports matches across nine games (`GAMES` in `lib/home.ts`), with followed teams first. Data comes from PandaScore; OpenDota (Dota 2) and Cito (big CS2 matches) add in-game details.

## Start here

1. Read `docs/BRIEF.md` (the agreed plan) and `PROGRESS.md` (where the work stands). Do this before anything else.
2. Work one phase at a time. Stop at each gate with evidence, and wait for the OK.
3. When the work drifts from the brief, update the brief and say so.
4. `AGENTS.md` still applies: this Next.js is newer than you know. Read `node_modules/next/dist/docs/` before writing Next-specific code.

## Stack

Next.js 16 (App Router), React 19, TypeScript (strict), TanStack Query 5, Vitest. Styles in `app/globals.css`: on the branch `redesign` (Phase 11, since 2026-12-17) Tailwind CSS v4 (its Turbopack loader in `next.config.ts`) and shadcn/ui on Base UI (`components.json`, `lib/utils.ts`, the `@/` alias; packages `cn`, `class-variance-authority`, `lucide-react`, `tw-animate-css`, and `shadcn` for adding components), with the old plain CSS kept in the layer `legacy` while the pages are rebuilt; on `main`, plain CSS. Fonts through `next/font` (Big Shoulders and Instrument Sans, since Phase 9). Country flags from `flag-icons` (MIT, since 2026-12-08; its styles are imported by `components/Flag.tsx` only, so the home page does not load them). No other packages: ask before adding one.

## Commands

| What | Command |
|---|---|
| Type-check | `npx tsc --noEmit` |
| Tests | `npx vitest run` |
| Build | `npm run build` |
| Key is in no file sent to browsers | `node --env-file-if-exists=.env.local scripts/check-bundle.mjs` |
| Whole site in a real browser | `node --env-file-if-exists=.env.local scripts/browser-check.mjs docs/evidence/phase-N` |
| Only the page-load step (about 35 s) | add `--load` |
| Only steps 17 and later | add `--pages` |
| Only step 26, Dota 2 game details (about 40 s) | add `--details` |
| Steps 24 and 27 with a saved busy hour, 19 live (about 90 s) | add `--busy` (with `--load` too: step 24 only) |
| Only step 29, the stream before and after a match (about 30 s) | add `--around` |
| Only step 30, the maps of a big finished CS2 match, from Cito (about 30 s) | add `--cs2` |
| A CSS change leaves every page looking the same (Phase 11): save the pages from one build, then compare after another build | `node --env-file-if-exists=.env.local scripts/css-same.mjs snap <dir>` (after `npm run build`; reuse the first folder's `pages.json` in the second), then `node scripts/css-same.mjs compare <before> <after> <out>` |
| Lighthouse, phone and desktop | `node --env-file-if-exists=.env.local scripts/lighthouse.mjs docs/evidence/phase-N`. **Paused until the site is live** (Collin, 2026-12-07); then run against the real address. |

The browser check exits 0 on a full pass, 2 when it passed but could not try something ("NOT TESTED"), 1 on a failure.

## Rules for this project

- **Never open `.env.local`.** It holds the PandaScore token. Scripts load it themselves with `--env-file-if-exists`. Never print the token.
- **PandaScore allows 1,000 calls an hour.** A whole browser check uses about 120, `--load` about 10, Lighthouse 4.
- **Cito allows 500 calls a month** (free plan, `CITO_API_KEY` in `.env.local`, never printed). The site keeps Cito's answers in Next's shared cache, so the browser check usually costs none: it prints the Cito calls the server made. Never call Cito in a loop or a test.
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

- **What is saved in the browser is applied before the first paint.** Hide scores (while it is on) and the room for the Your teams rows are set on `<html>` by the small script in `app/layout.tsx`. The same sums are in `lib/use-following.ts`. Change both together. The site is dark only since 2026-12-16 (Collin): no theme is stored or applied.
- **Your teams is off the home page for now (2026-12-16), its code kept.** `components/Home.tsx` says how to bring it back; the browser check has its own `YOUR_TEAMS`. The stars stay, and followed teams and events still come first.
- **The Events card's tabs reuse the schedule's day buttons (`.days`, `.day`, 2026-12-16).** The browser check's plain `.day` lookups find the schedule's because it comes first in the page: scope new ones (`.sched`, `.s-events`). Upcoming and Finished are asked for only once their tab opens; their rules are `upcomingEvents` and `finishedEvents` in `lib/home.ts`, and step 2 checks them against the data.
- **Hide scores is switched off for now (Phase 9b), its code kept.** `HIDE_SCORES` in `lib/hide-scores.ts` says how to bring it back; the browser check has its own `HIDE_SCORES`. When it is on, it must hide every score, winner, game result, and game number on every page: a new place that shows any of these must ask `useHideScores()`, even while it is off, so it comes back whole. Step 22 searches every page for leaks. Kill counts count as results: the Dota 2 details are not even asked for while the switch is on (step 26).
- **The Dota 2 details panel sits in the Games table's first cell.** It must never set the table's width (`width:0;min-width:100%`), or on a phone the card cuts off its right side while the page itself does not scroll. Step 26 measures the table against its card. The CS2 map panel (`MapDetail`) is drawn the same way; step 30 measures it.
- **A big finished CS2 match keeps a second line in each Games row** (`.gmap`, empty until Cito's maps arrive), so the table does not grow when they do. Step 30 holds the maps back and checks nothing moved.
- **Placeholders are as tall as what replaces them**, so the page does not jump while loading. Step 24 measures this. If a card changes size, change its placeholder. The featured card's slot is 413px (room for a team name on two lines), and 458px on phones (three lines).
- **Live now shows a fixed amount** (`LIVE_ROOM` and `liveRoom` in `lib/home.ts`, since Phase 7c). The rest waits behind one 48px line, so a busy hour does not push the page down. A followed match always shows. Step 27 checks it with a saved busy hour.
- **Live now holds more than live matches (2026-12-09).** `onAir` in `lib/home.ts` adds pre-shows (status "upcoming") and post-shows ("finished") around a match's stream. Anything that counts live matches (the game tabs, the note, `liveCounts`) must still ask for `status === 'live'`, not take the length of the list. Live now waits for today's list as well as the live list, so those cards do not arrive late and push the page down. Step 29 checks it with made-up times on real matches.
- **The word "tier" is never shown (Collin, 2026-12-09).** The data keeps it for ordering. Say "bigger" or "smaller" instead. The browser check fails if the word shows.
- **The featured card has no "Watch live" button (Collin, 2026-12-11).** A tap on the card itself notes the press (`view.watch`; its link carries `data-watch`) when the stream plays inside our page, so the match page starts it. Steps 12 and 29 tap the card.
- **An event stage starts with its Teams card (2026-12-11), drawn before the stage loads** (the lineups come with the event), so nothing above the placeholder moves. A team row is a button laid over the row; the name is a link above it, to the team page. Step 17 opens one and measures how much the event page moves.
- **In JSX, put `key` before a `{...spread}`.** After a spread the compiler falls back to `createElement`, and React then warns about keys on the element's own children (only in the dev server, so the browser check cannot see it).
- **Lighthouse times "the biggest thing drawn".** A shadow filter on a picture makes it count as much bigger, and a picture that needs match data arrives late. So decoration is never a picture or a filter on one: the team light behind big logos and the weave on live cards are CSS layers (`::before`, `::after`). The story is in `docs/BRIEF.md`, "Changes during Phase 7". (The faint giant logos, once painted on a canvas for this reason, were removed in Phase 9.)
- **Motion never runs on the first paint (Phase 9d).** Scores pop only when they change, lists fade in only after a pick (`useMoved`), and a page fades in only when it arrives by a page change (`Main`). Page changes move the real page, not view transitions: their pictures of a tall page showed squashed on Collin's screen. Fading in the featured card or Your teams would delay what Lighthouse times. Every animation stops under reduce motion (the last rule in `globals.css`). The pieces are in `components/Motion.tsx`; step 28 checks them.
- **Tailwind and the old styles share one file (Phase 11, branch `redesign`).** The old rules are inside `@layer legacy`, below Tailwind's classes; CSS outside any layer would beat every Tailwind class. Tailwind makes a class from any matching word in `app/`, `components/` and `lib/`: an old class name that is also a Tailwind class would now lose to Tailwind's, so `ring` and `inline` are kept out (`@source not inline`), and a new old-style class must not be a Tailwind name. Tailwind also adds its own `@keyframes spin`, `ping`, `pulse` or `bounce`, outside any layer, whenever that name is used: the site's pulse is named `live-ring` for that reason. Tailwind's reset and shadcn's base rules wait for step 6, when the old styles go.
- **A tab title must be in the form the browser reads back (`tabTitle` in `lib/use-title.ts`).** The hook puts its title back whenever the title changes; a name with a leading, trailing or double space never matched and froze the page (2026-12-17).
- **A game tile inside a line of text (`.gi.in`) is pinned to the line's top.** The sub-lines it sits in hide what spills past them (for their "…"), so a tile hanging below the line gets its bottom cut off (Phase 9). The tiles' colours are in `globals.css`, the game's class in `GAMES` (`lib/home.ts`), the logos in `components/GameMark.tsx`.
