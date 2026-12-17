// 2026-12-16 check for the Events card (Ongoing, Upcoming, Finished):
// does PandaScore's past-series list come newest-ended first, and how far back do 100 rows reach?
// And how many of the biggest (tier s) events start in the next 14 days?
// Run from the project root:
//   node --env-file-if-exists=.env.local scripts/verify-events.mjs
// 2 PandaScore calls. Saves fixtures/pandascore/series-past.json. The token is never printed or saved.

import { writeFile } from 'node:fs/promises';

const TOKEN = process.env.PANDASCORE_TOKEN;
const BASE = 'https://api.pandascore.co';
const FIX = new URL('../fixtures/pandascore/', import.meta.url);

if (!TOKEN) {
  console.error('No PANDASCORE_TOKEN found. Put it in .env.local (see .env.example) and rerun.');
  process.exit(1);
}

async function get(path) {
  const res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' } });
  const body = await res.json().catch(() => null);
  console.log(`  GET ${path} -> ${res.status} | ${Array.isArray(body) ? body.length : '?'} rows | ${res.headers.get('x-rate-limit-used') ?? '?'} of 1000 used this hour`);
  if (!res.ok) throw new Error(`PandaScore answered ${res.status}`);
  return body;
}

const TIERS = 'sabcd';
const tierOf = (s) => s.tournaments.map((t) => t.tier).filter(Boolean).sort((a, b) => TIERS.indexOf(a) - TIERS.indexOf(b))[0] ?? null;
const now = Date.now();
const DAY = 86_400_000;
const days = (iso) => (iso ? ((Date.parse(iso) - now) / DAY).toFixed(1) : '?');

console.log('\n=== 1. Past series, newest ended first ===');
const past = await get('/series/past?sort=-end_at&per_page=100');
const ends = past.map((s) => s.end_at ?? '');
const sorted = ends.every((e, i) => i === 0 || !e || !ends[i - 1] || ends[i - 1] >= e);
console.log(`  sorted by end, newest first: ${sorted} | newest end ${ends[0]} | oldest end ${ends.at(-1)} (${days(ends.at(-1))} days) | with no end: ${ends.filter((e) => !e).length}`);
const recent = past.filter((s) => s.end_at && now - Date.parse(s.end_at) <= 3 * DAY);
console.log(`  ended in the last 3 days: ${recent.length} | of them tier s, a or b: ${recent.filter((s) => 'sab'.includes(tierOf(s) ?? 'x')).length}`);
for (const s of recent.filter((x) => 'sab'.includes(tierOf(x) ?? 'x'))) {
  console.log(`    ${tierOf(s)} | ${s.videogame.name} | ${s.league.name} ${s.full_name} | ended ${s.end_at} (${days(s.end_at)} days) | winner ${s.winner_type ?? '-'} ${s.winner_id ?? '-'}`);
}
await writeFile(new URL('series-past.json', FIX), JSON.stringify(past, null, 2));
console.log('  saved fixtures/pandascore/series-past.json');

console.log('\n=== 2. Upcoming series (the list search already asks for, not saved) ===');
const up = await get('/series/upcoming?sort=begin_at&per_page=100');
const soon = up.filter((s) => s.begin_at && Date.parse(s.begin_at) - now <= 14 * DAY);
console.log(`  starting in the next 14 days: ${soon.length} | tiers: ${JSON.stringify(soon.reduce((t, s) => ({ ...t, [tierOf(s)]: (t[tierOf(s)] ?? 0) + 1 }), {}))} | latest start in the list: ${up.at(-1)?.begin_at}`);
for (const s of soon.filter((x) => 'sa'.includes(tierOf(x) ?? 'x'))) {
  console.log(`    ${tierOf(s)} | ${s.videogame.name} | ${s.league.name} ${s.full_name} | starts ${s.begin_at} (in ${days(s.begin_at)} days)`);
}
