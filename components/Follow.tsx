'use client';

// The star: a mark on things the visitor follows, and the buttons that follow and unfollow.

import { useState } from 'react';
import { teamCard, togglePlayer, toggleTeam } from '../lib/following';
import type { Competitor } from '../lib/types';
import { changeFollowing, FOLLOWING } from '../lib/use-following';
import { StarIcon } from './icons';

/** Follows or unfollows one side of a match: a team, or a player in a one-on-one game. */
export const toggleSide = (c: Competitor, game: string): void =>
  changeFollowing((f) => (c.kind === 'team' ? toggleTeam(f, teamCard(c, game)) : togglePlayer(f, { id: c.id, name: c.name, realName: null, photo: c.logo, game, team: null })));

/** The small star next to a name the visitor follows. Nothing while following is switched off (FOLLOWING). */
export const Star = () => (FOLLOWING ? (
  <span className="star" role="img" aria-label="You follow this"><StarIcon /></span>
) : null);

interface ToggleProps {
  on: boolean;
  /** What is being followed, for screen readers: "Team Spirit, Dota 2". */
  name: string;
  onToggle: () => void;
}

/**
 * The star in a follow button. The tap that follows makes it bounce, with a gold ring spreading out (Phase 9d).
 * `pops` counts those taps: each one gives the star a new key, which plays the animation again. 0 plays nothing,
 * so a star that is already on when the page loads, or turned on in another tab, stays still.
 */
const PoppingStar = ({ on, pops }: { on: boolean; pops: number }) => (
  <span className={`sic${pops ? ' burst' : ''}`} key={pops}><StarIcon on={on} />{pops ? <i className="star-ring" aria-hidden="true" /> : null}</span>
);

/** A star button. One tap follows, the next tap stops. Nothing while following is switched off (FOLLOWING). */
export function StarButton({ on, name, onToggle }: ToggleProps) {
  const [pops, setPops] = useState(0);
  if (!FOLLOWING) return null;
  return (
    <button className="starbtn" type="button" aria-pressed={on} aria-label={`Follow ${name}`} title={on ? 'Following. Press to stop.' : 'Follow'} onClick={() => { if (!on) setPops((n) => n + 1); onToggle(); }}>
      <PoppingStar on={on} pops={pops} />
    </button>
  );
}

/** The same button with words, for lists where following is the main thing to do. Nothing while following is switched off. */
export function FollowChip({ on, name, onToggle }: ToggleProps) {
  const [pops, setPops] = useState(0);
  if (!FOLLOWING) return null;
  return (
    <button className={`chip${on ? ' on' : ''}`} type="button" aria-pressed={on} aria-label={`Follow ${name}`} onClick={() => { if (!on) setPops((n) => n + 1); onToggle(); }}>
      <PoppingStar on={on} pops={pops} />{on ? 'Following' : 'Follow'}
    </button>
  );
}
