import type { Metadata } from 'next';
import { Mona_Sans } from 'next/font/google';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { GameSprite } from '../components/GameMark';
import { Header } from '../components/Header';
import { ASK_EARLY } from '../lib/early';
import './globals.css';
import { Providers } from './providers';

// Two typefaces (Phase 12). Next.js downloads the first at build time and serves both from this site.
// Mona Sans for everything you read, its width axis for headings and the big team names (`font-stretch` in globals.css).
// Scrim Figures for every score and time: digits and a colon only, cut from the S of the site's mark
// (docs/design-review/phase-12/fonts/font.py makes them). Each file is under 1 KB.
const text = Mona_Sans({ subsets: ['latin'], axes: ['wdth'], variable: '--font', display: 'swap' });
const figures = localFont({
  src: [{ path: './fonts/figs-bold.woff2', weight: '800' }, { path: './fonts/figs-mid.woff2', weight: '500' }],
  variable: '--font-f', display: 'block', adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: 'Scrim · live esports scores',
  description: 'Live scores and the day’s schedule across every major esport, on one page.',
  // The site is for friends with the address (Phase 8): no page goes into search results. `app/robots.ts` keeps crawlers off the data routes.
  robots: { index: false, follow: false },
};

// Runs before the first paint. (It applied a stored light-theme choice too, until the site became dark only on 2026-12-16.
// "Hide scores" was applied here as well. It is switched off for now: lib/hide-scores.ts says how to bring it back.)
// It counts the followed teams and players, so the "Your teams" card is drawn at its final height from the start
// (65px a row and 8px under the last; past 7 rows, 6 rows and a "Show all" button: 439px) and the card below it does not jump. With no team followed, the card
// lists the followed events under its first-visit text: 31px for their heading and 65px each.
// "data-mine" says a team or player is followed, so the card's first-visit text, which is in the page from the start, stays hidden.
// lib/use-following.ts keeps the mark and the two heights true after a follow or an unfollow, with the same sums: change both together.
// The card is off the home page for now (2026-12-16, components/Home.tsx); this stays so it comes back whole.
const BEFORE_PAINT = `try{var f=JSON.parse(localStorage.getItem('following')||'{}'),n=(f.teams||[]).length+(f.players||[]).length;if(n){document.documentElement.style.setProperty('--tph',(n>7?439:n*65+8)+'px');document.documentElement.setAttribute('data-mine','')}else if((f.events||[]).length)document.documentElement.style.setProperty('--tpe',31+65*f.events.length+'px')}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${figures.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `${BEFORE_PAINT};${ASK_EARLY}` }} />
        {/* Every page draws team logos from this host. Opening the connection early gets the first logos on screen sooner. */}
        <link rel="preconnect" href="https://cdn-api.pandascore.co" crossOrigin="anonymous" />
      </head>
      <body>
        <GameSprite />
        <Providers>
          <Header />
          {children}
        </Providers>
        {/* Phase 11: the drawing's footer. */}
        <footer className="foot text-[13px] text-muted-foreground [&_a]:underline [&_a]:underline-offset-2">
          <div className="wrap flex flex-wrap justify-between gap-4 py-6 max-md:flex-col max-md:gap-2">
            <span>Scores can run a few minutes behind the broadcast.</span>
            <span>Source: PandaScore</span>
            {/* The licence of the Rocket League shield asks for this credit (components/GameMark.tsx). */}
            <span>
              Rocket League shield: Psyonix, cut from <a href="https://commons.wikimedia.org/wiki/File:Rocket_League_logo.svg">the original</a>,{' '}
              <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
