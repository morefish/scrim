# Scrim: design review

Reviewed on 6 December 2026: all 18 screenshots, `site/globals.css`, and the 14 components in `site/components/`.

Numbers in brackets like (07) are screenshot numbers. Pixel values were measured on the screenshots or worked out from the stylesheet. Where I worked one out, I say so.

---

## Note: what `home-up-next.html` adds, and why

**What I added.** Only the "Live now" slot changed. The rest of the page matches screenshot 01.

1. The dashed box is replaced by an "Up next" card: `<article class="hero wash up">`. It is the live card's own markup with one new modifier class, `up`. The schedule rows already use `up` for a match still to come.
2. The section heading reads "Up next" instead of "Live now". The note beside it reads "Nothing live right now · updated 9:40 PM".
3. New CSS: four rules and a phone block, 9 lines, in the second part of the page's `<style>`. `site/globals.css` is linked and unchanged.

**Why.**

- The slot is the best place on the page. Today it holds one sentence. At 9:40 PM that sentence says "The schedule below has what is coming", but every row below it says "Final" (01, 04).
- The page jumps. The loading placeholder is 372px tall (17). The dashed box is about 124px (01). So the schedule moves up 248px when the data arrives. The new card is 388px, the height of a live card, so nothing moves.
- When nothing is live, the next question is "what is next, and when". The card answers it in one look.

**What I assumed.**

- The match: Natus Vincere vs Team Liquid, DreamLeague Season 30 2026, Group Stage, best of 3, tomorrow at 3:00 AM. Read from 03, 10 and 12. Eight top-tier matches are listed for that day (12). I picked this one because the screenshots show it most.
- "Starts in 5h 20m" is 3:00 AM minus the 9:40 PM in screenshot 01.
- "Official stream · Twitch · English" is a guess. Screenshot 08 shows it for another match of the same stage at the same hour. Check it against the data.
- Logos are stand-ins. Most are cut from the 2x phone screenshots (15, 16), so they carry the dark card color behind them. The page is dark theme only for that reason. The Natus Vincere logo is the vector from Wikimedia Commons. It is the current mark, which differs a little from the older one in your feed.
- Icons are stand-ins. `icons.tsx`, `Logo.tsx`, `MatchLink.tsx`, `Follow.tsx` and `Search.tsx` were not in the bundle. I wrote their markup from the stylesheet and the screenshots.
- The font is a local copy of Archivo in `assets/fonts/`. The site gets it from `next/font`. The page sets `--font` itself, in the first part of its `<style>`.
- No script. The countdown, switches and tabs do not work. Links go nowhere.
- 388px is worked out, not measured: the live card with scores hidden is 332px (03), plus the row of game pills (36px) and one 20px gap. No desktop screenshot shows a live card with its scores on.

---

## 1. Ratings

| Dimension | Score | What holds it back | What a 10 looks like here |
|---|---|---|---|
| Hierarchy | 7 | Strong when a match is on screen: the 116px and 136px scores win at once (07, 09). Weak when nothing is live: the biggest type on the home page is the two section headings (01). Side lists use 14px scores beside 20px logos (07, 12). | Every page has one clear largest thing, and it is a score or a start time. That holds with nothing live. |
| Typography | 7 | One family in three widths is a real identity. The wide digits are the brand. But there are ten text sizes between 12px and 16.5px, and 19 rules set text under 13px. The brief says "very little small text". | Four text sizes below the display sizes. Nothing under 13px. Half-pixel sizes gone. |
| Spacing and rhythm | 7 | Cards are consistent: 20px padding, 22px corners, 56px rows. Between pages it drifts: the side column is 380px on the home page and 400px elsewhere, and the top padding is 30px vs 22px. Two layouts leave holes (02, 07). | One side column width and one top padding on every page. No column ends 600px before its neighbor. No card sits alone in half a row. |
| Color and contrast | 6 | Color discipline is excellent: red only means live, gold only means followed, wins and losses use no color. But `--t3` text fails contrast in both themes: 3.76:1 on dark cards, 3.41:1 on light cards, 2.96:1 on the light page (05). It carries real information. | All text that informs is 4.5:1 or better in both themes. The discipline stays as it is. |
| Consistency between pages | 7 | Shared parts are reused well (`.card`, `.wash`, `.phead`, `.mgrid`). But a match is drawn four ways (`.row`, `.mini`, `.srow`, `.bk-s`) with scores at 19, 14, 16 and 14px. Hidden scores look different in each place (03, 18). | A match looks like the same object everywhere, at two sizes. Each state has one treatment. |
| Density | 7 | The home page is calm. The side columns are not: 12 players with 9 names cut off, then 12 small match rows (07). The event page is 24 table rows beside 8 small match rows and 8 team rows (12). The home page repeats "Final" 17 times and a format label 17 times (04). | No label repeated down a column. Nothing cut off that the visitor came to read. |
| States | 5 | Loading, empty and hidden scores each have a real problem: the page jumps (17 to 01), the empty slot wastes the best place (01), and hidden scores look like loading (03, 18). Error messages are well written. | Each state takes the same space as the loaded state. Hidden scores read as a choice, at a glance. |
| Phone layout | 8 | Truly redesigned, not squeezed: rows become two lines with the score at the right (15, 16). Small flaws: uneven header gaps, the day strip cuts off "Wed 9", four of six event names are cut off. | All five days visible. Event names in full. Header controls evenly spaced. |

---

## 2. Fixes, most valuable first

Size: **small** is CSS only, **medium** needs markup or logic, **large** is more than a day.

### 1. Fill the empty "Live now" slot with an "Up next" card. Medium

- **Where:** 01, 15, 17.
- **Wrong:** The best slot on the page holds a dashed box with one sentence. Late in the evening the sentence is false: it points to a schedule where every row is "Final". On a phone the heading wraps and leaves "now" alone on a line (15).
- **Fix:** Show the next big match as a card of the live card's size. Built in `home-up-next.html`. Details in answer A.
- **Change, CSS** (after the "featured live match" block):

```css
.hero.up{--wash:22%;min-height:388px;align-content:space-between}
.hero .big.time{font-size:64px;letter-spacing:-.03em;white-space:nowrap}
.uptag{font-weight:600;font-size:14px;color:var(--t2);white-space:nowrap}
.uptag b{font-weight:700;color:var(--tx)}
@media (max-width:720px){
  .hero.up{min-height:0}
  .hero .big.time{font-size:32px}
  .uptag{font-size:13px}
}
```

- **Change, markup** (`LiveSection.tsx`, the `!top.length` branch). Reuse `Hero` with these differences:
  - `className="hero wash up"`.
  - In place of `<LiveTag />`: `<span className="uptag num">Starts <b>{until(m.startsAt, now)}</b></span>`.
  - In place of the score: `<div className="big time num">{fmtTime(m.startsAt)}</div>`. This is the class pair the match page already uses (08).
  - Under it: `<p><span>{dayOrDate(m.startsAt, now)}</span><span>{formatLabel(m)}</span></p>`.
  - No `<Pills>`.
  - Footer: the same stream line, then one `<Link className="btn" href={`/match/${m.id}`}>Match details</Link>`. Never `btn pri`.
  - Heading: `{count ? 'Live now' : 'Up next'}`.
  - Keep `.empty` for the case where no coming match is known.
- **Data:** `nextUp(today, game, now)` is given today's matches only. I think that is why 01 fell back to the plain sentence although matches start at 3:00 AM (08, 10). It has to look past midnight. Order: a followed team's next match first, then the highest tier, then the earliest start.

### 2. Give the "Live now" slot one height. Small

- **Where:** 17, then 01 and 03.
- **Wrong:** Four heights share the slot. Placeholder 372px (17). Empty box about 124px (01). Live card with scores hidden 332px (03). Live card with game pills 388px (worked out). So the schedule moves by 248px, 40px or 16px when data arrives.
- **Fix:** One height for all of them.
- **Change:**

```css
@media (min-width:721px){
  .hero{min-height:388px;align-content:space-between}
}
```

  And in `LiveSection.tsx`: `<div className="skel" style={{ height: 388 }} />`.
  On a phone, measure a live card and set the placeholder to that. I had no phone screenshot of a live match.

### 3. Hidden scores: write "vs", not dashes. Medium

- **Where:** 03, 18.
- **Wrong:** Three thin grey bars look like a loading placeholder. Nothing near them says the score is hidden. The only sign is the switch in the header. Details in answer B.
- **Fix:** Put "vs" in the wide face where the score sits. Say "Score hidden" in the line under it. Rows, small rows and brackets already say "vs".
- **Change, CSS** (replaces the rule `[data-noscores] .big b,[data-noscores] .lc-t .s{…}`):

```css
.big.vs{font-size:56px;letter-spacing:-.02em;color:var(--t3)}
.mhead .big.vs{font-size:66px}
@media (max-width:720px){.big.vs,.mhead .big.vs{font-size:30px}}
```

- **Change, markup:** in `Hero` (`LiveSection.tsx`) and `Middle` (`MatchView.tsx`): `{hide ? <div className="big vs">vs</div> : <div className="big">…</div>}`. Make `<span>Score hidden</span>` the first item of the `.mid p` line. In `LiveCard`, do not render `<b className="s">` when `hide` is on. An empty right side is calmer than two dashes.

### 4. Raise the contrast of `--t3`. Small

- **Where:** every dark screenshot, and 05.
- **Wrong:** `--t3` is the color of the event line under a title, "Best of 3", "Final", dates, roles, the losing team's name, the "updated" note and the footer. Measured: 3.76:1 on dark cards, 4.06:1 on the dark page, 3.41:1 on light cards, 2.96:1 on the light page. Small text needs 4.5:1.
- **Fix:** One new value per theme. Same hue, a step lighter or darker. This is not a new color.
- **Change:**

```css
:root{--t3:#7F8595}                 /* 4.90:1 on --sf, 5.30:1 on --bg */
[data-theme=light]{--t3:#666C7B}    /* 5.26:1 on --sf, 4.57:1 on --bg */
```

  `--t2` is still clearly stronger (7.9:1 dark, 7.6:1 light). The winner and loser in a row stay apart by weight and color.

### 5. Say the format once per event card. Medium

- **Where:** 04.
- **Wrong:** The home page has 17 rows. Each ends with a format label. 11 say "Best of 3". Each starts with "Final". That is 34 small grey labels that add almost nothing. The tier ("S-tier", "A-tier", "B-tier") appears 10 more times.
- **Fix:** The bracket already has the right rule: it says "Best of 3" once above a round when all its matches share it (`EventView.tsx`, `Bracket`). Use the same rule in the schedule.
- **Change:** in `Schedule.tsx`, `Group`: when every match shares one `formatLabel`, add it to `sub` ("Dota 2 · Group Stage · Best of 3") and pass a flag to `Row`. In `Row`: leave `.meta` empty for a finished match when the flag is set. Keep `.meta` for countdowns, "Game 2", "Forfeit" and stage names.
  Also consider dropping the tier from `sub` and from `facts()` in `EventsCard.tsx`. The order of the cards already says which event is bigger, and the "Lower tiers" switch names the idea once.

### 6. Match page: move Lineups into the main column. Medium

- **Where:** 07, 08, 18.
- **Wrong:** On a finished match the main column ends at 1016px and the side column at 1631px. That leaves 615px empty in the column people read first (07). In the side column, 9 of 12 player names are cut off.
- **Fix:** Details in answer F.
- **Change:** in `MatchView.tsx`, move `<Lineups {...part} />` from `.mrail` to `.mcol`, after `<Games m={m} />`. No CSS needed. Below 1120px the order stays as it is today.

### 7. Big events: the live line replaces the dates line. Medium

- **Where:** 03.
- **Wrong:** The "1 live" badge is a flex item beside the text. It cuts the text column from 243px to about 179px (worked out from the stylesheet). Titles wrap to three lines and both fact lines are cut ("Playoffs from Th…", "In person, A…").
- **Fix:** Details in answer G.
- **Change:** in `EventsCard.tsx`:

```tsx
<span className="einfo">
  <b>{e.name}</b>
  <span>{first}</span>
  {e.live
    ? <span className="elive"><i className="pulse s" />{e.live} live now</span>
    : <span>{second}</span>}
</span>
```

```css
.einfo span.elive{display:flex;align-items:center;color:var(--live);overflow:visible}
```

### 8. "Live now, 2 matches" above "Nothing big is live". Small

- **Where:** 02, 03.
- **Wrong, part one:** The heading has the red dot and "2 matches". The box under it says "Nothing big is live right now" (02). Both are true. Together they read as a contradiction.
- **Fix:** When only lower-tier matches are live, make the note say so: "2 lower-tier matches · updated 5:36 PM". One string in `LiveSection.tsx`.
- **Wrong, part two:** The "Also live" card takes the left half of a row and leaves the right half empty (02, and the second row in 03).
- **Change:**

```css
.live-more > .low:last-child:nth-child(odd){grid-column:1 / -1}
```

### 9. Small match rows are too small. Small

- **Where:** 07, 12.
- **Wrong:** `.mini` is the smallest thing on the site: 20px logos, a 12.5px lead in `--t3`, 14px names. There are 12 of them on a match page. Names are cut even in their short form ("BOOM E…", "ANK Ga…"). This is where the dense look that was rejected comes back.
- **Change:**

```css
.mini{min-height:46px;font-size:14.5px}
.mt .lg{--s:24px}
.mlead{font-size:13px}
.mrail .mini{grid-template-columns:64px minmax(0,1fr) 56px minmax(0,1fr)}
```

  The lead column drops from 76px to 64px. Each name gains 4px. "12:20 AM" still fits.

### 10. Put the third-place match under the final. Medium

- **Where:** 13.
- **Wrong:** It sits in a fourth column to the right of the final. That reads as the round after the final. It is played before it (Dec 12, the final is Dec 13).
- **Fix and change:** In answer E.

### 11. Team page: group results by event. Medium

- **Where:** 10, 16.
- **Wrong:** Ten rows repeat two event names. Six of the ten are cut off ("DreamLeague Season 30 2026 · Group St…").
- **Fix and change:** In answer C.

### 12. One floor for small text, and fewer sizes. Small

- **Where:** all screenshots.
- **Wrong:** Ten sizes between 12px and 16.5px: 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 16.5. A half-pixel step does not read as hierarchy. Nineteen rules set text under 13px: 14 at every width, 5 only on phones.
- **Fix:** 12 and 12.5 become 13. 13.5 becomes 14. 14.5 becomes 15. 15.5 becomes 16. That leaves 13, 14, 15, 16 and 16.5.
- **Change:** the rules under 13px, at every width: `kbd`, `.res-h`, `.tag`, `.bk-sec h3`, `.bk-rh`, `.bk-top`, `.bk-top .lv` (12px) and `.tab .n`, `.livetag`, `.mlead`, `.tstat .lv`, `.elive`, `.pn span`, `.form i,.smark.wl` (12.5px). On phones only: `.mhead .chip`, `.mhead .mid .livetag` (12px) and `.top .sw`, `.mid p`, `.mhead .mid p` (12.5px). After the change, check three tight places: `.meta` (138px column), `.bk-top` (236px boxes) and `.gm` pills.

### 13. Phone: header order, day strip, event names. Small

- **Where:** 15.
- **Wrong:** In the header the search icon floats alone. The gaps are 41px, 36px and 17px. The day strip cuts off "Wed 9". Four of six event names are cut ("DreamLeague Season 30 …").
- **Change** (not tested; check at 360px):

```css
@media (max-width:720px){
  .top{gap:6px}
  .tools{display:contents}
  .top .sw{order:1;margin-left:auto}
  .searchbox{order:2;margin-left:0}
  .top .ib{order:3}
  .sched .days{width:100%}
  .sched .day{flex:1;padding:0}
  .grp-n b{white-space:normal}
}
```

  The switch and its label come first. The two icons sit together at the right. The five days share the row equally. Event names wrap to a second line.

### 14. Team, player and event headers. Small

- **Where:** 10, 11, 12.
- **Wrong, part one:** The faint big logo sits behind the "Last 5" squares at the right (10, 11). Five white squares on a faint horse is busy.
- **Change:** put it behind the logo, as the match header does: `.phead .ghost.g1{left:-150px;right:auto}`.
- **Wrong, part two:** An event with no logo gets a 112px grey plate with "DR" (12). At that size it reads as a missing image.
- **Change:** `.phead > .lg.ini{display:none}`. The 44px title carries the header alone.

### 15. Loading: placeholders that do not look empty. Small

- **Where:** 17.
- **Wrong:** The placeholders are still, flat panels. On a slow connection they read as empty cards. "Big events" loads as a title over a blank body that then grows by 100px (325px in 17, 425px in 04).
- **Change:**

```css
.skel{animation:breathe 1.8s ease-in-out infinite}
@keyframes breathe{50%{opacity:.55}}
```

  The reduced-motion rule at the end of the file already turns it off. In `EventsCard.tsx`, change the loading height from 268 to 368.

---

## 3. What looks templated, and what would make it this product's own

**What is already its own. Keep and push these.**

- The wide heavy digits.
- The glow of two team colors, with the faint big logos behind.
- Red means live and nothing else. Gold means followed and nothing else.
- Win and loss squares with no color.
- The red dot on the "i" of the logo.

**What looks like any dark dashboard.**

- **The dashed empty box** (`.empty`). It is the stock empty state: dashed border, bold line, grey sentence. Fix 1 removes it from the one place that matters. Keep it for errors.
- **Initials plates.** "OC", "DR", "ES", "FR", and twelve player plates in one card (07). This is the default avatar of every admin kit. For players, the handle in the site's own face is stronger than a grey square with two letters. For a team with no logo, tint the plate with the color the site already samples for the glow.
- **Card title on the left, grey note on the right.** Every card has it. Several notes say nothing: "Latest first", "For this event", "On now", "Lower tiers". Drop a note when it does not inform. Cards with no note will make the others mean more.
- **Tier labels.** "S-tier" ten times on the home page is insider shorthand. The earlier round was rejected for looking "gamer". See fix 5.
- **Grey headers.** When both logos are white, or an event has no logo, the glow is grey (08, 10, 12). These pages lose the one thing that makes the site look like itself. This comes from the data, so I do not rank it as a fix. One idea inside the current system: when one side samples as grey, let the other side's color light both edges.
- **Still, flat placeholders** (17). See fix 15.

**One small idea that costs almost nothing.** The dot on the "i" is the live dot. Let it pulse when something is live, with the `.pulse` animation the site already has. Then the logo itself tells you there is a match on, from any page.

---

## 4. Answers to the open questions

**A. The empty "Live now" slot.**
Yes, fill it. It fixes the jump, it uses the best place on the page, and it answers "what is next". The card shows, top to bottom: the game, event and stage; both logos and names, each with its follow star; the start time, big, where the score will be; the day and the format under it; where it will be streamed; one quiet button to the match page. It differs from a live card in six ways, so no single one has to carry it. One: the heading says "Up next", not "Live now". Two: no red and no pulsing dot anywhere on it, because red stays reserved for live. Three: a clock time, which cannot be read as a score, at 64px instead of 116px. Four: the corner where "LIVE" sits says "Starts in 5h 20m" in plain grey, not capitals. Five: no white "Watch live" button, only a grey one. Six: the glow drops from 36% to 22%, the level the team page's "Next match" card already uses. Pick the match by favorites first: a followed team's next match, else the next top-tier match. When only lower-tier matches are live (02), keep the "Live now" heading, show this card, and put "Also live" under it. When the start time has passed and the match is not live yet, say "Starting soon", never a negative time. The cost: the schedule starts 264px lower than under the dashed box. That is where it already starts when a match is live.

**B. "Hide scores".**
It reads as still loading. Thin grey bars are what loading placeholders look like, and the site's own loading state is grey blocks (17). Nothing near the bars says "hidden". The sign is a switch in the header, far from where the eye is. The mode also has four looks: dashes in the big card and live cards, "vs" in rows, a sentence in the Games and Standings cards, "Playing" and "Played" in Your teams. Recommendation: one rule. Where a score would be, write "vs". In the two big headers, set it in the wide face at 56px and 66px, and start the line under it with "Score hidden". In live cards, show nothing at the right. Keep the sentences in Games and Standings. They are good, and they explain why a whole table is gone. Fix 3 has the code.

**C. Team page results.**
Group by event: yes. It is less clutter, not more. Ten rows repeat two event names, and six of them are cut off (10). Put the event once, as a small heading row with its logo, then its matches under it. In the row, the place of the event name holds only the stage ("Group Stage", "Playoffs", "Last Chance"). That is short and never cut. A won and lost count: no. The "Last 5" squares in the header already say it, and they say it better. If you still want a number, put it where "Latest first" is now ("9 won, 1 lost"). That note says nothing today. In code: `MatchList` in `TeamView.tsx` groups by `m.event.id`, and `SideRow` shows `m.stage.name` alone in `.sev`.

**D. Standings.**
No. Keep the whole table. Three reasons. It is the main content of that page, in the main column, with nothing below it to push down. A visitor comes to find their own team, and two times out of three it would be under the cut. And a cut at eight lands inside a tie: places 5 to 13 are nine teams at 3 – 2 (12), so the cut would pick four of nine equal teams. Make the table calmer instead: `.stab td{height:44px}` takes 144px off its length. If you ever must cut, cut at a change of rank, and always keep the rows of followed teams.

**E. Third-place match.**
Yes, under the final, in the final's column. In its own column to the right it reads as the round after the final, but it is played the day before (13). The final's column has free space below the final. Keep the final centered so its connector line still meets it, and pin the third-place match to the bottom of the column with its own small heading and no lines: render it inside the final's `.bk-round` as `<div class="bk-third">`, with `.bk-round{position:relative}` and `.bk-third{position:absolute;left:0;right:0;bottom:0}`. This needs four first-round matches for the height. In a smaller bracket, give the third-place match its own line under the bracket, the way "Lower bracket" already gets one.

**F. Finished match page on a wide screen.**
Move Lineups into the main column, under Games. A short side column looks normal. A short main column looks broken, and today it leaves 615px empty (07). Lineups fits there: it is the only side card that is cramped, with 9 of 12 names cut off, and in the wide column every name shows in full. It is also the right content for the page. On a match that has not started (08), who is playing is the main thing to read. After the move the main column ends near 1465px and the side column near 1180px. The side column keeps two lists of the same kind: "More from Group Stage" and "Recent meetings". Fix 6 has the code: one line moves.

**G. Big events card.**
When an event has a live match, let the live line take the place of the dates line. The row keeps three lines and the same height, so nothing moves when a match starts or ends. The text gets its full 243px back, so titles stop wrapping to three lines and the first fact line stops being cut (03). The dates and the place are one tap away on the event page. They matter less than "live now". Fix 7 has the code.

**H. Header on a phone.**
Not too crowded. Keep the label. Four controls fit in 360px with room left, and a switch with no label means nothing. The fault is the order, not the count: the search icon floats alone between the logo and the switch, with gaps of 41px, 36px and 17px (15). Put the switch and its label first, then the two icons together at the right edge. Fix 13 has the CSS. Below 360px the label already hides, which is right. Under fix 12 the label goes from 12.5px to 13px. It still fits.
