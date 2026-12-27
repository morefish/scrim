'use client';

// The top of a game's details: the two teams at the edges, and what decided the game between them. Shared by the Dota 2 game
// (kills) and the CS2 map (rounds).

import type { ReactNode } from 'react';
import type { Match } from '../lib/types';

export function Versus({ m, score, what, said, notes }: { m: Match; score: [number, number]; what: string; said: string; notes: ReactNode[] }) {
  return (
    <header className="gd-vs">
      <h3 className="gd-n">{m.sides[0]?.competitor.name}<small>{notes[0]}</small></h3>
      <p className="gd-k"><span className="fig" aria-hidden="true"><span>{score[0]}</span><i className="dash" /><span>{score[1]}</span></span><small aria-hidden="true">{what}</small><span className="vh">{said}</span></p>
      <h3 className="gd-n">{m.sides[1]?.competitor.name}<small>{notes[1]}</small></h3>
    </header>
  );
}
