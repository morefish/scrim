'use client';

// One finished CS2 map, opened under the games (2026-12-11; Phase 12: full width, the two teams facing each other): the rounds in the
// middle, each side's halves and whether it picked the map, its five players with kills, deaths, average damage and rating, and the
// match's map veto. The data comes from Cito, for the biggest finished matches only. Drawn only while Hide scores is off, as GameDetail.

import type { CSSProperties } from 'react';
import { shortName } from '../lib/home';
import type { MapDetails, Match, VetoStep } from '../lib/types';
import { Versus } from './Versus';

function vetoText(m: Match, v: VetoStep): string {
  if (v.action === 'left' || v.side === null) return `${v.map} left over`;
  return `${shortName(m.sides[v.side].competitor)} ${v.action === 'pick' ? 'picked' : 'banned'} ${v.map}`;
}

/** "Their pick, halves 7 and 6, 2 in overtime" */
function sideNote(d: MapDetails, side: 0 | 1): string {
  const h = d.halves?.[side];
  const overtime = h ? d.rounds[side] - h[0] - h[1] : 0;
  const words = [d.pick === side ? 'their pick' : '', h ? `halves ${h[0]} and ${h[1]}` : '', overtime > 0 ? `${overtime} in overtime` : ''].filter(Boolean).join(', ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function MapDetail({ m, d, veto, id }: { m: Match; d: MapDetails; veto: VetoStep[]; id: string }) {
  return (
    <div className="gd" id={id}>
      <Versus m={m} score={d.rounds} what={d.name} said={`${d.name}, ${d.rounds[0]} rounds to ${d.rounds[1]}`} notes={[sideNote(d, 0), sideNote(d, 1)]} />
      <div className="gd-sides">
        {m.sides.map((s, i) => {
          const side = i as 0 | 1;
          return (
            <section className="gd-side" key={s.competitor.id} aria-label={`${s.competitor.name} on ${d.name}`}>
              {d.players[side].length ? (
                <table className="md-pl">
                  <thead>
                    <tr>
                      <th scope="col"><span className="vh">Player</span><b aria-hidden="true">{s.competitor.name}</b></th>
                      <th scope="col"><abbr title="Kills">K</abbr></th>
                      <th scope="col"><abbr title="Deaths">D</abbr></th>
                      <th scope="col"><abbr title="Average damage per round">ADR</abbr></th>
                      <th scope="col"><abbr title="Cito's own rating">Rating</abbr></th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.players[side].map((p, n) => (
                      <tr key={n} style={{ '--i': n } as CSSProperties}>
                        <th scope="row">{p.name}</th>
                        <td className="fig">{p.kills}</td>
                        <td className="fig">{p.deaths}</td>
                        <td className="fig">{p.adr === null ? '' : Math.round(p.adr)}</td>
                        <td className="fig">{p.rating === null ? '' : p.rating.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="quiet">No player lines for this map.</p>}
            </section>
          );
        })}
      </div>
      {veto.length ? <p className="md-veto"><b>Veto</b> {veto.map((v) => vetoText(m, v)).join(', ')}</p> : null}
      <p className="gd-src">Maps, rounds and player stats from Cito</p>
    </div>
  );
}
