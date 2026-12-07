# Scrim: design review brief

You are the independent design reviewer for a website that is nearly finished. Review what is built. Do not redesign it.

## The product

"Scrim" (a working name) is a live scores website for esports: the idea of Apple's Sports app, applied to esports. It covers every major game on one page (Dota 2, CS2, League of Legends, Valorant, and more). It is a personal project for one person and about twenty friends. Desktop first (1280px and wider). It must still work at 360px.

Principles the owner approved:

1. The score in one second. The most important thing on screen is the score of the match you care about.
2. Favorites first. Teams, players, events, and games the visitor follows come first everywhere.
3. One timeline across games.
4. Quiet. No ads, no news, no clutter. Little small text.
5. Not a clone of Apple Sports. It has its own look.

The approved look: dark first, big scores in a wide heavy display face, large team logos, a soft glow of each team's colors behind a match, rounded cards, very little small text. A light theme exists.

An earlier design round was rejected for being dense, small, and "gamer" styled. Keep that in mind: bigger and calmer wins.

## What is in this project

- `screens/`: 18 screenshots of the real site, taken tonight from real data. Desktop first. Read every one.
  - 01: home, nothing live (late evening). 02: home with live matches, taken earlier today (before the "Hide scores" switch was added to the header). 03: home with live matches and "Hide scores" on. 04: home, full page. 05: light theme. 06: home with followed teams.
  - 07 to 09: match pages (finished, not started, live). 10: team. 11: player. 12: event with standings. 13: event with a bracket. 14: search.
  - 15, 16: phone at 360px. 17: the loading state. 18: a finished match with "Hide scores" on.
- `site/globals.css`: the site's whole stylesheet. `site/components/*.tsx`: the React components, for the real markup and class names.

## Deliverable 1: `review.md`

A design review a developer can act on. Plain language, short sentences.

1. Rate each of these from 0 to 10 and say in one or two sentences what a 10 would look like here: hierarchy, typography, spacing and rhythm, color and contrast (both themes), consistency between pages, density (is it calm enough), states (empty, loading, hidden scores), the phone layout.
2. A ranked list of concrete fixes, most valuable first. At most 15. For each: the screenshot number, what is wrong, the fix, and the CSS or markup change where you can name it (use the real class names from `site/`). Mark each as small (CSS only), medium, or large.
3. Anything that looks templated or generic, and what would make it this product's own.
4. Answers to the open questions below. One short paragraph each, with a clear recommendation.

Open questions:

- A. **The empty "Live now" slot.** When nothing is live (screenshot 01), the slot shrinks to a short dashed box, and the page jumps while loading because the placeholder is as tall as a live match (372px). Proposal: when nothing is live, fill the slot with the next big match as a card of the same size ("Up next", with a countdown). Is that right? What should that card show, and how should it differ from a live card so nobody mistakes it for live?
- B. **"Hide scores"** (screenshots 03 and 18): big scores become thin dashes, rows show "vs". Does it read as deliberate, or as broken or still loading? Any better treatment?
- C. **Team page results** (screenshot 10): a flat list of the last results. Would grouping by event, or a won and lost count over the last ten, be better or just more clutter?
- D. **Standings** (screenshot 12): the whole table is shown, up to 24 rows. Cut to the top eight with "show all"?
- E. **Third-place match** (screenshot 13): it sits in its own column after the final. Should it sit under the final?
- F. **Finished match page on a wide screen** (screenshot 07): the left column is short and leaves empty space beside the side column. What should go there, or how should the layout change?
- G. **Big events card** (right column of the home page): the second line of an event can be cut short when the live badge shows. Fix?
- H. **Header on a phone** (screenshot 15): the "Hide scores" switch now keeps its label at 360px. Too crowded?

## Deliverable 2: `home-up-next.html`

One polished page, desktop width (1440px), that shows the home page in the "nothing is live" state with your answer to question A built in. Requirements:

- Use `site/globals.css` unchanged, linked or inlined, plus a small block of new CSS for what you add. Use the real class names and markup from `site/components/` so it can be moved into the site with little work.
- Keep everything else on the page as it is in screenshot 01. Use the team names and events you can read in the screenshots. Do not invent scores.
- It must look finished at full size in a browser. No device frames, no side-by-side options, no annotations on the page itself.
- Put a short note at the top of `review.md` saying what you added and why.

## Rules

- Review, do not rebuild. Do not propose a new visual direction, a new font, or a new color system.
- No new features beyond question A.
- No frameworks or build steps. Plain HTML and CSS.
- Be specific. "Improve spacing" is not a finding. "The gap between the hero and the cards is 20px and the gap between sections is 34px; make the first 24px" is.
