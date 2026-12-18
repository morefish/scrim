'use client';

// One finished CS2 map, opened under its row in the Games table (2026-12-11): for each side, its rounds and halves, whether it
// picked the map, and its five players with kills, deaths, average damage, and rating; then the match's map veto.
// The data comes from Cito, for the biggest finished matches only. Drawn only while Hide scores is off, as GameDetail.

import { shortName } from '../lib/home';
import type { MapDetails, Match, VetoStep } from '../lib/types';
import { Logo } from './Logo';
import { GAME_BADGE } from '../lib/utils';

// Phase 11: the two panels' shared parts (GameDetail uses them too), in the home page's look. Each side is a small card.
export const SIDES = 'gd-sides grid grid-cols-2 gap-3 max-md:grid-cols-1 max-md:gap-2.5';
export const SIDE = 'gd-side min-w-0 rounded-lg border border-border bg-background/40 px-3.5 pb-3.5 pt-3';
export const H3 = 'mb-1.5 flex flex-wrap items-center gap-2 text-sm font-semibold [&_.lg]:[--s:22px]';
export const KILLS = 'gd-k num ml-auto whitespace-nowrap text-xs font-normal text-muted-foreground [&>b]:mr-1 [&>b]:font-display [&>b]:text-2xl [&>b]:font-bold [&>b]:leading-none [&>b]:text-foreground';
export const SOURCE = 'gd-src mt-2.5 text-xs text-muted-foreground';
// The players' table sits inside the Games table: its cells are its own.
const PTH = 'pb-1 pt-1.5 text-left text-xs font-medium text-muted-foreground';

const PTD = 'whitespace-nowrap border-t border-border/60 py-1.5 font-normal';
const PR = 'pl-3 text-right';

function vetoText(m: Match, v: VetoStep): string {
  if (v.action === 'left' || v.side === null) return `${v.map} left over`;
  return `${shortName(m.sides[v.side].competitor)} ${v.action === 'pick' ? 'picked' : 'banned'} ${v.map}`;
}

export function MapDetail({ m, d, veto, id }: { m: Match; d: MapDetails; veto: VetoStep[]; id: string }) {
  return (
    <div className="gd w-0 min-w-full" id={id}>
      <div className={SIDES}>
        {m.sides.map((s, i) => {
          const side = i as 0 | 1;
          const h = d.halves?.[side];
          const overtime = h ? d.rounds[side] - h[0] - h[1] : 0;
          return (
            <section className={SIDE} key={s.competitor.id} aria-label={`${s.competitor.name} on ${d.name}`}>
              <h3 className={H3}>
                <Logo of={s.competitor} />
                <span className="gd-n truncate">{shortName(s.competitor)}</span>
                {d.pick === side ? <span className={`tag ${GAME_BADGE}`}>Their pick</span> : null}
                <span className={KILLS}><b>{d.rounds[side]}</b> {d.rounds[side] === 1 ? 'round' : 'rounds'}</span>
              </h3>
              {h ? <p className="md-h num mb-1 text-xs text-muted-foreground">Halves {h[0]} and {h[1]}{overtime > 0 ? `, ${overtime} in overtime` : ''}</p> : null}
              {d.players[side].length ? (
                <table className="md-pl w-full border-collapse [&_abbr]:no-underline">
                  <thead>
                    <tr>
                      <th scope="col" className={PTH}>Player</th>
                      <th scope="col" className={`r ${PTH} pl-3 text-right`}>K–D</th>
                      <th scope="col" className={`r ${PTH} pl-3 text-right`}><abbr title="Average damage per round">ADR</abbr></th>
                      <th scope="col" className={`r ${PTH} pl-3 text-right`}><abbr title="Cito's own rating">Rating</abbr></th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.players[side].map((p, n) => (
                      <tr key={n}>
                        <td className={`${PTD} w-full max-w-0 truncate font-semibold`}>{p.name}</td>
                        <td className={`r num ${PTD} ${PR}`}><span aria-hidden="true">{p.kills}–{p.deaths}</span><span className="vh">{p.kills} kills, {p.deaths} deaths</span></td>
                        <td className={`r num ${PTD} ${PR}`}>{p.adr === null ? '' : Math.round(p.adr)}</td>
                        <td className={`r num ${PTD} ${PR}`}>{p.rating === null ? '' : p.rating.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="md-h mb-1 text-xs text-muted-foreground">No player lines for this map.</p>}
            </section>
          );
        })}
      </div>
      {veto.length ? <p className="md-veto mt-3 text-xs leading-normal text-muted-foreground [&>span]:mr-1 [&>span]:font-semibold [&>span]:text-foreground"><span>Veto</span>{' '}{veto.map((v) => vetoText(m, v)).join(' · ')}</p> : null}
      <p className={SOURCE}>Maps, rounds, and player stats from Cito</p>
    </div>
  );
}
