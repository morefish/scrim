# Scrim: a fresher look, same layout (design brief, Phase 9)

You are restyling a website that is built, working, and live. **Keep the layout. Change the look.**

## The product

"Scrim" is a live scores website for esports: the idea of Apple's Sports app, applied to esports. Every major game on one page (Dota 2, CS2, League of Legends, Valorant, and more). It is for one person and about twenty friends. Desktop first (1280px and wider); it must also work at 360px. Dark first, with a light theme.

Principles the owner approved:

1. The score in one second.
2. Favorites first.
3. One timeline across games.
4. Quiet: no ads, no news, little small text.
5. Not a clone of Apple Sports: its own look.

## What the owner said

- **"New style, same layout."**
- What bothers the owner about today's look: **"Too plain"** and **"Just want fresher".**
- An earlier round was rejected for being dense, small, and "gamer" styled (neon, angular HUD clutter). Today's look was approved for its **big scores, large team logos, a soft glow of each team's colors, and little small text**. Keep those strengths; make it feel fresher, with more character and polish, still calm and easy to read.
- Two ideas to try:
  1. **The game's icon next to each event and match** (beside the "CS2" / "Dota 2" label), so the game is clear at a glance. Logos are in `icons/` for five games (from Simple Icons). Every other game gets a neutral badge of the same size showing its short code ("CoD", "OW", "RL", "R6", "MLBB", …). Design both so they sit together well.
  2. **A logo mark for the name "Scrim"**: next to the wordmark in the header, and also used alone as the 32px browser-tab icon. Original, simple, works in one color, and readable at 16px. Not a copy of any game's or team's logo.

## Keep exactly

- **The layout**: every section where it is today (see `screens/`). Header: wordmark, search, the "Hide scores" switch, the theme button. Game tabs with live counts. "Live now": a featured match card, then at most 2 more cards and at most 3 "Also live" rows, then a line "13 more live · CS2 9 · Dota 2 3 · Valorant 1" that opens the rest. A right column with "Your teams" and "Big events". The schedule below Live now.
- **All the data shown.** Do not invent anything; use `data/` and the screenshots.
- **Heights that stop the page from jumping while it loads**: the featured card is 388px tall on a desktop and 440px on a phone; the "more live" line is 48px; "Also live" rows 46px; schedule rows 56px. If your design needs a different height, keep it fixed and say so in `notes.md`.
- **No CSS `filter` or `drop-shadow` on logo images** (a speed tool counts a shadowed logo as a much bigger picture). Glows are separate layers (gradients) behind the logo.
- **"Hide scores"**: scores become "vs", and nothing shows a result, a winner, or which game of a series is being played.
- **Text contrast**: at least 4.5 to 1 for normal text, 3 to 1 for large text, in both themes.
- Motion only where it helps, and none under `prefers-reduced-motion`.

## Change (this is the job)

Colors, typeface (one or two Google Fonts families), card and row treatment, how logos are framed, backgrounds and texture, the game icons, the logo mark, small motion. Both themes.

## In this project

- `screens/`: today's site, real data. `busy-*`: the home page at a busy hour (19 live), desktop, phone, light, and opened. `home-*`: the home page at a quiet hour. `following-*`: with followed teams. `match-*`: match pages (live, finished, not started). `details-*`: a finished Dota 2 game opened to its draft. `team-*`, `player-*`, `event-*`: the other pages. `hide-home.png`: "Hide scores" on. `search-desktop.png`: search.
- `data/live-busy.json`: the 19 live matches shown in `busy-*` (real teams, real logo addresses that load from PandaScore's image server). `data/day.json`: a real day of the schedule. `data/events.json`: real events for "Big events".
- `icons/`: game logos (CS2 = `counterstrike.svg`, Dota 2 = `dota2.svg`, `leagueoflegends.svg`, `valorant.svg`, `pubg.svg`).
- `site/globals.css`: the whole stylesheet today. `site/components/*.tsx` and `site/layout.tsx`: the real markup and class names.

## Deliverables

1. **`home.html`**: the home page in the new look, at the busy hour of `busy-desktop.png` (featured match, 2 more cards, 3 "Also live" rows, the "13 more live" line), with "Your teams" in its first-visit state, "Big events", and the schedule. Plain HTML and CSS (a little script only for the theme button and the "Show" line). **Reuse the real class names and markup from `site/components/`** wherever you can, so it can be moved into the site with little work. It must:
   - look finished at 1440px in a browser: no device frames, no side-by-side options, no notes on the page;
   - work at 360px in the same file (on a phone the featured card is followed only by the "18 more live" line);
   - switch to the light theme with the theme button (`data-theme="light"` on `<html>`, as the site does).
2. **`logo.svg`**: the logo mark alone, one color (`currentColor`).
3. **`notes.md`**: what changed and why; the fonts; the color tokens for both themes with their contrast ratios on their backgrounds; every height you changed; how the game icons and badges work; anything you would carry to the match, team, player, and event pages.

## Rules

- No frameworks, no build steps.
- No new features, sections, or pages beyond the two ideas above.
- Do not move sections.
- Be specific in `notes.md`: real class names, real numbers.
