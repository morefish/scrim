# Scrim, round 2: option B, the bolder pass

Three new files: `home-2.html` (the home page at the busy hour), `logo-2.svg` (the second mark), and these notes.

Round 1 (`home.html`, `logo.svg`, `notes.md`) is option A and was not touched. Same layout, same data, same fixed heights, same rules as `BRIEF.md`.

## The idea in one line

**Matchday.** A, by comparison, was a quiet refresh: a cool ink page with team light through a fine weave. B is louder in three ways:

- **One brand colour, Scrim lime.** It sits on the chrome: the mark, the chosen tab, and Watch live.
- **One colour for each of the 15 games.** Each game has its own solid tile, and the tiles are in the tab row too, so the tabs double as the colour key.
- **Live cards in their teams' colours.** The featured card splits into the two teams' colours, meeting at a dark well where the score sits in a tall stadium face.

Everything is still flat colour and soft light: no neon glow, no angular HUD shapes, no extra parts.

## What changed from round 1, and why

| Area | Round 1 (A) | Round 2 (B) | Why |
|---|---|---|---|
| Display face | Bricolage Grotesque | **Big Shoulders Display** (900 for scores, 800–900 for titles and names) | A tall condensed stadium face. Scores read in one second, and they get bigger in the same room (116px → 148px) |
| Section titles | "Live now", 28px | **"LIVE NOW", 36px capitals**, tracked .06em | Scoreboard lettering. Card titles stay sentence case (24px) |
| Brand colour | none (greys + live red) | **Scrim lime**, `oklch(.89 .17 128)`, always with ink on it | Owner's ask. Lime sits opposite live red and is the colour teams use least |
| Where lime is used | | The mark's tile, the chosen tab, Watch live, the "Hide scores" switch when on, and focus rings (lime on dark, deep olive on light) | Rationed to the chrome, so it never mixes with team colour inside cards |
| Game marks | 18px grey tile | **20–26px tiles, each in its game's colour, lit from above** (a top sheen and a bottom edge). Codes are set in the display face, as big as the tile allows | "Know the game at a glance." A code badge has the same shape, colour, and weight as a logo tile, so it reads as deliberate, not as a stand-in |
| Game tabs | Text | Each game tab carries its tile (20px); the five past the tenth wait behind "More" as in the site | The tab row becomes the key to the colours |
| Featured card (`.hero.wash`) | Two side glows behind a weave | **Two team-coloured halves** (`--team` 24%) with a **spotlight behind each logo** (`--spot` 52%). They meet at a **dark well** (`--mid`) behind the score. A **2px rim** in each side's colour, and a deep shadow tinted by both teams | "More team colour and more depth." The score sits on the calmest, darkest part, so it reads first |
| Smaller live cards (`.lc.wash.v`) | Corner glows | Each team's row is a **band of its own colour** running from the left edge under its logo and name. 40px logos, 42px scores | A clear middle step: colour by row, not by half |
| "Also live" rows | Grey 18px tile + code | 24px colour tile + code, 22px scores | The lightest step: colour only in the tile |
| Schedule rows | Bricolage scores | 26px display scores. The pressed day is inverted (ink on light, white on dark) | |
| Live | Red text on a tinted chip | The same, now a pill with a red hairline | Live keeps one form everywhere: red words, a pulsing dot, a pill. No game tile is ever a red pill |
| "13 more live" line | Two hanging card edges | "13 more live" in the display face; "Show" in its own small button | Bolder without new parts |
| Mark | Two half-discs and a dot | **A squared S cut from a rounded tile**: its middle bar is the score dash. Lime tile, ink S | A different idea from round 1. See "The mark" |
| Texture | 4px weave | None. The colour does the work | One decisive move per option: A has the weave, B has the colour |

Both options share the body face (Instrument Sans), the data, and the markup. Option B adds only the tile classes listed below and the new mark.

## Fonts

- **Big Shoulders Display** (Google Fonts, variable, wght 500–900), as `--font-d`. Used for:
  - the wordmark (38px, 900);
  - `.sec-h h2` (36px, 900, capitals);
  - `.card-h h2` (24px, 850);
  - `.side h3` team names (27px, 800);
  - scores: `.big` (148px), `.lc-t .s` (42px), `.sc` (26px), `.msc` (22px), `.tstat b.s`;
  - "13 more live" (19px);
  - the game codes in the tiles;
  - `.lg.ini` initials.
- **Instrument Sans** (variable, wdth 75–100, wght 400–700), as `--font`. Everything else, same sizes as round 1. The tab labels run at `font-stretch: 88%`, 14px, to make room for the tiles.

```ts
import { Big_Shoulders_Display, Instrument_Sans } from 'next/font/google';
const display = Big_Shoulders_Display({ subsets: ['latin'], weight: 'variable', variable: '--font-d', display: 'swap' });
const text = Instrument_Sans({ subsets: ['latin'], axes: ['wdth'], variable: '--font', display: 'swap' });
```

## Colour tokens

All tokens are `oklch()`; the hex values are for reference. Ratios use the WCAG 2 formula, with translucent layers blended onto their surface. The minimum is 4.5:1 for text and 3:1 for large text and icons.

### Dark (default)

| Token | Value | Hex | On `--bg` | On `--sf` |
|---|---|---|---|---|
| `--bg` | `oklch(.155 .02 258)` | `#070C15` | | |
| `--sf` | `oklch(.205 .024 258)` | `#101722` | | |
| `--sf2` | `oklch(.24 .026 258)` | `#18202C` | | |
| `--sf3` | `oklch(.305 .028 258)` | `#26303D` | | |
| `--tx` | `oklch(.975 .005 258)` | `#F5F7FA` | 18.19 | 16.67 |
| `--t2` | `oklch(.83 .02 258)` | `#BFC8D5` | 11.58 | 10.62 |
| `--t3` | `oklch(.73 .022 258)` | `#9FA8B6` | 8.18 | 7.50 (6.88 on `--sf2`) |
| `--live` | `oklch(.7 .2 21)` | `#FF5D66` | 6.54 | 5.99 (5.05 on its chip) |
| `--fav` | `oklch(.85 .15 84)` | `#FCC447` | | 11.22 |
| `--ac` (lime) | `oklch(.89 .17 128)` | `#BAF06D` | 14.63 (as a fill) | |
| `--on-ac` (ink on lime) | `oklch(.22 .05 135)` | `#102006` | 12.82 on lime | |
| `--ac-tx` (lime as a line or ring) | = `--ac` | `#BAF06D` | 14.63 | 13.41 |
| `--mid` (the score well) | `oklch(.165 .022 258)` | | `--tx` on it: 17.9 | |
| `--team` / `--spot` / `--row` | 24% / 52% / 34% | | strength of team colour: halves / behind logos / row bands | |

### Light (`data-theme="light"`)

| Token | Value | Hex | On `--bg` | On `--sf` |
|---|---|---|---|---|
| `--bg` | `oklch(.955 .01 258)` | `#ECF0F7` | | |
| `--sf` | `oklch(.997 .002 258)` | `#FDFEFF` | | |
| `--sf2` | `oklch(.972 .006 258)` | `#F3F6FA` | | |
| `--sf3` | `oklch(.915 .012 258)` | `#DEE3EB` | | |
| `--tx` | `oklch(.2 .03 258)` | `#0D1624` | 15.89 | 17.95 |
| `--t2` | `oklch(.42 .028 258)` | `#444E5D` | 7.42 | 8.38 |
| `--t3` | `oklch(.5 .025 258)` | `#5B6472` | 5.26 | 5.94 (5.53 on `--sf2`) |
| `--live` | `oklch(.53 .2 22)` | `#C51B32` | 5.15 | 5.82 (4.60 on its chip) |
| `--fav` | `oklch(.63 .13 74)` | `#B77B0F` | | 3.55 (a star: 3:1) |
| `--ac` (lime) | same as dark | `#BAF06D` | 1.17, so it always has an edge (next line) | |
| `--ac-edge` | `oklch(.58 .14 130)` | `#5E8A21` | 3.60 | |
| `--on-ac` | same as dark | `#102006` | 12.82 on lime | |
| `--ac-tx` (focus ring, lime as a line) | `oklch(.5 .13 135)` | `#40731A` | 5.02 | 5.67 |
| `--team` / `--spot` / `--row` | 20% / 40% / 28% | | | |

### Text on team colour

Measured on the brightest team colour on the page (NAVI yellow) and on Aurora teal.

| Pair | Dark | Light |
|---|---|---|
| Team name on its half, where the name sits (about 38% / 34% colour) | 5.41 yellow, 7.46 teal | 16.52, 13.59 |
| `--t2` at the card's edge (the stream line, the stage name) | 5.43, 6.65 | 7.96, 7.11 |
| `--tx` on a row band of a smaller card | 6.15, 8.22 | 16.74, 14.27 |
| `--tx` on a game pill (`.gm`, a solid mix of the well colour) | 16.49 | 17.78 |

## The 15 games

Each tile is a rounded square (radius 30%) with a soft sheen on top and a darker bottom edge.

- **Deep tiles** (lightness up to .57) carry white.
- **Light tiles** (`.lite`, lightness .73 and up) carry ink. On the light theme they also get a ring a step darker (`--gr`), so their edge holds at least 3:1 on white.
- **PUBG** keeps its own look: yellow on charcoal, with a yellow ring on the dark theme.
- **Logo or code:** five tiles draw the game's logo from `icons/`; the other ten show their code in Big Shoulders 900, at 52% of the tile (40% for four letters).

| # | Game | Class | Mark | Tile | Hex | On tile | Mark on tile | Tile on dark `--sf` | Tile on light `--sf` (ring) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | CS2 | `cs2` | logo | `oklch(.57 .125 78)` amber | `#9F6C00` | white | 4.54 | 3.94 | 4.50 |
| 2 | LoL | `lol` | logo | `oklch(.55 .085 222)` hextech blue | `#2C7C95` | white | 4.72 | 3.79 | 4.68 |
| 3 | Dota 2 | `dota2` | logo | `oklch(.535 .17 30)` brick red | `#BC392A` | white | 5.62 | 3.19 | 5.57 |
| 4 | Valorant | `val` | logo | `oklch(.77 .13 0)` rose | `#F78FB1` | ink | 8.23 | 8.14 | 2.18 (ring 5.46) |
| 5 | Call of Duty | `cod` | **CoD** | `oklch(.73 .07 112)` field khaki | `#A8AD79` | ink | 7.67 | 7.59 | 2.34 (ring 5.67) |
| 6 | Overwatch | `ow` | **OW** | `oklch(.77 .15 52)` orange | `#FE9652` | ink | 8.36 | 8.27 | 2.15 (ring 5.43) |
| 7 | Rocket League | `rl` | **RL** | `oklch(.75 .12 248)` sky blue | `#6DB4F6` | ink | 8.20 | 8.11 | 2.19 (ring 5.38) |
| 8 | R6 Siege | `r6` | **R6** | `oklch(.8 .012 250)` steel | `#B8BEC5` | ink | 9.70 | 9.60 | 1.85 (ring 4.77) |
| 9 | MLBB | `mlbb` | **MLBB** | `oklch(.53 .15 258)` royal blue | `#2D6AC1` | white | 5.36 | 3.35 | 5.31 |
| 10 | King of Glory | `kog` | **KoG** | `oklch(.54 .15 348)` plum red | `#AA437E` | white | 5.50 | 3.26 | 5.45 |
| 11 | PUBG | `pubg` | logo | `oklch(.3 .02 85)` charcoal, yellow mark `oklch(.87 .16 92)` | `#322D22` | yellow | 9.19 | 1.31 (yellow ring) | 13.52 |
| 12 | StarCraft II | `sc2` | **SC2** | `oklch(.53 .14 308)` deep violet | `#8252A9` | white | 5.64 | 3.18 | 5.59 |
| 13 | Wild Rift | `wr` | **WR** | `oklch(.82 .1 185)` mint teal | `#70D9CC` | ink | 10.81 | 10.69 | 1.66 (ring 4.40) |
| 14 | EA FC | `fc` | **FC** | `oklch(.53 .12 158)` pitch green | `#0E8050` | white | 4.97 | 3.60 | 4.93 |
| 15 | Brood War | `bw` | **BW** | `oklch(.78 .115 312)` lilac | `#D0A2ED` | ink | 8.67 | 8.58 | 2.07 (ring 5.20) |

Every mark and code clears 4.5:1 on its tile, the codes being text. Every tile, or its ring, clears 3:1 on both themes' cards.

**How the colours were chosen.** They nod to each game where it can be done without a clash:

- **Families:** the two StarCraft games share violet (deep for SC2, light for Brood War), and the two League games share blue-teal (deep for LoL, light for Wild Rift).
- **Spacing:** every pair is at least 0.097 apart in OKLab, the closest being LoL and MLBB.
- **The three colours the page already reserves:**
  - live red: Valorant is 0.115 away, Dota 2 0.17;
  - Scrim lime: the nearest game is Wild Rift, 0.159 away;
  - the favourite gold: Overwatch is 0.115 away. The gold only ever appears as a star.

**Keeping live unmistakable.** Valorant and Dota 2 are red games, and red means live. So:

- Valorant is **rose** (pinker and lighter than live), and Dota 2 is **brick** (darker and browner).
- Both are **filled squares with a logo**. Live is **red words with a pulsing dot in a pill**, never a filled square.
- The two never share a shape, so the pair "Dota 2" (tile) and "● GAME 2" (pill) on the same card reads as two different things.

In the site, the tile is one component (`GameMark`, as in round 1's notes) with a `tile` class per game: `cs2 lol dota2 val cod ow rl r6 mlbb kog pubg sc2 wr fc bw`, plus `lite` for the seven light tiles. Size comes from `--g`:

| Place | `--g` |
|---|---|
| Tabs | 20px |
| Sub-lines (`.gi.in`) | 22px |
| "Also live" | 24px |
| Card tags | 26px |

## The mark (`logo-2.svg`)

A rounded tile (radius 9 of 32) with a squared **S** cut out of it, one even-odd path, `fill="currentColor"`.

- **The S:** three straight bars joined by two round turns. The middle bar is the dash between two scores; the top and bottom bars are the two sides.
- **At 16px:** the bars are 2.75px thick and 1.5px apart, so the letter stays open.
- **Checked** in the render at 16, 24, 32, and 64px, on dark and on light.
- **Original:** it is not drawn from any game's or team's logo.

Uses:

- **Header:** a lime tile with an ink S (`.mark rect` / `.mark path`). On the light theme it gets a 1px `--ac-edge` rim.
- **Browser tab:** the same lime tile with an ink S, as the `data:` SVG in `home-2.html`'s `<head>`. In the site, save it as `app/icon.svg`.
- **Wordmark:** "scrim" in Big Shoulders Display 900, 38px (30px on a phone).

## Heights

The fixed heights all hold, and the render confirms the featured card:

| Part | Height | How |
|---|---|---|
| Featured card `.hero` | **388px** desktop, **440px** phone (both measured in the render) | The rim is now **2px** (was 1px), and the tag row is **26px** (was 24px). So padding `21px 26px` → **`20px 26px 18px`**, phone `15px 16px 17px` → **`14px 16px 14px`**. Each team name is a flex row whose line is exactly **25px**, so its star cannot stretch it |
| `.livemore` | **48px** | Unchanged. The "Show" button inside is 32px |
| `.mini` | **46px** | Unchanged. The 24px tile and 22px scores fit inside |
| `.row` | **56px** | Unchanged. 26px scores |
| `.tph` / `.tps` / Big events placeholder | **520 / 287 / 366px** | Unchanged. Rail rows keep their padding and line heights. The 22px tiles in sub-lines use negative margins, so lines stay 18.2px. The game chips gain no tiles and still wrap into three rows |

Other heights that changed. None of them moves anything after load:

- **Game tab row:** 56px → **58px** (tabs 36px → 38px); phone 52px → 54px. The sticky side column's `top` moves from 74px to **76px** and its `max-height` to `100vh - 92px` to match.
- **Section titles** (`.sec-h h2`): 36px at line height 1, so 36px tall (was about 32px). Card titles (`.card-h h2`) are 24px at line height 1.1. Both are drawn in the loading state too.
- **Smaller live cards** are a little taller: 40px logos, 6px band padding, 42px scores. Their height is not fixed.

**Between 1121px and 1279px** the tab row cannot fit ten tiles, so the tab tiles step out there (`@media (min-width:1121px) and (max-width:1279px)`). At 1280px and up they fit; the render at 1440px left about 90px spare. Below 1121px the row scrolls and the tiles return, with all 15 games.

## Rules kept

- **No CSS `filter` or `drop-shadow` anywhere.** Logo plates, the pools of light under the big logos, and the tinted shadow are all layers of the card. The static check found no filter in the stylesheet.
- **Hide scores:**
  - The team colours, tiles, and bands carry teams, not results.
  - `.big.vs` (76px, 42px on a phone) and the "Live" chip on live cards are kept, and the switch's "on" look is now lime.
  - As in round 1, the switch is drawn but inert here; it works in the site.
- **Motion:** card lifts, button presses, the tab press, the switch spring, and the rest of Live now rising in. None of it runs under `prefers-reduced-motion`.

## What carries to the other pages

1. **Display face:** replace each Archivo `font-stretch` on scores and titles with `font-family: var(--font-d)`:
   - match page: `.mhead .big`, `.mhead .side h2`;
   - team, player, and event pages: `.ph-main h1`, `.nx-big`, `.nx-opp b`;
   - lists: `.srow .ssc`, `.stab .r b`, `.bk-s b`, `.gd-k b`.

   Page titles (`.ph-main h1`) can go to capitals like the section titles.
2. **Team colour:**
   - `.mhead` (match page) uses `.wash`, so it gets the two halves, the well, and the rim as they are.
   - `.phead` and `.next` (team, player, event) have one team: give them only the left half (`--c2: var(--sf)`) and the logo pool.
   - Delete `.phead > .lg`'s `filter: drop-shadow`.
3. **Game tiles:** beside every game name: the crumbs (`.crumbs .tag`), search results (`.tinfo span`), event headings (`.sgrp`), and the event page header.
4. **Lime:**
   - the main button on each page: the match page's play button (`.playbtn`), and the Follow chip when it is the page's main action;
   - the chosen stage in `.stagebar .days`;
   - focus rings.

   Keep it off W/L marks and the bracket: there it would read as "win".
5. **Brackets** (`.bk-m`) and standings rows keep their structure and take the new tokens. The bracket's round headings (`.bk-sec h3`) can take the capitals style.
6. **Phone-only scaffolding to leave out:** the `.lm-w` / `.lm-n` counts and the `.s-live` flex/order block exist only because this one static file shows both widths (same note as round 1).

## How it was checked

- **Static check of `home-2.html`:**
  - Tags balance and no id repeats.
  - The counts are right: 1 featured card, 6 live cards, 12 "Also live" rows, 6 schedule rows, 4 events, and 4 suggestions.
  - All 15 tile classes are present, and there is no filter or drop-shadow.
- **First render:** dark and light at 1440px, opened at 1440px, 360px dark, 360px light opened, a sheet of all 15 tiles at 20–32px on both themes, and the mark at 16–64px. It found:
  1. the tab row overflowing by about 40px, cutting "More";
  2. the featured card at **390px**, caused by the star stretching the name line;
  3. `logo-2.svg` broken when inlined (an SVG mask);
  4. the team-tinted shadow showing as a halo beside the card.

  Fixes, in order:
  1. narrower tab padding and labels;
  2. the name as a flex row, plus the 2px rim and padding rebalance;
  3. the mark redrawn as one even-odd path, no mask;
  4. the shadow moved under the card at 50%.
- **Second render:** the card measures **388px** desktop and **440px** phone. The tab row fits with room to spare. Every code fits its tile in the display face. The mark is crisp at 16px.

## Open items

- **Lime:** I chose a soft lime (`#BAF06D`), not a pure volt, so it stays clear of "neon". If it still reads too loud to the owner, `oklch(.86 .14 128)` is the next step down. It keeps ink on lime above 11:1.
- **Game colours:** these are Scrim's own assignments, not the publishers' official colours.
  - Valorant is rose, not its brand red, on purpose: red stays live.
  - The game logos are their publishers' trademarks. Using them to name the game was the owner's idea in `BRIEF.md`.
- **"More" in the tab row is inert** in this file (script only for the theme button and the "Show" line), as in round 1. PUBG, StarCraft II, Wild Rift, EA FC, and Brood War appear in the scrolling tab row below 1121px; in the site, "More" reveals them at desktop width.
- **Tab tiles are hidden between 1121px and 1279px.** If the owner wants them there too, either nine games show before "More" at those widths, or the labels drop to the short codes there.
- **Big events:** same as round 1. It lists the four S/A/B-tier events from `events.json` with live counts from `live-busy.json`, ordered by live count. PGL's "Playoffs from Thu, Dec 10" line comes from the screenshots and sits oddly beside its live Stage 3 matches.
- **Team colours:** the inline `--c1` / `--c2` are approximations of what the site's `useWash` samples, the same as round 1.
- **Inert controls:** search, follow, the day buttons, and "Hide scores" are drawn but do nothing in this file, as allowed.
