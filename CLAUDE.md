# Esports Tracker (working name "Scrim")

A website that shows live, recent, and coming esports matches across about 15 games, with followed teams first. Data comes from PandaScore.

## Start here

1. Read `docs/BRIEF.md` (the agreed plan) and `PROGRESS.md` (where the work stands). Do this before anything else.
2. Work one phase at a time. Stop at each gate with evidence, and wait for the OK.
3. When the work drifts from the brief, update the brief and say so.
4. `AGENTS.md` still applies: this Next.js is newer than you know. Read `node_modules/next/dist/docs/` before writing Next-specific code.

## Stack

Next.js 16 (App Router), React 19, TypeScript (strict), TanStack Query 5, Vitest. Plain CSS in `app/globals.css`. No other packages: ask before adding one.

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
| Lighthouse, phone and desktop | `node --env-file-if-exists=.env.local scripts/lighthouse.mjs docs/evidence/phase-N` |

The browser check exits 0 on a full pass, 2 when it passed but could not try something ("NOT TESTED"), 1 on a failure.

## Rules for this project

- **Never open `.env.local`.** It holds the PandaScore token. Scripts load it themselves with `--env-file-if-exists`. Never print the token.
- **PandaScore allows 1,000 calls an hour.** A whole browser check uses about 120, `--load` about 10, Lighthouse 4.
- **Port 3210** is used by the browser check and by Lighthouse. Run one at a time. Both need a fresh `npm run build` first.
- **Port 3000** is the dev server. If one is already running, do not start a second.
- A server started from Git Bash survives `kill`. Start and stop servers from a Node script, as the check scripts do.
- The hidden test browser is Edge, started locked down so it does not sign in or sync. The flags are in `scripts/browser-check.mjs`. Keep them.
- Commit and push only when asked.

## Where things live

- `lib/*.ts`: the rules, as plain functions with tests beside them (`home.ts` for the home page, `page-rules.ts` for team, player, and event pages, `following.ts`, `match-page.ts`). Put logic here, not in components.
- `lib/pandascore/`: the only code that talks to PandaScore. `lib/cache.ts` keeps answers so visitors share calls.
- `app/api/`: the site's own data routes. Browsers only ever call these.
- `components/`: client components. `Home.tsx` loads the home page's data and hands it down.
- `fixtures/pandascore/`: saved real answers, used by the tests.
- `docs/evidence/phase-N/`: screenshots and check outputs for each gate.
- `docs/design-review/`: the design review and its drawn page.
- `mockups/`: the approved look, as static pages.

## Things that are easy to break

- **What is saved in the browser is applied before the first paint.** The theme, Hide scores, and the room for the Your teams rows are set on `<html>` by the small script in `app/layout.tsx`. The same sums are in `lib/use-following.ts`. Change both together.
- **Hide scores must hide every score, winner, game result, and game number on every page.** A new place that shows any of these must ask `useHideScores()`. Step 22 of the browser check searches every page for leaks.
- **Placeholders are as tall as what replaces them**, so the page does not jump while loading. Step 24 measures this. If a card changes size, change its placeholder.
- **Lighthouse times "the biggest thing drawn".** A shadow filter on a picture makes it count as much bigger, and a picture that needs match data arrives late. Decoration is drawn on a canvas for this reason (`Ghost` in `components/Logo.tsx`). The story is in `docs/BRIEF.md`, "Changes during Phase 7".
