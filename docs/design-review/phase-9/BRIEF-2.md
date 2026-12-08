# Scrim, round 2: the same brief, bolder

Read `BRIEF.md` first. Every rule in it still holds. This file only says what is different this time.

## Where round 1 landed

Round 1 is in this project: `home.html`, `logo.svg`, `notes.md`. The owner's answer: **"I like this one, but let's run a bolder second pass just to see some more options."**

So round 1 is kept as option A. Your job is option B: a clearly bolder take on the same page, so the owner can compare the two side by side. **Do not edit or overwrite round 1's files.**

Round 1 read as a careful refresh. At a glance it looks close to today's site. In particular, the game tiles (18px, grey) do not stand out, and the owner's first idea was that people should know the game "at a glance".

## Go further on

1. **Game icons that stand out.** This is the owner's own idea, so it should be obvious at a glance:
   - larger than round 1's 18px tile, wherever a game is named next to a match or an event;
   - each game in its own colour, so the colour alone starts to say "Dota 2" or "CS2". Give all 15 games a colour, not only the five with logos. The games, in tab order (label, then short code): CS2 (CS2, logo), LoL (LoL, logo), Dota 2 (Dota 2, logo), Valorant (VAL, logo), Call of Duty (CoD), Overwatch (OW), Rocket League (RL), R6 Siege (R6), MLBB (MLBB), King of Glory (KoG), PUBG (PUBG, logo), StarCraft II (SC2), Wild Rift (WR), EA FC (FC), Brood War (BW);
   - the game tabs at the top can carry the icons too;
   - the badge for the games with no logo should look as deliberate as a logo, not like a placeholder.
   - Watch for the clash: Dota 2 and Valorant are red, and red already means "live". Live must stay unmistakable.
2. **A signature accent colour for Scrim.** Today the page is greys plus live red. Pick one brand colour and use it with intent: the wordmark or mark, the selected tab, the main buttons, focus rings. It must not compete with live red or with team colours.
3. **Bolder cards.** More team colour and more depth on the live cards, and a clearer step from the featured card down to the smaller cards and rows. Still within the fixed heights.
4. **Type.** You may go further than round 1 with the display face for the name, titles, and scores, as long as scores stay readable in one second.
5. **A second logo mark.** Draw a new mark, different from round 1's half-circles and dot, with the same rules (one colour, readable at 16px, original, works as the browser-tab icon). The owner will pick between the two.

## Still not wanted

The earlier rejected round was dense, small, and "gamer" styled: neon, angular HUD shapes, clutter. Bolder here means **more colour, contrast, and confidence**, not more things on the page. Keep the big scores, large logos, the teams' soft glow, and little small text.

## Still fixed

- The layout, all the data, and the heights: featured card 388px desktop and 440px phone, the "more live" line 48px, "Also live" rows 46px, schedule rows 56px.
- No CSS `filter` or `drop-shadow` on logo images.
- "Hide scores" hides every score, result, winner, and game number.
- Text contrast at least 4.5 to 1 (3 to 1 for large text and for icons), in both themes. Check each game colour against the surfaces it sits on.
- No motion under `prefers-reduced-motion`.

## Deliverables (new file names, so round 1 stays)

1. **`home-2.html`**: the same page and data as round 1's `home.html` (the busy hour, desktop first, working at 360px, the light theme on the theme button).
2. **`logo-2.svg`**: the new mark alone, `currentColor`.
3. **`notes-2.md`**: what changed from round 1 and why; the fonts; colour tokens for both themes with contrast ratios; the colour and code for each of the 15 games, with their contrast; every height you changed; what carries to the other pages.
