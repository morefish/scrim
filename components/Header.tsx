'use client';

import Link from 'next/link';
import { toggleHideScores, useHideScores } from '../lib/hide-scores';
import { toggleTheme, useTheme } from '../lib/theme';
import { MoonIcon, SunIcon } from './icons';
import { Search } from './Search';

// "Scrim" is a working name. The dot on the i is the live dot.
export function Header() {
  const theme = useTheme();
  const hide = useHideScores();
  return (
    <header className="wrap top">
      <Link className="brand" href="/" aria-label="Scrim, home">scr<span className="i">ı</span>m</Link>
      <Search />
      <div className="tools">
        {/* On the narrowest phones only the switch itself shows. Its name is still read out. */}
        <button className="sw" type="button" role="switch" aria-checked={hide} aria-label="Hide scores" title="Hide scores, for watching later" onClick={toggleHideScores}><i /><b>Hide scores</b></button>
        <button className="ib" type="button" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
      </div>
    </header>
  );
}
