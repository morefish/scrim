'use client';

// One finished CS2 map, opened under its row in the Games table (2026-12-11): for each side, its rounds and halves, whether it
// picked the map, and its five players with kills, deaths, average damage, and rating; then the match's map veto.
// The data comes from Cito, for the biggest finished matches only. Drawn only while Hide scores is off, as GameDetail.

import { shortName } from '../lib/home';
import type { MapDetails, Match, VetoStep } from '../lib/types';
import { Logo } from './Logo';

function vetoText(m: Match, v: VetoStep): string {
  if (v.action === 'left' || v.side === null) return `${v.map} left over`;
  return `${shortName(m.sides[v.side].competitor)} ${v.action === 'pick' ? 'picked' : 'banned'} ${v.map}`;
}

export function MapDetail({ m, d, veto, id }: { m: Match; d: MapDetails; veto: VetoStep[]; id: string }) {
  return (
    <div className="gd" id={id}>
      <div className="gd-sides">
        {m.sides.map((s, i) => {
          const side = i as 0 | 1;
          const h = d.halves?.[side];
          const overtime = h ? d.rounds[side] - h[0] - h[1] : 0;
          return (
            <section className="gd-side" key={s.competitor.id} aria-label={`${s.competitor.name} on ${d.name}`}>
              <h3>
                <Logo of={s.competitor} />
                <span className="gd-n">{shortName(s.competitor)}</span>
                {d.pick === side ? <span className="tag">Their pick</span> : null}
                <span className="gd-k num"><b>{d.rounds[side]}</b> {d.rounds[side] === 1 ? 'round' : 'rounds'}</span>
              </h3>
              {h ? <p className="md-h num">Halves {h[0]} and {h[1]}{overtime > 0 ? `, ${overtime} in overtime` : ''}</p> : null}
              {d.players[side].length ? (
                <table className="md-pl">
                  <thead>
                    <tr>
                      <th scope="col">Player</th>
                      <th scope="col" className="r">K–D</th>
                      <th scope="col" className="r"><abbr title="Average damage per round">ADR</abbr></th>
                      <th scope="col" className="r"><abbr title="Cito's own rating">Rating</abbr></th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.players[side].map((p, n) => (
                      <tr key={n}>
                        <td>{p.name}</td>
                        <td className="r num"><span aria-hidden="true">{p.kills}–{p.deaths}</span><span className="vh">{p.kills} kills, {p.deaths} deaths</span></td>
                        <td className="r num">{p.adr === null ? '' : Math.round(p.adr)}</td>
                        <td className="r num">{p.rating === null ? '' : p.rating.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <p className="md-h">No player lines for this map.</p>}
            </section>
          );
        })}
      </div>
      {veto.length ? <p className="md-veto"><span>Veto</span>{' '}{veto.map((v) => vetoText(m, v)).join(' · ')}</p> : null}
      <p className="gd-src">Maps, rounds, and player stats from Cito</p>
    </div>
  );
}
