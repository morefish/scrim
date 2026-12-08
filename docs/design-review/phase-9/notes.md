# Scrim, Phase 9: a fresher look, same layout

Three files: `home.html` (the home page at the busy hour), `logo.svg` (the mark), and these notes.
Every section sits where it is today. Every team, score, logo address, and stream link comes from `data/`.

## The idea in one line

A **scrim** is also a stage gauze: lit from behind, it glows. Each live card is now a scrim. The two teams' colors shine through a fine 4px weave, from each team's side. The page is a cool ink instead of neutral black. Scores and titles use a typeface with more character. That is the "fresher". Everything the owner liked stays: big scores, large logos, each team's soft glow, and little small text.

## What changed and why

| Area | Before | Now | Why |
|---|---|---|---|
| Typeface | Archivo in three widths | Bricolage Grotesque for the name, titles, and every score. Instrument Sans for text | Archivo Expanded read as the plain part. Bricolage has ink traps and warmth at large sizes, without the "gamer" look |
| Page | Neutral near-black `#0B0C10` | Cool ink `#0A1015` with a faint light from the top (`body` gradient, `--sky`) | Fresher. Still neutral enough that team colors read true |
| Live cards (`.wash`) | Two radial glows on a flat card | Glow from each side (`::before`), a 4px weave the light shines through (`::after`, masked so the score area stays clear), and a rim lit in each team's color (`border-box` gradient, `--rim`) | Character and polish. The weave is the one decisive flourish. The rim brightens on hover (`--rim` 34% to 62%) |
| Smaller live cards (`.lc.wash.v`) | Corner glows | Each team's light sits behind its own row; the rim runs top (team 1) to bottom (team 2) | The color sits beside the logo it came from. The event name and footer stay off the bright part |
| Big logos (`.duel .side .lg`) | `filter: drop-shadow` on desktop | Two layers behind each logo: a soft disc (`::before`) and a pool of light under it (`::after`) | Keeps the "no filter on logos" rule at every width. Reads as a logo standing in a spotlight |
| Faint giant logos (`Ghost` canvases) | Behind the featured card | Removed | The weave and the light pools carry the card. A third decoration would be noise |
| Dark logos | `.lg.inv` (CSS `filter: invert`) | A plate (`.lg.plate`): light on the dark theme, dark on the light theme | No filters on logos, by the rule |
| Live word | Red text | Red text on its own tinted chip (`.livetag`, 24px) | Reads the same over any team color (5.03:1 dark, 4.66:1 light) |
| Game label | Grey pill "CS2" | The same pill, with the game's mark in an 18px tile (`.tag > .gi`) | Idea 1 from the brief. See "Game marks" |
| Wordmark | "scrım" with a red dot on the i | The mark, then "scrim" in Bricolage 800 | Idea 2. The red live dot moves into the mark |
| Tabs, chips, days | Full pills | Rounded rectangles: 11px tabs and chips, 10px days, 13px buttons, 22px cards, 28px featured card | Less iOS. One radius system instead of "99px everywhere" |
| Buttons | Flat | Primary: a top highlight and a soft shadow, lifts 1px on hover. Others: a hairline ring. All press to 98% | Feels finished, still quiet |
| "Also live" rows | No dividers | A hairline between rows, kept 20px off the card edges (`.mini + .mini`) | Easier to follow across a wide row |
| The "13 more live" line | A plain bar | Two card edges hang under it (`::before`, `::after`, absolute), a stack of what it holds. They part on hover and go when it opens | Says "more cards here" without words. It takes no room |
| Small headings (`.res-h`) | UPPERCASE, tracked | Sentence case, 13px, 650 | Calmer. Fewer shouting labels |

Nothing new was added: no section, feature, or page beyond the game marks and the logo mark.

## Fonts

Two Google Fonts families.

- **Bricolage Grotesque**, variable (opsz 12–96, wdth 75–100, wght 200–800), as `--font-d`. Used by `.wm`, `.sec-h h2` (28px, 760), `.card-h h2` (19px, 720), `.side h3` (21px, 680), `.big` (116px, 800, dash at 300), `.lc-t .s` (31px), `.sc` (20px), `.msc` (16px), `.tstat b.s`, `.lg.ini`, and `.empty b`.
- **Instrument Sans**, variable (wdth 75–100, wght 400–700), as `--font`. Everything else, at the same sizes as today. The game badges use it at `font-stretch: 75%`.

Line height stays 1.4 for text, so rows keep their heights.

In the site (`app/layout.tsx`):

```ts
import { Bricolage_Grotesque, Instrument_Sans } from 'next/font/google';
const display = Bricolage_Grotesque({ subsets: ['latin'], axes: ['opsz', 'wdth'], variable: '--font-d', display: 'swap' });
const text = Instrument_Sans({ subsets: ['latin'], axes: ['wdth'], variable: '--font', display: 'swap' });
// <html className={`${display.variable} ${text.variable}`} ...>
```

Then delete the `--font` / `--font-d` line from `:root`; next/font sets both. If next/font refuses the `wdth` axis on Instrument Sans, drop it. Only `.gi b` uses it.

## Color tokens

All tokens are written in `oklch()`; the hex values are for reference. Ratios use the WCAG 2 formula. Translucent layers were blended onto their surface first. The minimum is 4.5:1 for text and 3:1 for large text and marks.

### Dark (default)

| Token | Value | Hex | On `--bg` | On `--sf` (card) |
|---|---|---|---|---|
| `--bg` | `oklch(.17 .014 240)` | `#0A1015` | | |
| `--sf` | `oklch(.212 .016 240)` | `#121A1F` | | |
| `--sf2` | `oklch(.243 .017 240)` | `#192127` | | |
| `--sf3` | `oklch(.305 .018 240)` | `#273037` | | |
| `--tx` | `oklch(.968 .006 240)` | `#F1F5F8` | 17.43 | 16.07 |
| `--t2` | `oklch(.815 .016 240)` | `#BAC4CC` | 10.79 | 9.94 |
| `--t3` | `oklch(.715 .018 240)` | `#99A5AD` | 7.58 | 6.99 (6.47 on `--sf2`) |
| `--live` | `oklch(.695 .195 19)` | `#FE5E6B` | 6.41 | 5.91 |
| `--fav` | `oklch(.85 .15 84)` | `#FCC447` | | 11.03 |
| `--focus` | `oklch(.8 .1 240)` | `#80C7F8` | 10.37 | |
| `--plate` | `oklch(.93 .008 240)` | `#E3E9ED` | plate behind dark logos | |
| `--ln` / `--ln2` | white at 8% / 17% | | hairlines | |
| `--weave` | white at 5% | | the scrim lines | |
| `--wash` / `--rim` | 38% / 34% | | team light strength / rim strength | |

### Light (`data-theme="light"` on `<html>`)

| Token | Value | Hex | On `--bg` | On `--sf` (card) |
|---|---|---|---|---|
| `--bg` | `oklch(.958 .007 240)` | `#EDF2F5` | | |
| `--sf` | `oklch(.995 .002 240)` | `#FCFEFF` | | |
| `--sf2` | `oklch(.972 .005 240)` | `#F3F6F9` | | |
| `--sf3` | `oklch(.918 .009 240)` | `#DFE5E9` | | |
| `--tx` | `oklch(.215 .022 245)` | `#111B23` | 15.49 | 17.25 |
| `--t2` | `oklch(.435 .022 245)` | `#47535D` | 7.01 | 7.80 |
| `--t3` | `oklch(.51 .02 245)` | `#5D6871` | 5.08 | 5.65 (5.29 on `--sf2`) |
| `--live` | `oklch(.53 .2 22)` | `#C51B32` | 5.20 | 5.79 |
| `--fav` | `oklch(.63 .13 74)` | `#B77B0F` | | 3.53 (a star, not text: 3:1) |
| `--focus` | `oklch(.53 .16 255)` | `#186BC5` | 4.73 (a ring: 3:1) | |
| `--plate` | `oklch(.24 .02 245)` | `#172028` | plate behind light logos | |
| `--ln` / `--ln2` | ink at 9% / 20% | | hairlines | |
| `--weave` | ink at 4% | | the scrim lines | |
| `--wash` / `--rim` | 26% / 42% | | | |

### Text on the layered parts

| Pair | Dark | Light |
|---|---|---|
| `--t2` on `.tag` (game pill) | 7.83 | 6.50 |
| `--t2` on `.gm` (game pills of a series) | 8.31 | 6.78 |
| `--tx` on `.gm.on` (the live game) | 13.29 | 13.42 |
| `--live` on `.livetag` | 5.03 | 4.66 |
| `--tx` on a `.gi` tile inside a tag | 8.28 | 10.86 |
| `--bg` on `.btn.pri` | 17.43 | 15.49 |
| `--tx` on `--sf3` (pressed day) | 12.19 | 13.74 |
| `--t2` on `--sf3` (`.lg.ini` initials) | 7.54 | 6.21 |
| `--tx` on the strongest team light (NAVI yellow at full `--wash`) | 5.20 | 16.18 |
| `--t2` on a third of that light (where the event name and stream line sit) | 7.23 | 7.62 |

The tags, pills, and live chip are solid mixes with `--sf`, not see-through. Their ratios hold over any team's color.

## Heights

The fixed heights from the brief are all kept:

| Part | Height | Notes |
|---|---|---|
| Featured card `.hero` | **388px** desktop, **440px** phone | `min-height` unchanged. `.tag` and `.livetag` are now 24px (were 22px and 18px), so the padding gives back the 2px: `.hero` padding `22px 26px` → **`21px 26px`**, phone `16px 16px 18px` → **`15px 16px 17px`** |
| `.livemore` | **48px** | Unchanged. The two hanging edges are absolute (6px and 11px under it) and take no room |
| `.mini` ("Also live" rows) | **46px** | Unchanged. The hairline is a background, not a border |
| `.row` (schedule) | **56px** | Unchanged |
| `.tph` / `.tps` / Big events placeholder | **520px / 287px / 366px** | Unchanged. Rail rows keep their padding, logo sizes, and line heights. The game chips still wrap into the same three rows at 380px (checked in the preview) |

Other changes that move no content after load:

- `.card-h h2` grows from 18px to 19px, so card headers are 1.4px taller.
- `.sec-h h2` grows from 24px to 28px, and from 21px to 24px on a phone, at line height 1.15, so it is about the same height as before.

Both titles are drawn in the loading state too, so nothing moves when the data arrives.

`.rail` gets `padding-bottom: 20px` inside its own scroller, so the last card's shadow is not cut off.

## Game marks (idea 1)

One tile for every game: `.gi`, **18×18px**, radius 5px, a 13% mix of `--tx`, with the content in `--tx`. It sits left of the game's name wherever a game is named next to a match or an event:

- `.tag` on the featured card and on live cards. The tile is inset 3px, and its radius sits inside the tag's 8px radius.
- `.mlead` in "Also live" rows, before "CS2" or "VAL".
- `.grp-n span` in a schedule group header.
- `.einfo span` in Big events.
- `.tinfo span` in Your teams. Search results use the same rows.

The tile is never alone: the name always stands beside it. So it is `aria-hidden="true"`.

- **The five games with a logo** (CS2, Dota 2, LoL, Valorant, PUBG) draw it at **12px**, from `icons/`, filled with `currentColor`. In `home.html` they are `<symbol id="g-cs2|g-dota2|g-lol|g-valorant|g-pubg">` in one hidden sprite, used as `<svg viewBox="0 0 24 24"><use href="#g-cs2"/></svg>`.
- **Every other game gets a badge**: the same tile, the same colors, and its short code in Instrument Sans 700 at 75% width: **8.5px** for 2–3 letters, **7px** for 4 (`b.c4`). Codes: Call of Duty `CoD`, Overwatch `OW`, Rocket League `RL`, R6 Siege `R6`, MLBB `MLBB`, King of Glory `KoG`. On this page, `CoD` and `KoG` show in Big events.
- **Inside a line of text** (`.gi.in`), the tile uses `vertical-align: -4px` and a `-3px` top and bottom margin. It may stand past the 18.2px line without making the line taller, so the reserved heights hold.

In the site, add a `badge` code to each game in `GAMES` (`lib/home.ts`) and one small component:

```tsx
export const GameMark = ({ icon, badge }: { icon?: string; badge?: string }) => (
  <i className="gi" aria-hidden="true">
    {icon ? <svg viewBox="0 0 24 24"><use href={`#g-${icon}`} /></svg> : <b className={badge && badge.length > 3 ? 'c4' : undefined}>{badge}</b>}
  </i>
);
```

Put the five `<symbol>`s once in `app/layout.tsx`, or inline the paths in `icons.tsx`.

## The logo mark (idea 2)

`logo.svg` is 32×32, one color (`fill="currentColor"`), and three shapes:

- a half-disc at the top left, round side out (one side of a match);
- the same half-disc turned 180° at the bottom right (the other side);
- a dot between them (the live moment).

Together they read as an "S". The flat edges sit on whole units (x = 11 and x = 21). At 16px the gaps are 1.2px and the dot is 2.6px, so the parts stay apart (checked at 16, 24, 32, and 64px).

- **Header:** the mark at 30px (24px on a phone), then "scrim". In the header only, the dot takes `--live` (`.mark .dot`). This replaces the red dot over the "ı".
- **Browser tab:** the same mark, one color, as an SVG favicon that turns light in a dark browser (`prefers-color-scheme`). It is the `data:` link in `home.html`'s `<head>`. In the site, save it as `app/icon.svg`.

`Header.tsx`:

```tsx
<Link className="brand" href="/" aria-label="Scrim, home"><svg className="mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M11 3a8 8 0 0 0 0 16z"/><path d="M21 29a8 8 0 0 0 0-16z"/><circle className="dot" cx="16" cy="16" r="2.6"/></svg><span className="wm">scrim</span></Link>
```

## Logos and plates

I downloaded every logo on the page and measured it: the share of dark and light pixels, and the main color.

- **Too dark for the dark theme** (solid black, with no dark copy): Call of Duty League, the Arena of Valor championship, CyberHero, and Drama eSports. They get the light plate on the dark theme.
- **Too light for the light theme:** Xtreme Gaming (light grey). It gets the dark plate on the light theme.

In the site, `fit()` in `lib/logo-tone.ts` should return `'plate'` wherever it returns `'inv'` today. Then delete `.lg.inv`. In `home.html`, `.pd` (plate in the dark theme) and `.pl` (plate in the light theme) stand in for that measurement; drop them when moving.

Logos with a dark copy swap copies when the theme changes (`data-dark` / `data-light`, done by the theme button's script). In the site, `Logo` already does this.

The team colors set inline (`--c1`, `--c2`) are what the site's `useWash` samples from the logos. Here they come from the same measurement: grey logos use the neutral `#7f8799`, as the site does.

## "Hide scores" rules: kept

- No rule added here shows a result, a winner, or the game being played. The rim and lights carry team colors, not who leads.
- `.big.vs` (56px, 30px on a phone), the `[data-noscores] .top .sw` "on" look, and the "Live" (not "Game 2") chip on live cards are all kept.
- In `home.html` the switch looks right but does nothing, because the brief allows script only for the theme button and the "Show" line. In the site it works as today.

## Motion

Motion appears only where it says something:

- the live pulse;
- the switch knob, with a small spring;
- presses: tabs, chips, and the theme button move 1px or scale to 94–98%;
- a live card lifts 2px on hover, and its rim brightens;
- the hanging edges part 2px on hover;
- the rest of Live now rises in when opened (300ms, staggered 40ms).

Under `prefers-reduced-motion`, all of it stops. The rule now covers `::before` and `::after` too.

## What carries to the match, team, player, and event pages

1. **Typeface:** replace each Archivo `font-stretch: 112–125%` with `font-family: var(--font-d)`:
   - match page: `.mhead .big`, `.mhead .side h2`, `.mhead .big.word`, `.gd-k b`;
   - team, player, and event pages: `.ph-main h1`, `.nx-big`, `.nx-opp b`, `.next h2`, `.nx-word`, `.srow .ssc`, `.stab .r b`, `.bk-s b`;
   - shared: `.player b`.
2. **Light and scrim:** `.mhead`, `.phead`, and `.next` already use `.wash`, so they get the weave, the rim, and the side lights for free.
   - Delete `.phead > .lg`'s `filter: drop-shadow`.
   - Give `.phead > .lg` the same `::before` disc as `.duel .side .lg`.
   - `.mhead .duel` (128px logos) picks up the light pools as it is.
3. **Game marks:** add a `.gi` beside the game name in `.crumbs .tag`, in search results (`.tinfo span`), in the `.sgrp` event headings, and in the team page's Events card.
4. **Radii:** `.chip` 11px everywhere, so the Follow and Liquipedia chips match. `.days` and `.day` restyle the event page's stage bar too. `.back` keeps 12px.
5. **Labels:** `.bk-sec h3` ("UPPER BRACKET") becomes sentence case, as `.res-h` did.
6. **Unchanged:** the stream player `.player` stays dark in both themes. `.form` W/L squares, the bracket lines, and the draft panel keep their structure and take the new tokens. `.gd-bans .hp` keeps its grayscale filter: those are hero portraits, not logos.
7. **Phone-only rules to leave out:** the `.s-live` flex/order block and `.lm-w` / `.lm-n` exist only because one static file shows both widths. The site's `liveRoom()` already puts everything behind the line on a phone.

## How it was checked

- **Static check of `home.html`:**
  - Tags balance and no id repeats.
  - The counts are right: 1 featured card, 2 + 4 live cards, 3 + 9 "Also live" rows, 6 schedule rows ("Show all 12 matches"), 4 events, and 4 suggested teams.
  - No `filter` or `drop-shadow` anywhere in the CSS.
- **One render:** dark at 1440px (full size and whole page), light at 1440px, opened at 1440px, dark at 360px, and light opened at 360px, plus the mark at 16–64px.
  - The featured card measured 388px, and on a phone it is followed only by the line.
  - That render showed "18 more li…" cut at 360px, as on the live site today. Fixed: `.livemore b` no longer shrinks (`flex: none; max-width: 55%`).
  - It also showed the light-theme light and weave too strong. Fixed: `--wash` 30% → 26%, `--weave` 5.5% → 4%.

## Open items

- **Big events** lists the four S/A/B-tier events in `events.json`, with live counts from `live-busy.json` (DreamLeague 5, PGL Major 2). The busy screenshot showed only DreamLeague. I ordered them by live count, then as in `home-desktop.png`.
  - PGL's line says "Playoffs from Thu, Dec 10", as in the screenshots. That sits oddly beside its two live Stage 3 matches, because the busy data and the events file come from different hours.
- **Tabs past the tenth** (`.tab.x`) are not drawn: their names are not in the files I have. "More" is there.
- **Only the theme button and the "Show" line work** in `home.html`. Search, follow, day buttons, and "Hide scores" are drawn but inert, by the brief's script rule.
