'use client';

// One finished Dota 2 game, opened under its row in the Games table (Phase 7b): for each side, Radiant or Dire, its kills,
// its five players with their heroes in the order they were picked, and its bans. The data comes from OpenDota.
// It is drawn only while Hide scores is off: the Games card hides itself whole otherwise.

import Image from 'next/image';
import { shortName } from '../lib/home';
import { firstPick } from '../lib/match-page';
import type { GameDetails, Hero, Match } from '../lib/types';
import { Logo } from './Logo';

/**
 * A hero's portrait, shrunk by our server to the size drawn (next.config.ts allows Valve's hero folder only).
 * `named`: the hero's name is not written beside it, so the picture carries the name for screen readers and on hover.
 */
function HeroPic({ hero, width, height, named = false }: { hero: Hero; width: number; height: number; named?: boolean }) {
  const name = named ? { title: hero.name } : {};
  if (!hero.picture) {
    return <span className="hp none" style={{ width, height }} {...name} {...(named ? { role: 'img', 'aria-label': hero.name } : { 'aria-hidden': true })} />;
  }
  return <Image className="hp" src={hero.picture} width={width} height={height} alt={named ? hero.name : ''} {...name} />;
}

export function GameDetail({ m, d, id }: { m: Match; d: GameDetails; id: string }) {
  const first = firstPick(d);
  return (
    <div className="gd" id={id}>
      <div className="gd-sides">
        {m.sides.map((s, i) => {
          const side = i as 0 | 1;
          const bans = d.draft.filter((x) => !x.pick && x.side === side);
          return (
            <section className="gd-side" key={s.competitor.id} aria-label={`${s.competitor.name} in game ${d.number}`}>
              <h3>
                <Logo of={s.competitor} />
                <span className="gd-n">{shortName(s.competitor)}</span>
                <span className="tag">{d.radiant === side ? 'Radiant' : 'Dire'}</span>
                {first === side ? <span className="tag">First pick</span> : null}
                <span className="gd-k num"><b>{d.kills[side]}</b> {d.kills[side] === 1 ? 'kill' : 'kills'}</span>
              </h3>
              <ol className="gd-pl">
                {/* By place, not by hero: a game OpenDota has not fully read can list hero 0 more than once. */}
                {d.players[side].map((p, n) => (
                  <li key={n}>
                    <HeroPic hero={p.hero} width={48} height={27} />
                    <span className="gd-who"><b>{p.name ?? 'Player not named'}</b><span>{p.hero.name}</span></span>
                    <span className="gd-kda num" aria-hidden="true">{p.kills}/{p.deaths}/{p.assists}</span>
                    <span className="vh">{p.kills} kills, {p.deaths} deaths, {p.assists} assists</span>
                  </li>
                ))}
              </ol>
              {bans.length ? (
                <div className="gd-bans">
                  <span>Bans</span>
                  <ul>{bans.map((b, n) => <li key={n}><HeroPic hero={b.hero} width={34} height={19} named /></li>)}</ul>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
      <p className="gd-src">{d.minutes} min of game time · Draft, heroes, and kills from OpenDota</p>
    </div>
  );
}
