'use client';

// One finished Dota 2 game, opened under the games (Phase 7b; Phase 12: at the page's full width, the two teams facing each other).
// The kills stand in the middle, and so do the numbers people compare: kills, deaths and assists meet at the centre line.
// Then each player's hero, in the order they were picked, their items at the end, and the side's bans. The data comes from OpenDota.
// It is drawn only while Hide scores is off: the games are hidden whole otherwise.

import Image from 'next/image';
import type { CSSProperties } from 'react';
import { firstPick } from '../lib/match-page';
import type { GameDetails, Hero, Item, Match } from '../lib/types';
import { Versus } from './Versus';

/**
 * A hero's portrait, shrunk by our server to the size drawn (next.config.ts allows Valve's hero folder only).
 * `named`: the hero's name is not written beside it, so the picture carries the name for screen readers and on hover.
 */
function HeroPic({ hero, width, height, named = false }: { hero: Hero; width: number; height: number; named?: boolean }) {
  const name = named ? { title: hero.name } : {};
  if (!hero.picture) {
    return <span className="hp" style={{ width, height }} {...name} {...(named ? { role: 'img', 'aria-label': hero.name } : { 'aria-hidden': true })} />;
  }
  return <Image className="hp" src={hero.picture} width={width} height={height} alt={named ? hero.name : ''} {...name} />;
}

/** One item slot, 22 × 16, shrunk by our server like the heroes. An empty slot keeps its place. */
function ItemPic({ item, label }: { item: Item | null; label?: string }) {
  if (!item) return <li aria-hidden="true" />;
  const name = label ? `${label}: ${item.name}` : item.name;
  return <li title={name}>{item.picture ? <Image className="it" src={item.picture} width={22} height={16} alt={name} /> : <span className="it" role="img" aria-label={name} />}</li>;
}

export function GameDetail({ m, d, id }: { m: Match; d: GameDetails; id: string }) {
  const first = firstPick(d);
  return (
    <div className="gd" id={id}>
      <Versus m={m} score={d.kills} what="Kills" said={`${d.kills[0]} kills to ${d.kills[1]}`} notes={[0, 1].map((i) => `${d.radiant === i ? 'Radiant' : 'Dire'}${first === i ? ', first pick' : ''}`)} />
      <div className="gd-sides">
        {m.sides.map((s, i) => {
          const side = i as 0 | 1;
          const bans = d.draft.filter((x) => !x.pick && x.side === side);
          return (
            <section className="gd-side" key={s.competitor.id} aria-label={`${s.competitor.name} in game ${d.number}`}>
              <div className="gd-h" aria-hidden="true"><b>{s.competitor.name}</b><span className="gd-kda"><span>K</span><span>D</span><span>A</span></span></div>
              <ol className="gd-pl">
                {/* By place, not by hero: a game OpenDota has not fully read can list hero 0 more than once. */}
                {d.players[side].map((p, n) => (
                  <li key={n} style={{ '--i': n } as CSSProperties}>
                    <HeroPic hero={p.hero} width={48} height={27} />
                    <span className="gd-who"><b>{p.name ?? 'Player not named'}</b><span>{p.hero.name}</span></span>
                    <span className="gd-kda fig" aria-hidden="true"><span>{p.kills}</span><span>{p.deaths}</span><span>{p.assists}</span></span>
                    <span className="vh">{p.kills} kills, {p.deaths} deaths, {p.assists} assists</span>
                    {p.items.some(Boolean) || p.neutral ? (
                      <ul className="gd-it" aria-label={`${p.name ?? p.hero.name}'s items`}>
                        {p.items.map((it, n) => <ItemPic key={n} item={it} />)}
                        {p.neutral ? <ItemPic item={p.neutral} label="Neutral item" /> : null}
                      </ul>
                    ) : null}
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
      <p className="gd-src">{d.minutes} min of game time. Draft, heroes, items and kills from OpenDota</p>
    </div>
  );
}
