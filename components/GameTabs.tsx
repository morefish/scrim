'use client';

// The row of game tabs under the header. On the home page a tab filters the page.
// On a match page a tab leads back to the home page, with that game chosen.
// Phase 12: plain words, the chosen one marked by the dash of the site's mark, scrolling sideways when they do not fit.
// The dash moves to the chosen tab (Glide in Motion.tsx); until it is measured, the chosen tab draws its own.

import { useRef, useState } from 'react';
import { GAMES, gameLabel, liveCounts, tabOrder } from '../lib/home';
import type { Match } from '../lib/types';
import { useFollowing } from '../lib/use-following';
import { cn } from '../lib/utils';
import { DownIcon } from './icons';
import { Glide, useGlide } from './Motion';

interface Props {
  game: string | null;
  onGame: (game: string | null) => void;
  /** The live matches, for the count on each tab. */
  live: Match[];
  /** Other matches on the page. A game the tabs do not know yet still gets a tab when it has matches. */
  others?: Match[];
}

export function GameTabs({ game, onGame, live, others = [] }: Props) {
  const [more, setMore] = useState(false);
  const following = useFollowing();
  const counts = liveCounts(live);
  const seen = new Set([...live, ...others].map((m) => m.game.name));
  const tabs = tabOrder([...GAMES.map((g) => g.name), ...[...seen].filter((name) => !GAMES.some((g) => g.name === name))], following);
  // The highlight glides to the chosen tab (Phase 9d). The order of the tabs can change when the visitor follows something.
  const row = useRef<HTMLDivElement>(null);
  const glide = useGlide(row, `${game}|${tabs.join()}|${more}`);

  return (
    <nav className="games" aria-label="Games">
      <div className="wrap tabs-x">
        <div className={cn('tabs', more && 'all', glide && 'glided')} ref={row}>
          <Glide at={glide} />
          <button className="tab" type="button" aria-pressed={!game} onClick={() => onGame(null)}>All games</button>
          {tabs.map((name, i) => (
            <button className={cn('tab', i > 9 && name !== game && !more && 'min-[1121px]:hidden')} type="button" key={name} data-game={name} aria-pressed={game === name} onClick={() => onGame(name)}>
              {gameLabel(name)}
              {game !== name && counts[name] ? <span className="n" aria-label={`${counts[name]} live`}>{counts[name]}</span> : null}
            </button>
          ))}
          {/* Ten tabs fit. Past that, the rest wait behind "More". The site shows nine games since Phase 9b. */}
          {tabs.length > 10 && !more ? <button className="tab tab-more" type="button" onClick={() => setMore(true)}>More<DownIcon /></button> : null}
        </div>
      </div>
    </nav>
  );
}
