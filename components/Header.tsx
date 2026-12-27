'use client';

import Link from 'next/link';
import { goingBack } from './Motion';
import { Search } from './Search';

// The mark (Phase 9): a squared S cut from a red tile, its middle bar the dash between two scores. The same drawing is the tab icon (app/icon.svg).
// Phase 12: on the page's 12 columns, search over the side column. On a phone the logo sits left and search right.
export function Header() {
  return (
    <header className="wrap top">
      {/* From another page the logo leads back to the scores, so that page arrives from the left. On the scores it changes nothing. */}
      <Link className="brand" href="/" prefetch={false} onClick={() => { if (location.pathname !== '/') goingBack(); }} aria-label="Scrim, home">
        <svg viewBox="-2 -2 36 36" aria-hidden="true"><rect className="fill-brand" width="32" height="32" rx="9" /><path className="fill-white" d="M25 4.75H13A7 7 0 0 0 13 18.75H19A1.5 1.5 0 0 1 19 21.75H7V27.25H19A7 7 0 0 0 19 13.25H13A1.5 1.5 0 0 1 13 10.25H25z" /></svg>
        <span>scrim</span>
      </Link>
      <Search />
      <div className="contents">
        {/* The "Hide scores" switch stood here. It is switched off for now (lib/hide-scores.ts says how to bring it back):
            <button className="sw" type="button" role="switch" aria-checked={hide} aria-label="Hide scores" title="Hide scores, for watching later" onClick={toggleHideScores}><i /><b>Hide scores</b></button>
            The light and dark switch stood here too. The site is dark only (Collin, 2026-12-16). */}
      </div>
    </header>
  );
}
