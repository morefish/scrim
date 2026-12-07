// Phase 4 check: how does search work on the free PandaScore plan, and can we ask for several teams' matches at once?
// Run from the project root:
//   node --env-file-if-exists=.env.local scripts/verify-search.mjs
// Needs PANDASCORE_TOKEN in .env.local. The token is never printed or saved. Makes 12 API calls.

import { writeFile } from 'node:fs/promises';

const TOKEN = process.env.PANDASCORE_TOKEN;
const BASE = 'https://api.pandascore.co';
const FIX = new URL('../fixtures/pandascore/', import.meta.url);

if (!TOKEN) {
  console.error('No PANDASCORE_TOKEN found. Put it in .env.local (see .env.example) and rerun.');
  process.exit(1);
}

let calls = 0;
let remaining = '?';
async function get(path) {
  calls++;
  const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' } });
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON body */ }
  remaining = res.headers.get('x-rate-limit-remaining') ?? remaining;
  const total = res.headers.get('x-total');
  const note = res.ok ? ` | ${Array.isArray(body) ? body.length : '?'} rows${total ? ` of ${total}` : ''}` : ` | ${body?.error ?? ''} ${body?.message ?? ''}`.trimEnd();
  console.log(`  GET ${path} -> ${res.status}${note}`);
  return res.ok && Array.isArray(body) ? body : [];
}
const head = (t) => console.log(`\n=== ${t} ===`);
const save = (name, data) => writeFile(new URL(name, FIX), JSON.stringify(data, null, 2));
const team = (t) => `    ${String(t.id).padEnd(7)} ${t.name} [${t.acronym ?? '-'}] | ${t.current_videogame?.name ?? '?'} | players ${t.players?.length ?? '?'} | logo ${t.image_url ? 'yes' : 'no'} | changed ${t.modified_at?.slice(0, 10)}`;
const player = (p) => `    ${String(p.id).padEnd(7)} ${p.name} (${[p.first_name, p.last_name].filter(Boolean).join(' ') || '-'}) | ${p.current_videogame?.name ?? '?'} | team ${p.current_team?.name ?? '-'} | active ${p.active} | photo ${p.image_url ? 'yes' : 'no'}`;

head('1. Teams by name');
const natus = await get('/teams?search[name]=natus&per_page=10');
natus.forEach((t) => console.log(team(t)));
const navi = await get('/teams?search[name]=navi&per_page=10');
navi.forEach((t) => console.log(team(t)));
const acro = await get('/teams?search[acronym]=navi&per_page=10');
acro.forEach((t) => console.log(team(t)));
const spirit = await get('/teams?search[name]=spirit&per_page=25');
spirit.forEach((t) => console.log(team(t)));
await save('search-teams.json', spirit);
console.log('  team keys:', Object.keys(spirit[0] ?? {}).join(', '));

head('2. Teams by name, one game only');
const dota = await get('/dota2/teams?search[name]=spirit&per_page=10');
dota.forEach((t) => console.log(team(t)));

head('3. Players by handle');
const s1 = await get('/players?search[name]=s1mple&per_page=10');
s1.forEach((p) => console.log(player(p)));
const yat = await get('/players?search[name]=yator&per_page=10');
yat.forEach((p) => console.log(player(p)));
await save('search-players.json', [...s1, ...yat]);
console.log('  player keys:', Object.keys(s1[0] ?? {}).join(', '));

head('4. Events by name');
const leagues = await get('/leagues?search[name]=dreamleague&per_page=5');
for (const l of leagues) console.log(`    league ${l.id} ${l.name} | ${l.videogame?.name} | series listed: ${l.series?.length ?? 0} | newest: ${(l.series ?? []).map((s) => `${s.full_name} (${s.begin_at?.slice(0, 10)})`).slice(-3).join(', ')}`);
await save('search-leagues.json', leagues);
const series = await get('/series?search[name]=singapore&sort=-begin_at&per_page=5');
for (const s of series) console.log(`    serie ${s.id} ${s.league?.name} ${s.full_name} | ${s.videogame?.name} | ${s.begin_at?.slice(0, 10)} -> ${s.end_at?.slice(0, 10)}`);

head('5. Next and last matches for several teams in one call');
const a = natus.find((t) => t.name === 'Natus Vincere' && t.current_videogame?.name === 'Counter-Strike') ?? natus[0];
const b = spirit.find((t) => t.name === 'Team Spirit' && t.current_videogame?.name === 'Dota 2') ?? spirit[0];
if (a && b) {
  const ids = `${a.id},${b.id}`;
  console.log(`  teams: ${a.name} (${a.id}, ${a.current_videogame?.name}) and ${b.name} (${b.id}, ${b.current_videogame?.name})`);
  const row = (m) => `    ${m.begin_at?.slice(0, 16) ?? m.scheduled_at?.slice(0, 16)} | ${m.status} | ${m.videogame.name} | ${m.opponents.map((o) => o.opponent.name).join(' vs ') || '(teams not set)'} | ${m.league.name}`;
  const next = await get(`/matches/upcoming?filter[opponent_id]=${ids}&sort=begin_at&per_page=20`);
  next.forEach((m) => console.log(row(m)));
  const involved = (list) => list.every((m) => m.opponents.some((o) => o.opponent.id === a.id || o.opponent.id === b.id));
  console.log(`  every row includes one of the two teams: ${involved(next)} | rows for ${a.name}: ${next.filter((m) => m.opponents.some((o) => o.opponent.id === a.id)).length} | rows for ${b.name}: ${next.filter((m) => m.opponents.some((o) => o.opponent.id === b.id)).length}`);
  const last = await get(`/matches/past?filter[opponent_id]=${ids}&sort=-begin_at&per_page=20`);
  last.slice(0, 8).forEach((m) => console.log(row(m)));
  console.log(`  every row includes one of the two teams: ${involved(last)} | rows for ${a.name}: ${last.filter((m) => m.opponents.some((o) => o.opponent.id === a.id)).length} | rows for ${b.name}: ${last.filter((m) => m.opponents.some((o) => o.opponent.id === b.id)).length}`);
  await save('teams-upcoming.json', next);
  await save('teams-past.json', last);
  const running = await get(`/matches/running?filter[opponent_id]=${ids}&per_page=20`);
  console.log(`  running right now for the two: ${running.length}`);
}

console.log(`\nCalls made: ${calls} | rate limit remaining: ${remaining}`);
