'use client';

// The star: a mark on things the visitor follows, and the buttons that follow and unfollow.

import { teamCard, togglePlayer, toggleTeam } from '../lib/following';
import type { Competitor } from '../lib/types';
import { changeFollowing } from '../lib/use-following';
import { StarIcon } from './icons';

/** Follows or unfollows one side of a match: a team, or a player in a one-on-one game. */
export const toggleSide = (c: Competitor, game: string): void =>
  changeFollowing((f) => (c.kind === 'team' ? toggleTeam(f, teamCard(c, game)) : togglePlayer(f, { id: c.id, name: c.name, realName: null, photo: c.logo, game, team: null })));

/** The small star next to a name the visitor follows. */
export const Star = () => (
  <span className="star" role="img" aria-label="You follow this"><StarIcon /></span>
);

interface ToggleProps {
  on: boolean;
  /** What is being followed, for screen readers: "Team Spirit, Dota 2". */
  name: string;
  onToggle: () => void;
}

/** A star button. One tap follows, the next tap stops. */
export function StarButton({ on, name, onToggle }: ToggleProps) {
  return (
    <button className="starbtn" type="button" aria-pressed={on} aria-label={`Follow ${name}`} title={on ? 'Following. Press to stop.' : 'Follow'} onClick={onToggle}>
      <StarIcon on={on} />
    </button>
  );
}

/** The same button with words, for lists where following is the main thing to do. */
export function FollowChip({ on, name, onToggle }: ToggleProps) {
  return (
    <button className={`chip${on ? ' on' : ''}`} type="button" aria-pressed={on} aria-label={`Follow ${name}`} onClick={onToggle}>
      <StarIcon on={on} />{on ? 'Following' : 'Follow'}
    </button>
  );
}
