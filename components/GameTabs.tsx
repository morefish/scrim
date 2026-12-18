'use client';

// The row of game tabs under the header. On the home page a tab filters the page.
// On a match page a tab leads back to the home page, with that game chosen.
// Phase 11: one segmented strip, the chosen game raised (the approved drawing), scrolling sideways when it does not fit.
// The raised highlight glides to the chosen tab (Phase 9d); until it is measured, the chosen tab draws its own.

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
    <nav className="games sticky top-0 z-20 border-b border-border bg-(--bg)/82 backdrop-blur-lg backdrop-saturate-150" aria-label="Games">
      <div className="wrap overflow-x-auto pb-3 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className={cn('tabs group/tabs relative inline-flex h-10 w-max items-center gap-1 rounded-lg bg-muted/60 p-1 [&>.glide]:rounded-md [&>.glide]:bg-background [&>.glide]:shadow-sm', more && 'all', glide && 'glided')} ref={row}>
          <Glide at={glide} />
          <button className="tab relative z-[1] flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:translate-y-px aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm group-[.glided]/tabs:aria-pressed:bg-transparent group-[.glided]/tabs:aria-pressed:shadow-none" type="button" aria-pressed={!game} onClick={() => onGame(null)}>All games</button>
          {tabs.map((name, i) => (
            <button className={cn('tab relative z-[1] flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:translate-y-px aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm group-[.glided]/tabs:aria-pressed:bg-transparent group-[.glided]/tabs:aria-pressed:shadow-none', i > 9 && name !== game && !more && 'min-[1121px]:hidden')} type="button" key={name} data-game={name} aria-pressed={game === name} onClick={() => onGame(name)}>
              {gameLabel(name)}
              {game !== name && counts[name] ? <span className="n flex items-center gap-1 text-xs font-semibold text-live" aria-label={`${counts[name]} live`}><i className="pulse s" />{counts[name]}</span> : null}
            </button>
          ))}
          {/* Ten tabs fit. Past that, the rest wait behind "More". The site shows nine games since Phase 9b. */}
          {tabs.length > 10 && !more ? <button className="tab tab-more relative z-[1] flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground active:translate-y-px aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm group-[.glided]/tabs:aria-pressed:bg-transparent group-[.glided]/tabs:aria-pressed:shadow-none max-[1120px]:hidden" type="button" onClick={() => setMore(true)}>More<DownIcon /></button> : null}
        </div>
      </div>
    </nav>
  );
}
