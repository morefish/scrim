// Phase 0 data spike. Answers R1-R7 in docs/BRIEF.md with real PandaScore responses.
// Run from the project root:
//   node --env-file-if-exists=.env.local scripts/spike-pandascore.mjs
// Needs PANDASCORE_TOKEN in .env.local. The token is never printed or saved.

import { mkdir, writeFile } from 'node:fs/promises';

const TOKEN = process.env.PANDASCORE_TOKEN;
const BASE = 'https://api.pandascore.co';
const OUT = new URL('../fixtures/pandascore/', import.meta.url);

if (!TOKEN) {
  console.error('No PANDASCORE_TOKEN found. Put it in .env.local (see .env.example) and rerun.');
  process.exit(1);
}

let calls = 0;
let rateHeaders = {};

async function get(path) {
  calls++;
  const res = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' },
  });
  for (const [k, v] of res.headers) if (k.toLowerCase().includes('rate-limit')) rateHeaders[k] = v;
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON body */ }
  const note = res.ok ? '' : ` (${body?.error ?? ''} ${body?.message ?? ''})`.trimEnd();
  console.log(`  GET ${path} -> ${res.status}${note}`);
  return { ok: res.ok, status: res.status, body };
}

async function save(name, data) {
  await writeFile(new URL(name, OUT), JSON.stringify(data, null, 2));
}

const list = (r) => (r.ok && Array.isArray(r.body) ? r.body : []);
const tally = (items, keyFn) => {
  const t = {};
  for (const i of items) { const k = keyFn(i) ?? '(none)'; t[k] = (t[k] ?? 0) + 1; }
  return t;
};
const head = (title) => console.log(`\n=== ${title} ===`);

await mkdir(OUT, { recursive: true });

head('Videogames covered');
const games = await get('/videogames');
await save('videogames.json', games.body);
console.log(' ', list(games).map((g) => `${g.name} [${g.slug}]`).join(', ') || 'none returned');

head('R3 + R6: matches by game (generic endpoints)');
const running = await get('/matches/running?per_page=100');
const upcoming = await get('/matches/upcoming?per_page=100');
const past = await get('/matches/past?per_page=100');
await save('matches-running.json', running.body);
await save('matches-upcoming.json', upcoming.body);
await save('matches-past.json', past.body);
console.log('  running :', tally(list(running), (m) => m.videogame?.name));
console.log('  upcoming:', tally(list(upcoming), (m) => m.videogame?.name));
console.log('  past    :', tally(list(past), (m) => m.videogame?.name));

head('R3: big-four game endpoints');
for (const slug of ['lol', 'csgo', 'dota2', 'valorant']) {
  const r = await get(`/${slug}/matches/upcoming?per_page=1`);
  console.log(`    ${slug}: ${r.ok ? `${list(r).length} match returned` : 'NOT AVAILABLE'}`);
}

head('R1: series score while running');
const live = list(running);
console.log(`  running matches right now: ${live.length}`);
if (live.length === 0) console.log('  None live. Rerun during a live match to settle R1.');
for (const m of live.slice(0, 10)) {
  const score = (m.results ?? []).map((r) => r.score).join('-');
  const gameStates = (m.games ?? []).map((g) => g.status).join(',');
  console.log(`    [${m.videogame?.name}] ${m.name} | bo${m.number_of_games} | results ${score || 'n/a'} | games ${gameStates || 'n/a'}`);
}
const liveWithScore = live.filter((m) => (m.results ?? []).some((r) => r.score > 0)).length;
console.log(`  running matches with a non-zero series score: ${liveWithScore} of ${live.length}`);

head('R6: final results on past matches');
for (const m of list(past).slice(0, 5)) {
  const score = (m.results ?? []).map((r) => r.score).join('-');
  console.log(`    [${m.videogame?.name}] ${m.name} | status ${m.status} | results ${score || 'n/a'} | winner_id ${m.winner_id ?? 'null'}`);
}

head('R2: streams');
const withStreams = [...live, ...list(upcoming)].filter((m) => (m.streams_list ?? []).length > 0);
console.log(`  matches (running + upcoming) with streams_list entries: ${withStreams.length} of ${live.length + list(upcoming).length}`);
if (withStreams[0]) console.log('  example entry:', withStreams[0].streams_list[0]);

head('Match field inventory');
const anyMatch = live[0] ?? list(upcoming)[0] ?? list(past)[0];
console.log(' ', anyMatch ? Object.keys(anyMatch).join(', ') : 'no match available');

head('R4: team and player fields');
const teamId = [...live, ...list(upcoming), ...list(past)]
  .flatMap((m) => m.opponents ?? [])
  .find((o) => o.type === 'Team')?.opponent?.id;
if (teamId) {
  const team = await get(`/teams/${teamId}`);
  await save('team.json', team.body);
  if (team.ok) {
    console.log('  team fields:', Object.keys(team.body).join(', '));
    const playerId = team.body.players?.[0]?.id;
    console.log(`  roster size: ${team.body.players?.length ?? 0}`);
    if (playerId) {
      const player = await get(`/players/${playerId}`);
      await save('player.json', player.body);
      if (player.ok) {
        for (const [k, v] of Object.entries(player.body)) {
          const shown = v === null ? 'null' : typeof v === 'object' ? '(object)' : String(v);
          console.log(`    ${k}: ${shown}`);
        }
      }
    }
  }
} else {
  console.log('  no team found in any match list');
}

head('R5: tournament tier, brackets, standings');
const tournaments = await get('/tournaments/running?per_page=100');
await save('tournaments-running.json', tournaments.body);
const ts = list(tournaments);
console.log(`  running tournaments: ${ts.length}`);
if (ts[0]) console.log('  tournament fields:', Object.keys(ts[0]).join(', '));
console.log('  tier tally:', tally(ts, (t) => t.tier));
const withBracket = ts.find((t) => t.has_bracket) ?? ts[0];
if (withBracket) {
  console.log(`  using tournament ${withBracket.id} (${withBracket.league?.name} ${withBracket.name}), has_bracket=${withBracket.has_bracket}`);
  const brackets = await get(`/tournaments/${withBracket.id}/brackets`);
  const standings = await get(`/tournaments/${withBracket.id}/standings`);
  await save('tournament-brackets.json', brackets.body);
  await save('tournament-standings.json', standings.body);
  console.log(`  bracket matches: ${list(brackets).length} | standings rows: ${list(standings).length}`);
}

head('R7: rate limit');
console.log('  headers:', rateHeaders);
console.log(`  calls made by this run: ${calls}`);
console.log('\nSamples saved to fixtures/pandascore/');
