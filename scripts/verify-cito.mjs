// Cito CS2 data check (2026-12-11, plan in PROGRESS.md; Collin: "Yes, run it"). Before any money is spent or anything is
// built: does Cito (cs2-api.org) have the site's bigger CS2 matches, do its maps and winners agree with PandaScore's,
// and what does its live list hold?
// Run from the project root:
//   node --env-file-if-exists=.env.local scripts/verify-cito.mjs
// The site's matches come from the live site's own routes (no PandaScore key used here). CITO_API_KEY is read from the
// environment, sent to Cito only (in a header), and never printed or saved.
// Calls to Cito: about 5 (the free plan allows 500 a month); each answer prints the calls left.
// Cito's answers are saved to fixtures/cito/, which git ignores: its terms forbid passing its data on.
// Exit: 0 when everything was tried, 2 when no CS2 match was live in both (the live part not tried), 1 on a failure.

import { mkdir, writeFile } from 'node:fs/promises';

const SITE = 'https://scrim-gules.vercel.app';
const CITO = 'https://api.citoapi.com/api/v1';
const KEY = process.env.CITO_API_KEY;
if (!KEY) { console.log('CITO_API_KEY is not set in .env.local'); process.exit(1); }

const DAY = 86_400_000;
const head = (t) => console.log(`\n=== ${t} ===`);
const kb = (n) => `${Math.round(n / 1024)} KB`;
const hide = (s) => String(s).split(KEY).join('[key]');
const save = async (name, data) => {
  await mkdir(new URL('../fixtures/cito/', import.meta.url), { recursive: true });
  await writeFile(new URL(`../fixtures/cito/${name}.json`, import.meta.url), hide(JSON.stringify(data, null, 2)));
};

// Names compared as the Dota 2 pairing does (lib/opendota/normalize.ts): case, punctuation, and filler words dropped;
// one may contain the other.
const FILLER = new Set(['team', 'esports', 'esport', 'gaming', 'club']);
const core = (n) => (n ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !FILLER.has(w)).join('');
const same = (a, b) => { const x = core(a), y = core(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x)))); };
const isSide = (side, name) => [side.competitor.name, side.competitor.short].some((n) => same(n, name));
const names = (m) => m.sides.map((s) => s.competitor.name).join(' vs ');

let failed = false;
async function site(label, path) {
  try {
    const res = await fetch(SITE + path, { signal: AbortSignal.timeout(20_000) });
    console.log(`  ${label} -> ${res.status}`);
    return res.ok ? await res.json() : null;
  } catch (err) { console.log(`  ${label} -> failed (${err instanceof Error ? err.message : err})`); return null; }
}
let calls = 0;
async function cito(label, path, file) {
  calls++;
  const started = Date.now();
  try {
    const res = await fetch(CITO + path, { headers: { 'x-api-key': KEY }, signal: AbortSignal.timeout(30_000) });
    const text = await res.text();
    const left = res.headers.get('x-cito-credits-remaining') ?? res.headers.get('x-ratelimit-remaining') ?? '?';
    console.log(`  ${label} -> ${res.status} | ${kb(text.length)} | ${Date.now() - started} ms | calls left: ${left}`);
    if (!res.ok) {
      try { const e = JSON.parse(text).error; console.log(`    error: ${hide(e?.code)} ${hide(e?.message)}`); } catch { /* not JSON */ }
      failed = true;
      return null;
    }
    const json = JSON.parse(text);
    await save(file, json);
    return json;
  } catch (err) { console.log(`  ${label} -> failed (${err?.name ?? 'error'})`); failed = true; return null; }
}

// Pairs a site match with a Cito match: both teams by name (either order), starts within 3 hours of each other.
function pair(m, rows) {
  const [a, b] = m.sides;
  return rows.find((r) => Math.abs(Date.parse(r.startsAt ?? 0) - Date.parse(m.startsAt ?? 0)) <= 3 * 3600_000 &&
    ((isSide(a, r.team1Name) && isSide(b, r.team2Name)) || (isSide(b, r.team1Name) && isSide(a, r.team2Name))));
}

head('1. The bigger CS2 matches the site finished in the last two UTC days and today (PandaScore, through /api/matches)');
const today = Math.floor(Date.now() / DAY) * DAY;
const days = [today - 2 * DAY, today - DAY, today];
const ours = [];
for (const d of days) {
  const j = await site(`GET /api/matches ${new Date(d).toISOString().slice(0, 10)}`, `/api/matches?from=${new Date(d).toISOString()}&to=${new Date(d + DAY).toISOString()}`);
  if (!j) process.exit(1);
  ours.push(...(j.matches ?? []).filter((m) => /counter/i.test(m.game?.name ?? '') && m.status === 'finished' && ['s', 'a', 'b'].includes(m.tier) && m.sides?.length === 2 && !m.forfeit));
}
console.log(`  ${ours.length} finished bigger CS2 matches (tiers S, A, B; no forfeits)`);

head('2. Cito\'s CS2 matches over the same days (1 call)');
const from = new Date(days[0]).toISOString().slice(0, 10);
const to = new Date(today).toISOString().slice(0, 10);
const list = await cito(`GET /cs2/matches?from=${from}&to=${to}&limit=200`, `/cs2/matches?from=${from}&to=${to}&limit=200`, 'matches');
if (!list) process.exit(1);
const rows = list.data ?? [];
const byStatus = rows.reduce((o, r) => ({ ...o, [r.status]: (o[r.status] ?? 0) + 1 }), {});
console.log(`  ${rows.length} rows (total ${list.meta?.total ?? '?'}) | by status: ${JSON.stringify(byStatus)}`);
const pairs = [];
for (const m of ours) {
  const r = pair(m, rows);
  if (!r) { console.log(`  MISSING  ${names(m)} | ${m.event?.name ?? ''} | ${m.tier} | ${m.startsAt}`); continue; }
  const flip = isSide(m.sides[0], r.team2Name) && !isSide(m.sides[0], r.team1Name);
  const theirs = flip ? [r.team2Score, r.team1Score] : [r.team1Score, r.team2Score];
  const agree = theirs[0] === m.sides[0].score && theirs[1] === m.sides[1].score;
  pairs.push({ m, r, flip });
  console.log(`  found    ${names(m)} ${m.sides[0].score}-${m.sides[1].score} | Cito ${r.id} ${theirs[0]}-${theirs[1]} ${agree ? 'same score' : 'SCORE DIFFERS'} | veto ${r.vetoOrder?.length ?? 0} steps | ${r.event?.tier ?? '?'}-tier at Cito`);
}
console.log(`  Result: ${pairs.length} of ${ours.length} found at Cito, ${pairs.filter(({ m, r, flip }) => (flip ? [r.team2Score, r.team1Score] : [r.team1Score, r.team2Score]).every((s, i) => s === m.sides[i].score)).length} with the same series score.`);

head('3. Maps of two finished PGL Major matches (2 calls)');
const picked = [...pairs.filter((p) => /pgl major/i.test(p.m.event?.name ?? '')), ...pairs.filter((p) => !/pgl major/i.test(p.m.event?.name ?? '') && p.m.tier === 's')].slice(0, 2);
if (!picked.length) console.log('  NOT TESTED: no finished PGL Major (or other S-tier) match was found at Cito.');
for (const [i, { m, r }] of picked.entries()) {
  const j = await cito(`GET /cs2/matches/${r.id}/maps`, `/cs2/matches/${r.id}/maps`, `maps-${i + 1}`);
  if (!j) continue;
  const maps = (j.data ?? []).filter((x) => x.status === 'completed');
  const games = (m.games ?? []).filter((g) => g.status === 'finished');
  console.log(`  ${names(m)} | ${m.event?.name} | PandaScore ${games.length} games, Cito ${maps.length} maps played`);
  for (const x of maps) {
    const won = x.winnerTeamId === r.team1Id ? r.team1Name : x.winnerTeamId === r.team2Id ? r.team2Name : '?';
    const g = games.find((y) => y.number === x.mapNumber);
    const side = g && g.winner !== null ? m.sides[g.winner] : null;
    const ps = side?.competitor.name ?? '?';
    const ok = !!side && won !== '?' && isSide(side, won);
    const top = [...(x.playerStats ?? [])].sort((p, q) => (q.rating ?? 0) - (p.rating ?? 0))[0];
    console.log(`    map ${x.mapNumber} ${x.mapName} ${x.team1Score}-${x.team2Score} (halves ${JSON.stringify(x.team1Halves)} / ${JSON.stringify(x.team2Halves)}) won by ${won} | PandaScore game ${x.mapNumber}: ${ps} ${ok ? 'agrees' : 'DIFFERS'} | ${x.playerStats?.length ?? 0} player lines${top ? `, best ${top.playerName} ${top.kills}-${top.deaths} ADR ${top.adr} rating ${top.rating}` : ''}`);
  }
}

head('4. Live CS2 matches: the site\'s (PandaScore, through /api/live) against Cito\'s (1 or 2 calls)');
const liveSite = await site('GET /api/live on the live site', '/api/live');
const ourLive = (liveSite?.matches ?? []).filter((m) => /counter/i.test(m.game?.name ?? '') && m.status === 'live' && m.sides?.length === 2);
console.log(`  ${ourLive.length} CS2 matches live on the site: ${ourLive.map((m) => `${names(m)} (${m.tier})`).join(' | ') || 'none'}`);
const lj = await cito('GET /cs2/live', '/cs2/live', 'live');
const theirLive = lj?.data ?? [];
const age = (t) => (t ? `${Math.round((Date.now() - Date.parse(t)) / 1000)}s` : '?');
console.log(`  ${theirLive.length} live at Cito`);
for (const x of theirLive) {
  console.log(`    ${x.team1Name} vs ${x.team2Name} | ${x.eventName} | series ${x.score?.team1}-${x.score?.team2} | ${x.currentMap ?? '?'} ${x.currentMapScore?.team1 ?? '?'}-${x.currentMapScore?.team2 ?? '?'} round ${x.currentRound ?? '?'} | CT: ${x.ctTeam ?? '?'} | snapshot ${age(x.latestSnapshotAt)} old | live data ${x.liveDataAvailable}`);
}
const livePairs = ourLive.map((m) => ({ m, r: pair(m, theirLive.map((x) => ({ ...x, startsAt: x.startsAt ?? m.startsAt }))) })).filter((p) => p.r);
console.log(`  Result: ${livePairs.length} of ${ourLive.length} of the site's live CS2 matches found in Cito's live list.`);
const one = livePairs.sort((p, q) => 'sabcd'.indexOf(p.m.tier) - 'sabcd'.indexOf(q.m.tier))[0]?.r ?? theirLive[0];
if (one) {
  const s = await cito(`GET /cs2/live/${one.matchId ?? one.id}/state`, `/cs2/live/${one.matchId ?? one.id}/state`, 'live-state');
  const d = s?.data;
  if (d) {
    const ct = d.ctTeam === 'team1' ? d.teams?.team1Name : d.teams?.team2Name;
    console.log(`    ${d.teams?.team1Name} vs ${d.teams?.team2Name} | ${d.currentMap} ${d.score?.team1}-${d.score?.team2} | round ${d.currentRound} | CT: ${ct ?? '?'} | ${d.players?.length ?? 0} players | fields: ${Object.keys(d).join(', ')}`);
  }
}

console.log(`\nCalls to Cito: ${calls}.${failed ? ' At least one failed.' : ''}`);
process.exit(failed ? 1 : livePairs.length ? 0 : 2);
