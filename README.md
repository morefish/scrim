# Scrim

A free esports match tracker: live scores, the day's schedule, and team, player, and tournament pages across nine games (Counter-Strike 2, League of Legends, Dota 2, Valorant, Call of Duty, Overwatch, Rocket League, Rainbow Six Siege, PUBG). Follow teams, players, or events and they come first.

Live at **https://scrim-gules.vercel.app**. Non-commercial: no ads, no betting odds, no payments.

## Run it yourself

1. Get a free API token from [PandaScore](https://pandascore.co).
2. Copy `.env.example` to `.env.local` and paste the token after the equals sign. (`.env*` files are ignored by git; never commit one.)
3. `npm install`, then `npm run dev`, and open http://localhost:3000.

Checks: `npx tsc --noEmit` (types), `npx vitest run` (tests), `npm run build`. The whole-site browser check is `node --env-file-if-exists=.env.local scripts/browser-check.mjs docs/evidence/<folder>` (Windows, Microsoft Edge).

## How it is built

Next.js 16 (App Router), React 19, TypeScript, TanStack Query, Vitest, plain CSS. Browsers only call the site's own routes in `app/api/`; behind them, each data source has one adapter (`lib/pandascore/`, `lib/opendota/`) that turns its answers into the site's own types, and a shared cache keeps the number of calls the same however many people visit. The rules (what is featured, how the schedule is ordered, and so on) are plain functions in `lib/` with tests beside them.

`docs/BRIEF.md` is the plan the site was built to, and `PROGRESS.md` the record of how it went, phase by phase, with the evidence for each step in `docs/evidence/`.

## Credits

- Match, team, player, and tournament data: [PandaScore](https://pandascore.co). Dota 2 drafts and heroes: [OpenDota](https://www.opendota.com).
- Country flags: [flag-icons](https://github.com/lipis/flag-icons) (MIT). Game logos, and ESL's mark on the events it runs: [Simple Icons](https://simpleicons.org) (CC0) and Wikimedia Commons; game names, logos, team logos, and player photos belong to their owners.
- Fonts: Big Shoulders and Instrument Sans (SIL Open Font License), through Google Fonts.

## Licence

The code is [MIT](LICENSE). The data, logos, and pictures it shows are not ours and are not covered by it.
