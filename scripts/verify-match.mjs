// Phase 5 check: what does the free PandaScore plan give for one match page, and which stream players can be shown inside our page?
// Run from the project root:
//   node --env-file-if-exists=.env.local scripts/verify-match.mjs
// Needs PANDASCORE_TOKEN in .env.local. The token is never printed or saved. Makes 5 PandaScore calls,
// and one request each to the Twitch, YouTube, and Kick players (public addresses, nothing about us is sent).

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
const tierRank = (m) => ['s', 'a', 'b', 'c', 'd'].indexOf(m.tournament?.tier ?? 'd');
const names = (m) => m.opponents.map((o) => o.opponent.name).join(' vs ') || 'teams to be decided';

head('1. Pick a live match: the biggest one with two teams and a stream');
const running = (await get('/matches/running?per_page=100')) ?? [];
const pick = running
  .filter((m) => m.opponents.length === 2 && m.streams_list.length)
  .sort((a, b) => tierRank(a) - tierRank(b) || b.streams_list.length - a.streams_list.length)[0];
if (!pick) { console.log('  Nothing live with two teams and a stream right now. Rerun later.'); process.exit(0); }
console.log(`  ${pick.id}: ${names(pick)} | ${pick.videogame.name} | ${pick.league.name} ${pick.serie.full_name} | stage ${pick.tournament.name} (${pick.tournament.id}) | ${pick.tournament.tier}-tier | ${pick.streams_list.length} streams`);

head('2. One match by its number');
const one = await get(`/matches/${pick.id}`);
if (one) {
  const listKeys = Object.keys(pick).sort(), oneKeys = Object.keys(one).sort();
  console.log(`  fields only in the single match: ${oneKeys.filter((k) => !listKeys.includes(k)).join(', ') || 'none'}`);
  console.log(`  fields only in the list row: ${listKeys.filter((k) => !oneKeys.includes(k)).join(', ') || 'none'}`);
  console.log(`  status ${one.status} | results ${JSON.stringify(one.results)} | games ${one.games.map((g) => `${g.position}:${g.status}`).join(' ')}`);
  console.log(`  opponent fields: ${Object.keys(one.opponents[0].opponent).join(', ')}`);
  await save('match.json', one);
}

head('3. The stage ("tournament") by its number: lineups');
const stage = await get(`/tournaments/${pick.tournament.id}`);
if (stage) {
  console.log(`  fields: ${Object.keys(stage).join(', ')}`);
  console.log(`  teams ${stage.teams?.length ?? 'missing'} | lineups (expected_roster) ${stage.expected_roster?.length ?? 'missing'} | matches inside ${stage.matches?.length ?? 'missing'}`);
  for (const o of pick.opponents) {
    const r = stage.expected_roster?.find((x) => x.team.id === o.opponent.id);
    console.log(`  ${o.opponent.name}: ${r ? `${r.players.length} players: ${r.players.map((p) => `${p.name}${p.role ? ` (${p.role})` : ''}`).join(', ')}` : 'no lineup listed'}`);
  }
  console.log(`  a match inside the stage has teams and scores: ${stage.matches?.[0] && 'opponents' in stage.matches[0] && 'results' in stage.matches[0] ? 'yes' : 'no'}`);
  await save('tournament.json', stage);
}

head('4. Every match of that stage, with teams and scores');
const siblings = (await get(`/matches?filter[tournament_id]=${pick.tournament.id}&sort=begin_at&per_page=100`)) ?? [];
const by = {};
for (const m of siblings) by[m.status] = (by[m.status] ?? 0) + 1;
console.log(`  by status: ${JSON.stringify(by)} | with both teams known: ${siblings.filter((m) => m.opponents.length === 2).length}`);
await save('tournament-matches.json', siblings);

head('5. Past meetings of the two teams');
const [a, b] = pick.opponents.map((o) => o.opponent.id);
const past = (await get(`/matches/past?filter[opponent_id]=${a},${b}&filter[status]=finished&sort=-end_at&per_page=100`)) ?? [];
const meetings = past.filter((m) => [a, b].every((id) => m.opponents.some((o) => o.opponent.id === id)));
console.log(`  ${past.length} past matches of either team, back to ${past.at(-1)?.end_at?.slice(0, 10) ?? '?'} | meetings of both: ${meetings.length}`);
for (const m of meetings.slice(0, 5)) console.log(`    ${m.end_at?.slice(0, 10)} | ${m.league.name} ${m.serie.full_name} | ${m.opponents.map((o) => `${o.opponent.name} ${m.results.find((r) => r.team_id === o.opponent.id)?.score ?? '?'}`).join(' – ')}`);
await save('meetings.json', past.slice(0, 100));

head('6. Can each stream player be shown inside another site?');
// A player refuses to be framed with an "x-frame-options" header, or with a "frame-ancestors" rule that leaves us out.
const streams = [...running, ...siblings].flatMap((m) => m.streams_list).filter((s) => s.embed_url);
const sample = (host) => streams.find((s) => s.embed_url.includes(host))?.embed_url ?? null;
const players = [
  ['Twitch, with parent=localhost', sample('player.twitch.tv') ? `${sample('player.twitch.tv')}&parent=localhost` : null],
  ['Twitch, with no parent', sample('player.twitch.tv')],
  ['YouTube', sample('youtube.com/embed')],
  ['Kick', sample('player.kick.com')],
];
for (const [label, address] of players) {
  if (!address) { console.log(`  ${label}: no example in today's data`); continue; }
  try {
    const res = await fetch(address, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'text/html' }, signal: AbortSignal.timeout(15_000) });
    const ancestors = (res.headers.get('content-security-policy') ?? '').split(';').map((p) => p.trim()).find((p) => p.startsWith('frame-ancestors')) ?? 'none';
    console.log(`  ${label}: ${address}\n    -> ${res.status} | x-frame-options: ${res.headers.get('x-frame-options') ?? 'none'} | ${ancestors.slice(0, 200)}`);
  } catch (err) {
    console.log(`  ${label}: ${address}\n    -> request failed (${err instanceof Error ? err.message : err})`);
  }
}

console.log(`\n${calls} PandaScore calls made | ${used} of 1000 used this hour`);
