# Scrim, Phase 11: the home page on shadcn/ui (drawing for review)

`home.html` is the home page drawn in the proposed look, desktop first. Open it in a browser (it needs the internet: Tailwind's browser build, the two fonts, and the team logos load from their hosts). Pictures: `shots/home-desktop.png` (the top) and `shots/home-desktop-full.png` (the whole page).

The data is real: a busy day saved earlier (Dec 6: DreamLeague, the PGL Major, the CoD Kickoff, 9 matches live), turned into the site's own shapes by the site's own code. `build.mjs` makes the page; run `node docs/design-review/phase-11/build.mjs`. Tonight (Dec 16) was too quiet to judge a design by: only smaller events, 4 small matches live, several teams with no logo.

Nothing is installed. The page is written with the Tailwind classes shadcn/ui's components use, so it is close to what the build would produce.

## Kept: the site's own character

The layout, every section and what it shows. Big Shoulders for the section titles, the scores, and the featured team names. The game tiles. The red S. Each team's colour lighting its side of a live card, taken from its logo (softer than before).

## Changed: shadcn/ui's parts

| Part | Before | Now |
|---|---|---|
| Cards | 22–26px corners, glow and weave | 16px (featured) and 12px corners, a thin border, a light shadow |
| Game tabs, days, Events tabs | Text buttons with a gliding highlight | shadcn's Tabs and Toggle Group: a muted track, the chosen one raised |
| Live tag, game, games of a series | Coloured text | shadcn's Badge: small outlined or tinted chips |
| Stream links | A footer strip under the featured card | Outline buttons on the same row as the games |
| Schedule rows | As before | shadcn's Item rows: one height, a soft hover, quieter dividers |
| Search | As before | shadcn's Input with the "/" key shown |
| Events | Two lines per row | One line; a long name wraps to two |

## Phase 9's flourish, after Collin's first look (2026-12-16)

Collin: "I kinda liked the woven texture and colored edges on the live cards. Keep the texture only on the main card though, but let's see what the color edges on the smaller rows on the rest of the page would look like too."

- **The weave** (a fine 4px grid the team light shows through, clear over the middle): on the featured card only.
- **The lit edge** (the border takes each team's colour from its own side): on the featured card and the two live cards. On the stacked cards it runs top to bottom. Brighter on hover.
- **Edges on the rows**: each team's colour as a thin edge at its own end of a row, with a faint light running in from it, in "Also live" and the schedule. **On live rows only** (Collin: "Live only for sure"). On every row, tried first, the many red logos (Team Resilience, the LA Thieves, WBT) made finished rows look live: the site's live colour is red.

## The team colour behind logos (Collin, second look, 2026-12-16)

Collin: "can we add back in the team colors behind the logos and see what that looks like? This should apply to the main card also."

- **The featured card**: as the site has it today (app/globals.css, `.duel .side .lg`): a soft halo of the team's colour behind each big logo, and a floor light under it. A logo with no colour in it (Team Spirit's black and white) shows none, as today.
- **The live cards, "Also live", and the schedule**: a smaller halo behind each team's logo.
- ~~The switch at the bottom right of the drawing showed the halos in the rows on every row, on live rows only, or off.~~ Settled in the fifth look below: no halos in the rows.

## For the build (step 3 of the Phase 11 plan)

Tabs and Toggle Group, Collapsible ("more live", "Show all"), Tooltip (flags, icons), Command or Combobox (search), Skeleton (loading), Empty (nothing on): shadcn's, on Base UI. The phone version is drawn after this one is approved.

## Featured card in colour (Collin, third look, 2026-12-16)

Collin: "Can you show different teams for the main card that are a more notable color so I can see what it will look like. Spirit and Legion are both basically white."

The drawing's featured card now opens on **Natus Vincere vs Aurora** (yellow against teal, PGL Major, from the saved busy hour of Dec 7, the day after the rest of the page). The switch at the bottom right (drawing only) also shows Paris Gentle Mates vs Huntsmen (pink against green) and the real Spirit vs LEGION. Pictures: `shots/home-desktop.png` (NAVI vs Aurora) and `shots/featured-pgm-vs-huntsmen.png`.

## Team light on live rows (Collin, fourth look, 2026-12-16)

Collin: "Looks correct. Let's see what this looks like on the live rows also."

Taken as the featured card's team light: each team's colour comes in from its own end of a live row, in "Also live" and the schedule (with the edges and halos already there). The weave stays on the featured card only. A third switch (drawing only) turns it on and off. Picture: `shots/schedule-live-rows-lit.png`.

## Stream sites as icons (Collin, 2026-12-16)

Collin: "Instead of buttons for the official streams that say Twitch, Youtube, etc. can we just use icons for the sites?"

The featured card and the live cards show one square button per site the stream is on, with the site's icon in its own colour (Twitch #9146FF, YouTube #FF0000, Kick #53FC19). The drawings are Simple Icons' (CC0, as the game tiles). Each button is named "Watch on Twitch" for screen readers and on hover. For later, on the match page: its stream buttons also say the language ("Twitch · Russian"); an icon alone cannot, so there the language stays as words beside the icon.

## Rows: colour from the ends only (Collin, fifth look, 2026-12-16)

Collin: "On the other live rows, I don't want the color behind the logos, just coming off the edges."

- **"Also live" and the schedule have no halos behind logos**, on any row. A live row keeps the thin team-colour edge at each end and the light running in from it.
- **The featured card and the two live cards keep their halos.** They are cards, not rows (assumed; say if the live cards should lose them too).
- The two drawing switches for the rows are gone (both settled). The featured-card switch stays.
- Picture: `shots/schedule-live-rows-lit.png` (replaced). The two `schedule-logo-colour-*.png` pictures of the halo choice were removed.

## Events in one pane, no stars (Collin, sixth look, 2026-12-16)

Collin: "For the events sidebar, instead of 3 tabs you click on, I'd rather it be all one one pane, with different sections. And get rid of the finished section, probably not needed. Just have an ongoing and upcoming section. Remove the # live under the event, for upcomming events have the date. Remove the favoriting feature entirely from the site for now, we might add it back in later."

- **Events is one pane**: an "Ongoing" section, then "Upcoming", each under a small heading. No tabs, no Finished.
- **Ongoing rows** show the stage only ("Group Stage", "Playoffs from Thu, Dec 10"); no "N live".
- **Upcoming rows** show the start date ("Wed, Dec 9"). The rule is the site's own (`upcomingEvents`): the biggest events only, starting within 14 days. On the drawing's day: RLCS Club Championship Kick-Off and CoD League Major 1 Qualifiers (`fixtures/pandascore/series-upcoming.json`). When there are none: "None in the next two weeks".
- **No stars anywhere**: not by the featured card's team names, the schedule's events, or the Events rows.

For the build: Upcoming is then asked for on load, not on a tab press, so the Events placeholder has to hold both sections. Finished (`finishedEvents`, `fetchPastSeries`, `?when=finished`) goes. Following is switched off like Hide scores, its code kept: no stars, and teams followed before are no longer put first.

## Stream icons without boxes (Collin, 2026-12-17)

Collin: "Remove the square around the stream icons. Just the icon should suffice." The icons now stand alone, no box or border: 20px on the featured card, 16px on the live cards, slightly dimmed until hovered. Each keeps an invisible tap area (36px and 28px), pulled into line with the card edge.

## Events pane level with the featured card (Collin, 2026-12-17)

Collin: "Move down the events pane so it lines up with the main card. Right now it's lining up with the Live Now text." The pane now starts 48px lower (the heading's 32px and its 16px gap); both tops measure at 197px in the screenshot.

## Desktop approved (Collin, 2026-12-17: "Yes, it's approved")

## The phone version (360px, 2026-12-17)

The same page (`home.html`), with phone-only classes (`max-md:`, `md:hidden`) and one phone CSS block, so the approved desktop does not change: compared pixel by pixel at 1440px, the only differences are the pulsing live dots and one fix (an event with no logo, RLCS, no longer has an empty gap before its name, on desktop too). To look at it on a computer: `phone.html` shows the drawing in a 360px frame, with buttons for the three featured matches. Pictures: `shots/home-phone.png` (top), `shots/home-phone-end.png` (end), `shots/phone-featured-cards.png` (the three featured matches side by side).

The order is the site's phone order today: header, game tabs, Live now, Schedule, Events at the end. (Events above the schedule would push the schedule down whenever its two lists load; at the end nothing below it can move.)

- **Header**: the logo, and search as an icon (as today). The game tabs scroll sideways.
- **Live now**: the featured card, then one line for the rest ("8 more live · Dota 2 3 · Valorant 2 ..."), as the site's phone rule (`LIVE_ROOM.narrow`: no live cards, no Also live rows).
- **The featured card on a phone** keeps the team colours, halos, floor light and weave. Logos 64px, names 21px (they wrap, up to three lines: "Paris Gentle Mates"), score 76px. The middle holds the score, "Best of 3", and the stream icons under it. The games row has the games alone, centred: "Game 1 NAVI" (no "45 min" on a phone), "Game 2 Live", "Game 3". A best of 5 does not fit and scrolls sideways (as today). The game label uses the short names (CS2, CoD, Dota 2), so it stays on one line. Its height: about 242px with names on one or two lines, 251px with three (the site's phone card today holds 458px; its placeholder will be measured again in the build).
- **Schedule**: the five days fill the width under the heading. An event's name may take two lines. A match is two lines, a team on each, its score at the right of its own line (as today), 20px logos; the detail column ("Game 2", "in 2h") is left out. On a live row each team's colour comes in at the start of its own line: team 1 on the top half of the left edge, team 2 on the bottom half.
- **Events**: the same pane, full width, at the end.
- The drawing's switch is not shown on a phone; `phone.html`'s buttons (or `?feat=pgm`, `?feat=spirit`) do its job.
