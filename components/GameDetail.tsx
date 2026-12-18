'use client';

// One finished Dota 2 game, opened under its row in the Games table (Phase 7b): for each side, Radiant or Dire, its kills,
// its five players with their heroes in the order they were picked and their items at the end, and its bans. The data comes from OpenDota.
// It is drawn only while Hide scores is off: the Games card hides itself whole otherwise.

import Image from 'next/image';
import { shortName } from '../lib/home';
import { firstPick } from '../lib/match-page';
import type { GameDetails, Hero, Item, Match } from '../lib/types';
import { Logo } from './Logo';
import { GAME_BADGE } from '../lib/utils';
import { H3, KILLS, SIDE, SIDES, SOURCE } from './MapDetail';

/**
 * A hero's portrait, shrunk by our server to the size drawn (next.config.ts allows Valve's hero folder only).
 * `named`: the hero's name is not written beside it, so the picture carries the name for screen readers and on hover.
 */
function HeroPic({ hero, width, height, named = false }: { hero: Hero; width: number; height: number; named?: boolean }) {
  const name = named ? { title: hero.name } : {};
  if (!hero.picture) {
    return <span className="hp none block flex-none rounded-md bg-muted" style={{ width, height }} {...name} {...(named ? { role: 'img', 'aria-label': hero.name } : { 'aria-hidden': true })} />;
  }
  return <Image className="hp block flex-none rounded-md bg-muted object-cover" src={hero.picture} width={width} height={height} alt={named ? hero.name : ''} {...name} />;
}

/** One item slot, 22 × 16, shrunk by our server like the heroes. An empty slot keeps its place. */
function ItemPic({ item, label }: { item: Item | null; label?: string }) {
  if (!item) return <li className="none" aria-hidden="true" />;
  const name = label ? `${label}: ${item.name}` : item.name;
  return <li title={name}>{item.picture ? <Image className="it block h-4 w-[22px] object-cover" src={item.picture} width={22} height={16} alt={name} /> : <span className="it none block h-4 w-[22px]" role="img" aria-label={name} />}</li>;
}

export function GameDetail({ m, d, id }: { m: Match; d: GameDetails; id: string }) {
  const first = firstPick(d);
  return (
    <div className="gd w-0 min-w-full" id={id}>
      <div className={SIDES}>
        {m.sides.map((s, i) => {
          const side = i as 0 | 1;
          const bans = d.draft.filter((x) => !x.pick && x.side === side);
          return (
            <section className={SIDE} key={s.competitor.id} aria-label={`${s.competitor.name} in game ${d.number}`}>
              <h3 className={H3}>
                <Logo of={s.competitor} />
                <span className="gd-n truncate">{shortName(s.competitor)}</span>
                <span className={`tag ${GAME_BADGE}`}>{d.radiant === side ? 'Radiant' : 'Dire'}</span>
                {first === side ? <span className={`tag ${GAME_BADGE}`}>First pick</span> : null}
                <span className={KILLS}><b>{d.kills[side]}</b> {d.kills[side] === 1 ? 'kill' : 'kills'}</span>
              </h3>
              <ol className="gd-pl [&>li:first-child]:border-t-0">
                {/* By place, not by hero: a game OpenDota has not fully read can list hero 0 more than once. */}
                {d.players[side].map((p, n) => (
                  <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 border-t border-border/60 py-1.5" key={n}>
                    <HeroPic hero={p.hero} width={48} height={27} />
                    <span className="gd-who flex min-w-0 flex-col leading-tight [&>b]:truncate [&>b]:font-semibold [&>span]:truncate [&>span]:text-xs [&>span]:text-muted-foreground"><b>{p.name ?? 'Player not named'}</b><span>{p.hero.name}</span></span>
                    <span className="gd-kda num ml-auto whitespace-nowrap text-muted-foreground" aria-hidden="true">{p.kills}/{p.deaths}/{p.assists}</span>
                    <span className="vh">{p.kills} kills, {p.deaths} deaths, {p.assists} assists</span>
                    {p.items.some(Boolean) || p.neutral ? (
                      <ul className="gd-it col-[2/-1] mt-1.5 flex gap-[3px] [&>li:nth-child(7)]:ml-1.5 [&>li]:h-4 [&>li]:w-[22px] [&>li]:flex-none [&>li]:overflow-hidden [&>li]:rounded-[3px] [&>li]:bg-foreground/5" aria-label={`${p.name ?? p.hero.name}'s items`}>
                        {p.items.map((it, n) => <ItemPic key={n} item={it} />)}
                        {p.neutral ? <ItemPic item={p.neutral} label="Neutral item" /> : null}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ol>
              {bans.length ? (
                <div className="gd-bans mt-2 border-t border-border/60 pt-2.5 [&_.hp]:rounded [&_.hp]:opacity-70 [&_.hp]:grayscale">
                  <span className="mb-1.5 block text-xs text-muted-foreground">Bans</span>
                  <ul className="flex flex-wrap gap-1">{bans.map((b, n) => <li key={n}><HeroPic hero={b.hero} width={34} height={19} named /></li>)}</ul>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
      <p className={SOURCE}>{d.minutes} min of game time · Draft, heroes, items, and kills from OpenDota</p>
    </div>
  );
}
