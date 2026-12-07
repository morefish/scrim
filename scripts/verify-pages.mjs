// Phase 6 check: what does the free PandaScore plan give for a team page, a player page, and an event page?
// Run from the project root:
//   node --env-file-if-exists=.env.local scripts/verify-pages.mjs
// Needs PANDASCORE_TOKEN in .env.local. The token is never printed or saved. Makes about 22 PandaScore calls.
// It rewrites the samples whose names start with "page-".

import { writeFile } from 'node:fs/promises';

const TOKEN = process.env.PANDASCORE_TOKEN;
const BASE = 'https://api.pandascore.co';
const FIX = new URL('../fixtures/pandascore/', import.meta.url);

if (!TOKEN) {
  console.error('No PANDASCORE_TOKEN found. Put it in .env.local (see .env.example) and rerun.');
  process.exit(1);
}

let calls = 0;
let used = '?';
async function get(path) {
  calls++;
  const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' } });
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON body */ }
  used = res.headers.get('x-rate-limit-used') ?? used;
  const total = res.headers.get('x-total');
  const note = res.ok ? ` | ${Array.isArray(body) ? `${body.length} rows${total ? ` of ${total}` : ''}` : 'one object'}` : ` | ${body?.error ?? ''} ${body?.message ?? ''}`.trimEnd();
  console.log(`  GET ${path} -> ${res.status}${note}`);
  return res.ok ? body : null;
}
const head = (t) => console.log(`\n=== ${t} ===`);
const save = (name, data) => writeFile(new URL(name, FIX), JSON.stringify(data, null, 2));
const keys = (o) => (o ? Object.keys(o).join(', ') : 'nothing');
const short = (v, n = 160) => { const s = JSON.stringify(v); return s.length > n ? `${s.slice(0, n)}…` : s; };
const names = (m) => m.opponents.map((o) => o.opponent.name).join(' vs ') || 'to be decided';

// Two games, as the phase asks: Dota 2 and Counter-Strike. These numbers come from the saved samples.
const TEAMS = [[1669, 'Team Spirit, Dota 2', 'page-team-dota2.json'], [3216, 'Natus Vincere, CS2', 'page-team-cs2.json']];
const PLAYERS = [[30258, 'Yatoro, Dota 2', 'page-player-dota2.json'], [17541, 's1mple, CS2', 'page-player-cs2.json']];
const EVENTS = [[11243, 'DreamLeague Season 30, Dota 2', 'dota2'], [11176, 'PGL Major Singapore 2026, CS2', 'cs2']];

head('1. A team by its number');
for (const [id, who, file] of TEAMS) {
  const t = await get(`/teams/${id}`);
  if (!t) continue;
  console.log(`  ${who}: fields: ${keys(t)}`);
  console.log(`  players ${t.players?.length ?? 'missing'} | active ${t.players?.filter((p) => p.active).length} | with a role ${t.players?.filter((p) => p.role).length} | game ${t.current_videogame?.name} | country ${t.location}`);
  console.log(`  player fields: ${keys(t.players?.[0])}`);
  console.log(`  players: ${t.players?.map((p) => `${p.name}${p.active ? '' : ' (inactive)'}${p.role ? ` [${p.role}]` : ''}`).join(', ')}`);
  await save(file, t);
}

head('2. A player by its number');
for (const [id, who, file] of PLAYERS) {
  const p = await get(`/players/${id}`);
  if (!p) continue;
  console.log(`  ${who}: fields: ${keys(p)}`);
  console.log(`  ${short({ name: p.name, first: p.first_name, last: p.last_name, nationality: p.nationality, role: p.role, age: p.age, birthday: p.birthday, active: p.active, image: !!p.image_url, team: p.current_team?.name, game: p.current_videogame?.name }, 400)}`);
  await save(file, p);
}

head('3. An event (a "serie") by its number, and its stages');
const stages = {};
for (const [id, who, tag] of EVENTS) {
  const s = await get(`/series/${id}`);
  if (s) {
    console.log(`  ${who}: fields: ${keys(s)}`);
    console.log(`  stage fields inside the event: ${keys(s.tournaments?.[0])}`);
    await save(`page-serie-${tag}.json`, s);
  }
  const list = await get(`/tournaments?filter[serie_id]=${id}&sort=begin_at&per_page=100`);
  if (list) {
    stages[tag] = list;
    console.log(`  stages asked for by event: fields: ${keys(list[0])}`);
    for (const t of list) console.log(`    ${t.id} ${t.name} | ${t.begin_at?.slice(0, 10)} to ${t.end_at?.slice(0, 10) ?? '?'} | tier ${t.tier} | type ${t.type} | region ${t.region} | country ${t.country} | prize ${t.prizepool ?? 'none'} | bracket ${t.has_bracket} | teams ${t.teams?.length ?? 'missing'} | lineups ${t.expected_roster?.length ?? 'missing'} | matches inside ${t.matches?.length ?? 'missing'}`);
    await save(`page-serie-stages-${tag}.json`, list);
  }
}
const viaSerie = await get(`/series/${EVENTS[0][0]}/tournaments?per_page=100`);
if (viaSerie) console.log(`  the same through /series/{id}/tournaments: ${viaSerie.length} stages | teams in a row: ${viaSerie[0]?.teams?.length ?? 'missing'} | lineups in a row: ${viaSerie[0]?.expected_roster?.length ?? 'missing'}`);

head('4. Standings of a stage: is there a win-loss record?');
const standingsOf = async (id, what, file) => {
  const rows = await get(`/tournaments/${id}/standings?per_page=100`);
  if (!rows) return;
  console.log(`  ${what}: ${rows.length} rows | fields of a row: ${keys(rows[0])}`);
  for (const r of rows.slice(0, 4)) console.log(`    ${short({ ...r, team: r.team?.name, last_match: r.last_match ? `${r.last_match.id} ${r.last_match.name}` : undefined }, 300)}`);
  await save(file, rows);
};
const groupOf = (tag) => stages[tag]?.find((t) => !t.has_bracket) ?? stages[tag]?.[0];
const bracketOf = (tag) => stages[tag]?.find((t) => t.has_bracket);
if (groupOf('dota2')) await standingsOf(groupOf('dota2').id, `Dota 2 ${groupOf('dota2').name}`, 'page-standings-dota2.json');
for (const t of (stages.cs2 ?? []).filter((x) => !x.has_bracket).slice(0, 2)) await standingsOf(t.id, `CS2 ${t.name}`, `page-standings-cs2-${t.id}.json`);
if (bracketOf('dota2')) await standingsOf(bracketOf('dota2').id, `Dota 2 ${bracketOf('dota2').name} (a bracket stage)`, 'page-standings-bracket-dota2.json');

head('5. Brackets of a stage');
const bracketsOf = async (id, what, file) => {
  const rows = await get(`/tournaments/${id}/brackets?per_page=100`);
  if (!rows) return;
  console.log(`  ${what}: ${rows.length} matches | fields: ${keys(rows[0])}`);
  for (const m of rows.slice(0, 40)) console.log(`    ${m.id} "${m.name}" | ${m.status} | ${m.begin_at?.slice(0, 16) ?? m.scheduled_at?.slice(0, 16) ?? 'no time'} | ${names(m)} | fed by: ${m.previous_matches?.map((p) => `${p.type} of ${p.match_id}`).join(', ') || 'nothing'}`);
  await save(file, rows);
};
if (bracketOf('dota2')) await bracketsOf(bracketOf('dota2').id, `Dota 2 ${bracketOf('dota2').name}`, 'page-brackets-dota2.json');
if (bracketOf('cs2')) await bracketsOf(bracketOf('cs2').id, `CS2 ${bracketOf('cs2').name}`, 'page-brackets-cs2.json');
// A bracket that is being played right now, with results in it: Call of Duty League Kickoff Classic, Group B.
await bracketsOf(22534, 'Call of Duty Group B (being played)', 'page-brackets-played.json');

head('6. Every match of an event, in start order');
const all = await get(`/matches?filter[serie_id]=${EVENTS[0][0]}&sort=begin_at&per_page=100`);
if (all) {
  const by = {};
  for (const m of all) by[`${m.tournament.name}: ${m.status}`] = (by[`${m.tournament.name}: ${m.status}`] ?? 0) + 1;
  console.log(`  ${short(by, 400)}`);
  await save('page-serie-matches-dota2.json', all.slice(0, 30));
}

head('7. One-on-one games: StarCraft 2');
const sc = await get('/matches/past?filter[videogame]=starcraft-2&filter[status]=finished&sort=-end_at&per_page=10');
if (sc?.length) {
  const games = [...new Set(sc.map((m) => m.videogame.name))].join(', ');
  console.log(`  games in the answer: ${games} (the filter ${games === 'StarCraft 2' ? 'works' : 'DOES NOT work'})`);
  const solo = sc.find((m) => m.opponents.length === 2 && m.opponents.every((o) => o.type === 'Player'));
  console.log(`  opponent kinds: ${[...new Set(sc.flatMap((m) => m.opponents.map((o) => o.type)))].join(', ')}`);
  if (solo) {
    console.log(`  ${solo.id}: ${names(solo)} | ${solo.league.name} ${solo.serie.full_name} | results ${short(solo.results)}`);
    console.log(`  a solo opponent's fields: ${keys(solo.opponents[0].opponent)}`);
    await save('page-starcraft-matches.json', sc);
    const one = solo.opponents[0].opponent;
    const theirs = await get(`/matches/past?filter[opponent_id]=${one.id}&filter[status]=finished&sort=-end_at&per_page=10`);
    if (theirs) {
      const has = theirs.filter((m) => m.opponents.some((o) => o.type === 'Player' && o.opponent.id === one.id)).length;
      console.log(`  matches asked for by the player's number (${one.name}, ${one.id}): ${theirs.length} rows | with that player in them: ${has} | games: ${[...new Set(theirs.map((m) => m.videogame.name))].join(', ')} | opponent kinds: ${[...new Set(theirs.flatMap((m) => m.opponents.map((o) => o.type)))].join(', ')}`);
    }
    const own = await get(`/players/${one.id}/matches?filter[status]=finished&sort=-end_at&per_page=10`);
    if (own) console.log(`  through /players/{id}/matches: ${own.length} rows | with that player in them: ${own.filter((m) => m.opponents.some((o) => o.type === 'Player' && o.opponent.id === one.id)).length}`);
    const who = await get(`/players/${one.id}`);
    if (who) { console.log(`  the player: ${short({ name: who.name, nationality: who.nationality, role: who.role, team: who.current_team?.name ?? null, game: who.current_videogame?.name }, 300)}`); await save('page-player-starcraft.json', who); }
  }
}

head('8. A team player: do matches come back for the player\'s own number?');
const mine = await get(`/players/${PLAYERS[0][0]}/matches?filter[status]=finished&sort=-end_at&per_page=5`);
if (mine) console.log(`  /players/${PLAYERS[0][0]}/matches: ${mine.length} rows | ${mine.slice(0, 3).map((m) => `${m.id} ${names(m)}`).join(' | ')}`);

console.log(`\n${calls} calls made | ${used} of 1000 used this hour`);
