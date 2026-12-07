// Phase 2 check: which server-side filters does the free PandaScore plan accept?
// Run from the project root:
//   node --env-file-if-exists=.env.local scripts/verify-filters.mjs
// Needs PANDASCORE_TOKEN in .env.local. The token is never printed or saved.

import { readFile, writeFile } from 'node:fs/promises';

const TOKEN = process.env.PANDASCORE_TOKEN;
const BASE = 'https://api.pandascore.co';
const FIX = new URL('../fixtures/pandascore/', import.meta.url);

if (!TOKEN) {
  console.error('No PANDASCORE_TOKEN found. Put it in .env.local (see .env.example) and rerun.');
  process.exit(1);
}

let calls = 0;
async function get(path) {
  calls++;
  const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' } });
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON body */ }
  const total = res.headers.get('x-total');
  const note = res.ok ? ` | ${Array.isArray(body) ? body.length : '?'} rows${total ? ` of ${total}` : ''}` : ` | ${body?.error ?? ''} ${body?.message ?? ''}`.trimEnd();
  console.log(`  GET ${path} -> ${res.status}${note}`);
  return { ok: res.ok, list: res.ok && Array.isArray(body) ? body : [], total: total ? Number(total) : null, remaining: res.headers.get('x-rate-limit-remaining') };
}
const head = (t) => console.log(`\n=== ${t} ===`);
const tally = (items, f) => { const t = {}; for (const i of items) { const k = f(i) ?? '(none)'; t[k] = (t[k] ?? 0) + 1; } return t; };

// One whole UTC day, today.
const day = new Date().toISOString().slice(0, 10);
const next = new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
const range = `${day}T00:00:00Z,${next}T00:00:00Z`;

head(`1. Date range on /matches (UTC day ${day})`);
const d1 = await get(`/matches?range[begin_at]=${range}&sort=begin_at&per_page=100`);
if (d1.ok) {
  const inside = d1.list.filter((m) => m.begin_at >= `${day}T00:00:00Z` && m.begin_at < `${next}T00:00:00Z`).length;
  console.log(`  inside the range: ${inside} of ${d1.list.length} | total for the day: ${d1.total}`);
  console.log('  by status:', tally(d1.list, (m) => m.status));
  console.log('  by tier  :', tally(d1.list, (m) => m.tournament?.tier));
  console.log('  first/last begin_at:', d1.list[0]?.begin_at, '/', d1.list.at(-1)?.begin_at);
  console.log('  rows with no begin_at:', d1.list.filter((m) => !m.begin_at).length);
  await writeFile(new URL('matches-day.json', FIX), JSON.stringify(d1.list, null, 2));
}
const d2 = await get(`/matches?range[scheduled_at]=${range}&sort=scheduled_at&per_page=100`);
if (d2.ok) console.log(`  by scheduled_at: ${d2.list.length} rows, total ${d2.total} | not started with no begin_at: ${d2.list.filter((m) => !m.begin_at).length}`);

head('2. Tier filters');
for (const q of ['filter[tier]=s,a,b', 'filter[tournament_tier]=s,a,b']) {
  const r = await get(`/matches?range[begin_at]=${range}&${q}&per_page=100`);
  if (r.ok) console.log(`  ${q} -> tiers returned:`, tally(r.list, (m) => m.tournament?.tier));
}
const tt = await get('/tournaments/running?filter[tier]=s,a,b&per_page=100');
if (tt.ok) console.log('  tournaments filter[tier] -> tiers returned:', tally(tt.list, (t) => t.tier));

head('3. Matches for one tournament, and for one team');
const sample = d1.list.find((m) => ['s', 'a'].includes(m.tournament?.tier) && m.opponents?.length === 2) ?? d1.list[0];
if (sample) {
  const tid = sample.tournament_id, team = sample.opponents?.[0]?.opponent;
  const a = await get(`/matches?filter[tournament_id]=${tid}&sort=begin_at&per_page=100`);
  if (a.ok) console.log(`  filter[tournament_id]=${tid}: all rows from that tournament: ${a.list.every((m) => m.tournament_id === tid)}`);
  if (team) {
    const b = await get(`/teams/${team.id}/matches?sort=-begin_at&per_page=10`);
    if (b.ok) {
      console.log(`  /teams/${team.id}/matches (${team.name}): every row includes the team: ${b.list.every((m) => m.opponents?.some((o) => o.opponent.id === team.id))}`);
      console.log('  statuses:', tally(b.list, (m) => m.status), '| newest:', b.list[0]?.begin_at, '| oldest:', b.list.at(-1)?.begin_at);
      await writeFile(new URL('team-matches.json', FIX), JSON.stringify(b.list, null, 2));
    }
    const c = await get(`/matches?filter[opponent_id]=${team.id}&sort=-begin_at&per_page=10`);
    if (c.ok) console.log(`  filter[opponent_id]: every row includes the team: ${c.list.every((m) => m.opponents?.some((o) => o.opponent.id === team.id))}`);
  }
}

head('4. Paging');
const p2 = await get(`/matches?range[begin_at]=${range}&sort=begin_at&per_page=100&page=2`);
if (p2.ok) console.log(`  page 2 rows: ${p2.list.length} | overlaps page 1: ${p2.list.some((m) => d1.list.some((x) => x.id === m.id))}`);

head('5. Events that are under way (series)');
const sr = await get('/series/running?per_page=100');
if (sr.ok) {
  const best = (s) => (s.tournaments ?? []).map((t) => t.tier).sort()[0];
  console.log(`  ${sr.list.length} running | with a stage in tier s, a or b: ${sr.list.filter((s) => 'sab'.includes(best(s) ?? 'z')).length}`);
  console.log(`  between stages right now: ${sr.list.filter((s) => !(s.tournaments ?? []).some((t) => t.begin_at <= new Date().toISOString() && new Date().toISOString() <= t.end_at)).length}`);
  await writeFile(new URL('series-running.json', FIX), JSON.stringify(sr.list, null, 2));
}

// Keep the existing samples honest: say how old they are.
const old = JSON.parse(await readFile(new URL('matches-running.json', FIX), 'utf8'));
console.log(`\nCalls made: ${calls} | rate limit remaining: ${sr.remaining} | older running sample has ${old.length} matches`);
