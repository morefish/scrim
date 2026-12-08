// One-off check of GET /api/match/<number>/details on the built site (Phase 7b, step 3).
// Run from the project root after "npm run build":
//   node --env-file-if-exists=.env.local scripts/check-details-route.mjs
// Starts the site on port 3210, asks the route four things, prints the server's call lines, and stops the site.

import { spawn } from 'node:child_process';

const SITE = 'http://127.0.0.1:3210';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3210'], { stdio: ['ignore', 'pipe', 'pipe'] });
for (const s of [server.stdout, server.stderr]) s.on('data', (b) => log.push(...String(b).split(/\r?\n/).filter(Boolean)));

const calls = (from) => log.slice(from).filter((l) => l.includes('[opendota]') || l.includes('[pandascore]')).map((l) => `      ${l.slice(0, 150)}`);
async function ask(label, path) {
  const from = log.length;
  const started = Date.now();
  const res = await fetch(SITE + path);
  const body = await res.json().catch(() => null);
  await wait(300);
  console.log(`\n${label}\n  GET ${path} -> ${res.status} in ${Date.now() - started} ms`);
  const made = calls(from);
  console.log(made.length ? `    calls made:\n${made.join('\n')}` : '    calls made: none');
  return { status: res.status, body };
}

let bad = false;
try {
  for (let i = 0; i < 80 && !log.some((l) => l.includes('Ready')); i++) await wait(250);
  if (!log.some((l) => l.includes('Ready'))) throw new Error(`the site did not start: ${log.slice(-5).join(' | ')}`);

  const one = await ask('1. A finished Dota 2 match: GamerLegion vs Team Nemesis, DreamLeague Season 30, three games', '/api/match/1847928/details');
  if (one.status !== 200 || !one.body?.games?.length) bad = true;
  for (const g of one.body?.games ?? []) {
    console.log(`    game ${g.number}: OpenDota ${g.sourceId} | side ${g.radiant} played Radiant | kills ${g.kills.join('-')} | ${g.minutes} min | draft ${g.draft.length} (${g.draft.filter((s) => s.pick).length} picks)`);
    console.log(`      side 0: ${g.players[0].map((p) => `${p.name} (${p.hero.name})`).join(', ')}`);
    console.log(`      side 1: ${g.players[1].map((p) => `${p.name} (${p.hero.name})`).join(', ')}`);
  }
  console.log(`    answer size: ${JSON.stringify(one.body).length} bytes`);

  const again = await ask('2. The same match again: everything should come from memory', '/api/match/1847928/details');
  if (calls(log.length).length) bad = true;
  if (JSON.stringify(again.body?.games) !== JSON.stringify(one.body?.games)) { bad = true; console.log('    DIFFERENT ANSWER'); }

  // A finished match of another game, from the site's own list of today.
  const from = new Date(); from.setUTCHours(0, 0, 0, 0); const to = new Date(from.getTime() + 86_400_000);
  const day = await (await fetch(`${SITE}/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`)).json();
  const other = (day.matches ?? []).find((m) => m.status === 'finished' && m.game.slug !== 'dota-2' && m.games.some((g) => g.status === 'finished'));
  if (other) {
    const cs = await ask(`3. A finished ${other.game.name} match: ${other.sides.map((s) => s.competitor.name).join(' vs ')}`, `/api/match/${other.id}/details`);
    console.log(`    games: ${JSON.stringify(cs.body?.games)}`);
    if (cs.status !== 200 || cs.body?.games?.length) bad = true;
  } else console.log('\n3. NOT TESTED: no finished match of another game today');

  const word = await ask('4. A match asked for by something that is not a number', '/api/match/abc/details');
  console.log(`    ${JSON.stringify(word.body)}`);
  if (word.status !== 400) bad = true;
  const none = await ask('5. A number no match has', '/api/match/999999999/details');
  console.log(`    ${JSON.stringify(none.body)}`);
  if (none.status !== 404) bad = true;
} catch (e) {
  bad = true;
  console.log(`FAILED: ${e.message}`);
} finally {
  server.kill();
  await wait(600);
}
const errors = log.filter((l) => /error|⨯/i.test(l) && !l.includes('[details') && !l.includes('[api/match'));
console.log(`\nserver errors: ${errors.length ? errors.join(' | ') : 'none'}`);
console.log(`\n${bad ? 'FAILED' : 'passed'}`);
process.exit(bad ? 1 : 0);
