'use client';

import Link from 'next/link';
import { toggleTheme, useTheme } from '../lib/theme';
import { MoonIcon, SunIcon } from './icons';
import { goingBack } from './Motion';
import { Search } from './Search';

// The mark (Phase 9): a squared S cut from a red tile, its middle bar the dash between two scores. The same drawing is the tab icon (app/icon.svg).
export function Header() {
  const theme = useTheme();
  return (
    <header className="wrap top">
      {/* From another page the logo leads back to the scores, so that page arrives from the left. On the scores it changes nothing. */}
      <Link className="brand" href="/" onClick={() => { if (location.pathname !== '/') goingBack(); }} aria-label="Scrim, home">
        <svg className="mark" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" /><path d="M25 4.75H13A7 7 0 0 0 13 18.75H19A1.5 1.5 0 0 1 19 21.75H7V27.25H19A7 7 0 0 0 19 13.25H13A1.5 1.5 0 0 1 13 10.25H25z" /></svg>
        <span className="wm">scrim</span>
      </Link>
      <Search />
      <div className="tools">
        {/* The "Hide scores" switch stood here. It is switched off for now (lib/hide-scores.ts says how to bring it back):
            <button className="sw" type="button" role="switch" aria-checked={hide} aria-label="Hide scores" title="Hide scores, for watching later" onClick={toggleHideScores}><i /><b>Hide scores</b></button> */}
        <button className="ib" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
    </header>
  );
}
