'use client';

import Link from 'next/link';
import { goingBack } from './Motion';
import { Search } from './Search';

// The mark (Phase 9): a squared S cut from a red tile, its middle bar the dash between two scores. The same drawing is the tab icon (app/icon.svg).
// Phase 11: Tailwind, as the approved drawing (docs/design-review/phase-11/home.html). On a phone the logo sits left and search right.
export function Header() {
  return (
    <header className="wrap top relative z-30 flex h-16 items-center gap-8 max-md:h-14 max-md:justify-between">
      {/* From another page the logo leads back to the scores, so that page arrives from the left. On the scores it changes nothing. */}
      <Link className="brand flex flex-none items-center gap-2.5 rounded-xl max-md:gap-2" href="/" onClick={() => { if (location.pathname !== '/') goingBack(); }} aria-label="Scrim, home">
        <svg className="mark size-8 max-md:size-7" viewBox="0 0 32 32" aria-hidden="true"><rect className="fill-brand" width="32" height="32" rx="9" /><path className="fill-white" d="M25 4.75H13A7 7 0 0 0 13 18.75H19A1.5 1.5 0 0 1 19 21.75H7V27.25H19A7 7 0 0 0 19 13.25H13A1.5 1.5 0 0 1 13 10.25H25z" /></svg>
        <span className="wm font-display text-[28px] font-extrabold leading-none tracking-tight">scrim</span>
      </Link>
      <Search />
      <div className="tools ml-auto flex items-center gap-2 max-md:contents">
        {/* The "Hide scores" switch stood here. It is switched off for now (lib/hide-scores.ts says how to bring it back):
            <button className="sw" type="button" role="switch" aria-checked={hide} aria-label="Hide scores" title="Hide scores, for watching later" onClick={toggleHideScores}><i /><b>Hide scores</b></button>
            The light and dark switch stood here too. The site is dark only (Collin, 2026-12-16). */}
      </div>
    </header>
  );
}
