// Phase 7b check: can a finished PandaScore Dota 2 game be paired with its OpenDota match, and what does OpenDota give for it?
// Run from the project root:
//   node --env-file-if-exists=.env.local scripts/verify-details.mjs
// Needs PANDASCORE_TOKEN in .env.local. The token is never printed or saved, and it is sent to PandaScore only.
// Makes 2 PandaScore calls, about 25 OpenDota calls (no key, one a second), and 2 requests for a hero picture to Valve's
// image host. Nothing about us is sent to either. Rewrites fixtures/opendota/*.json and fixtures/pandascore/dota2-past.json.

import { mkdir, writeFile } from 'node:fs/promises';

const TOKEN = process.env.PANDASCORE_TOKEN;
const PS = 'https://api.pandascore.co';
const OD = 'https://api.opendota.com/api';
const FIX_OD = new URL('../fixtures/opendota/', import.meta.url);
const FIX_PS = new URL('../fixtures/pandascore/', import.meta.url);
const WANTED = 10; // games to pair
const PAGES = 8; // most pages of OpenDota's pro match list to read (100 matches a page)

if (!TOKEN) {
  console.error('No PANDASCORE_TOKEN found. Put it in .env.local (see .env.example) and rerun.');
  process.exit(1);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const head = (t) => console.log(`\n=== ${t} ===`);
const kb = (n) => `${Math.round(n / 1024)} KB`;
const mins = (s) => `${Math.round(s / 60)} min`;
const at = (unix) => new Date(unix * 1000).toISOString().slice(0, 16).replace('T', ' ');

let psCalls = 0, psUsed = '?';
async function ps(path) {
  psCalls++;
  const res = await fetch(PS + path, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' } });
  let body = null;
  try { body = await res.json(); } catch { /* non-JSON body */ }
  psUsed = res.headers.get('x-rate-limit-used') ?? psUsed;
  console.log(`  PandaScore GET ${path} -> ${res.status}${res.ok ? ` | ${Array.isArray(body) ? `${body.length} rows` : 'one object'}` : ` | ${body?.error ?? ''} ${body?.message ?? ''}`.trimEnd()}`);
  return res.ok ? body : null;
}

let odCalls = 0;
const limits = {};
async function od(path) {
  if (odCalls) await wait(1100);
  odCalls++;
  const started = Date.now();
  let res, text = '';
  try {
    res = await fetch(OD + path, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(40_000) });
    text = await res.text();
  } catch (err) {
    console.log(`  OpenDota GET ${path.slice(0, 110)} -> request failed (${err instanceof Error ? err.message : err})`);
    return null;
  }
  for (const [k, v] of res.headers) if (k.startsWith('x-rate-limit')) limits[k] = v;
  let body = null;
  try { body = JSON.parse(text); } catch { /* non-JSON body */ }
  console.log(`  OpenDota GET ${path.slice(0, 110)} -> ${res.status} | ${kb(text.length)} | ${Date.now() - started} ms${res.ok ? '' : ` | ${text.slice(0, 160)}`}`);
  return res.ok ? { body, size: text.length } : null;
}
const save = async (folder, name, data) => { await mkdir(folder, { recursive: true }); await writeFile(new URL(name, folder), JSON.stringify(data, null, 2)); };

// Two team names are "the same" when they match once case, punctuation, and filler words are dropped.
const plain = (s) => (s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
const core = (s) => plain(s).split(' ').filter((w) => !['team', 'esports', 'esport', 'gaming', 'club'].includes(w)).join('');
const same = (a, b) => { const x = core(a), y = core(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x)))); };
const sideNames = (o) => [o.opponent.name, o.opponent.acronym].filter(Boolean);
const matchesSide = (o, name) => sideNames(o).some((n) => same(n, name));

head('1. PandaScore: finished Dota 2 games to pair');
// A range on the end time: sorted newest first with no range, PandaScore puts matches with no end time first (old stale rows).
const since = new Date(Date.now() - 3 * 86400_000).toISOString().slice(0, 19) + 'Z';
const until = new Date().toISOString().slice(0, 19) + 'Z';
const past = (await ps(`/dota2/matches/past?range[end_at]=${since},${until}&sort=-end_at&per_page=50`)) ?? [];
const running = (await ps('/dota2/matches/running?per_page=50')) ?? [];
if (!past.length) { console.log('  No finished Dota 2 matches came back. Nothing to pair.'); process.exit(1); }
const tierRank = (m) => ['s', 'a', 'b', 'c', 'd'].indexOf(m.tournament?.tier ?? 'd');
const playable = (m) => m.opponents.length === 2 && m.opponents.every((o) => o.type === 'Team');
const played = (m) => m.games.filter((g) => g.status === 'finished' && !g.forfeit && g.begin_at && g.winner?.id);
const picked = [];
const take = (m, games, fresh) => { for (const g of games) if (picked.length < WANTED && !picked.some((p) => p.game.id === g.id)) picked.push({ m, game: g, fresh }); };
// The freshest first: finished games of series that are still being played.
for (const m of running.filter(playable)) take(m, played(m).slice(-1), true);
// Then the latest finished series: bigger events first, with two smaller ones kept for the end.
const big = past.filter((m) => playable(m) && tierRank(m) <= 1 && played(m).length);
const small = past.filter((m) => playable(m) && tierRank(m) >= 2 && played(m).length);
const firstAndLast = (m) => { const g = played(m); return g.length > 1 ? [g[0], g.at(-1)] : g; };
for (const m of small.slice(0, 2)) take(m, played(m).slice(0, 1), false);
for (const m of big) take(m, firstAndLast(m), false);
for (const m of small.slice(2)) take(m, firstAndLast(m), false);
const now = Date.now();
for (const p of picked) {
  const ended = p.game.end_at ? `ended ${mins((now - Date.parse(p.game.end_at)) / 1000)} ago` : 'no end time';
  console.log(`  game ${p.game.id} (match ${p.m.id}, game ${p.game.position}${p.fresh ? ', series still live' : ''}): ${p.m.opponents.map((o) => `${o.opponent.name} [${o.opponent.acronym ?? '-'}]`).join(' vs ')} | ${p.m.league.name} ${p.m.serie.full_name} | ${p.m.tournament.tier}-tier | began ${p.game.begin_at.slice(0, 16).replace('T', ' ')} | ${ended} | length ${mins(p.game.length ?? 0)}`);
}
console.log(`  a game's own fields: ${Object.keys(picked[0].game).join(', ')}`);
await save(FIX_PS, 'dota2-past.json', [...new Map(picked.map((p) => [p.m.id, p.m])).values()]);

head('2. OpenDota: the list of pro matches, newest first');
const oldestWanted = Math.min(...picked.map((p) => Date.parse(p.game.begin_at) / 1000)) - 3600;
const pro = [];
for (let page = 0; page < PAGES; page++) {
  const got = await od(`/proMatches${pro.length ? `?less_than_match_id=${pro.at(-1).match_id}` : ''}`);
  if (!got?.body?.length) break;
  pro.push(...got.body);
  if (page === 0) console.log(`  a row's fields: ${Object.keys(got.body[0]).join(', ')}`);
  if (pro.at(-1).start_time < oldestWanted) break;
}
if (!pro.length) { console.log('  OpenDota gave no pro matches. Nothing to pair with.'); process.exit(1); }
console.log(`  ${pro.length} pro matches read, from ${at(pro.at(-1).start_time)} to ${at(pro[0].start_time)} UTC | the oldest game wanted began ${at(oldestWanted + 3600)}${pro.at(-1).start_time > oldestWanted ? ' | THE LIST DOES NOT REACH BACK FAR ENOUGH' : ''}`);
const perDay = Math.round(pro.length / Math.max(1, (pro[0].start_time - pro.at(-1).start_time) / 86400));
console.log(`  about ${perDay} pro matches a day, so one page of 100 covers about ${Math.round(2400 / Math.max(1, perDay))} hours`);
await save(FIX_OD, 'pro-matches.json', pro);

head('3. Pairing: by start time and team names');
// For a PandaScore game: OpenDota's matches that began within 30 minutes of it, best name match first.
const findPair = (m, game) => {
  const began = Date.parse(game.begin_at) / 1000;
  const [a, b] = m.opponents;
  const near = pro
    .map((r) => {
      const straight = Number(matchesSide(a, r.radiant_name)) + Number(matchesSide(b, r.dire_name));
      const crossed = Number(matchesSide(b, r.radiant_name)) + Number(matchesSide(a, r.dire_name));
      return { r, names: Math.max(straight, crossed), off: r.start_time - began };
    })
    .filter((c) => Math.abs(c.off) <= 1800)
    .sort((x, y) => y.names - x.names || Math.abs(x.off) - Math.abs(y.off));
  return { near, best: near[0] && near[0].names >= 1 ? near[0] : null };
};
for (const p of picked) {
  const [a, b] = p.m.opponents;
  const { near } = findPair(p.m, p.game);
  const best = near[0];
  p.pair = findPair(p.m, p.game).best;
  const others = near.filter((c) => c !== best);
  console.log(`  game ${p.game.id} ${a.opponent.name} vs ${b.opponent.name}: ${near.length} OpenDota matches began within 30 min`);
  if (best) console.log(`    best: ${best.r.match_id} "${best.r.radiant_name}" vs "${best.r.dire_name}" | ${best.r.league_name} | names matched ${best.names} of 2 | OpenDota began ${best.off >= 0 ? '+' : ''}${best.off} s from PandaScore's time | series ${best.r.series_id}`);
  if (others.length) console.log(`    others: ${others.slice(0, 4).map((c) => `"${c.r.radiant_name}" vs "${c.r.dire_name}" (${c.names} of 2, ${c.off >= 0 ? '+' : ''}${c.off} s)`).join(' | ')}`);
  if (!p.pair) console.log('    NOT PAIRED');
}
const paired = picked.filter((p) => p.pair);
console.log(`  paired ${paired.length} of ${picked.length} | both names matched: ${paired.filter((p) => p.pair.names === 2).length} | one name: ${paired.filter((p) => p.pair.names === 1).length}`);
if (paired.length) console.log(`  OpenDota's start against PandaScore's, in seconds: ${paired.map((p) => p.pair.off).sort((x, y) => x - y).join(', ')}`);
// Games of one series: does OpenDota's series number collect the same games as the PandaScore match?
for (const m of new Set(paired.map((p) => p.m))) {
  const one = paired.find((p) => p.m === m);
  const inSeries = pro.filter((r) => r.series_id && r.series_id === one.pair.r.series_id);
  console.log(`  match ${m.id} (${played(m).length} games played): OpenDota series ${one.pair.r.series_id} holds ${inSeries.length} matches in the list read`);
}

head('3b. Which PandaScore matches does OpenDota list? Every finished match of the last 3 days, by tier');
// No new call: the PandaScore list and OpenDota's list are already read. One game per match is enough to tell.
const oldestRead = pro.at(-1).start_time;
const byTier = {};
for (const m of past.filter((x) => playable(x) && played(x).length)) {
  const g = played(m)[0];
  if (Date.parse(g.begin_at) / 1000 < oldestRead + 1800) continue; // older than OpenDota's list reaches
  const t = (byTier[m.tournament.tier ?? '?'] ??= { matches: 0, paired: 0, leagues: {} });
  const ok = !!findPair(m, g).best;
  t.matches++;
  if (ok) t.paired++;
  const name = `${m.league.name} ${m.serie.full_name}`.trim();
  (t.leagues[name] ??= [0, 0])[ok ? 0 : 1]++;
}
for (const tier of ['s', 'a', 'b', 'c', 'd', '?'].filter((x) => byTier[x])) {
  const t = byTier[tier];
  console.log(`  ${tier}-tier: ${t.paired} of ${t.matches} matches paired | ${Object.entries(t.leagues).map(([n, [y, no]]) => `${n}: ${y} paired, ${no} not`).join(' | ')}`);
}

head('4. One OpenDota match: the draft, the heroes, the sides, the kill score');
const seenHeroes = new Set();
let keysShown = false, saved = 0;
for (const p of paired) {
  const got = await od(`/matches/${p.pair.r.match_id}`);
  const d = got?.body;
  if (!d) { console.log(`    game ${p.game.id}: no details`); continue; }
  if (!keysShown) { keysShown = true; console.log(`    fields: ${Object.keys(d).join(', ')}`); console.log(`    a player's fields (first 40): ${Object.keys(d.players?.[0] ?? {}).slice(0, 40).join(', ')}`); console.log(`    a pick or ban: ${JSON.stringify(d.picks_bans?.[0] ?? null)}`); }
  for (const x of d.players ?? []) seenHeroes.add(x.hero_id);
  for (const x of d.picks_bans ?? []) seenHeroes.add(x.hero_id);
  const winnerName = p.m.opponents.find((o) => o.opponent.id === p.game.winner.id)?.opponent.name ?? '?';
  const odWinner = d.radiant_win ? (d.radiant_team?.name ?? d.radiant_name ?? p.pair.r.radiant_name) : (d.dire_team?.name ?? d.dire_name ?? p.pair.r.dire_name);
  const winnerAgrees = p.m.opponents.some((o) => o.opponent.id === p.game.winner.id && matchesSide(o, odWinner));
  const picks = (d.picks_bans ?? []).filter((x) => x.is_pick).length, bans = (d.picks_bans ?? []).filter((x) => !x.is_pick).length;
  const named = (d.players ?? []).filter((x) => x.name).length;
  const paused = (d.pauses ?? []).reduce((s, x) => s + (x.duration ?? 0), 0);
  console.log(`    game ${p.game.id} = OpenDota ${d.match_id}: mode ${d.game_mode} | ${picks} picks, ${bans} bans | ${d.players?.length ?? 0} players (${named} with a pro name), ${(d.players ?? []).filter((x) => x.isRadiant).length} Radiant | kills ${d.radiant_score}-${d.dire_score} | length ${mins(d.duration)} + ${mins(paused)} paused + ${mins(d.pre_game_duration ?? 0)} before the horn (PandaScore ${mins(p.game.length ?? 0)}) | winner "${odWinner}" (PandaScore "${winnerName}"): ${winnerAgrees ? 'agrees' : 'DIFFERS'} | replay read by OpenDota: ${d.version ? 'yes' : 'no'}`);
  p.details = d;
  // Samples: the fields a page would read, not the whole answer (a whole one can be a megabyte).
  if (saved < 3 && (saved < 2 || p.fresh || !d.version)) {
    saved++;
    await save(FIX_OD, `match-${d.match_id}.json`, {
      match_id: d.match_id, start_time: d.start_time, duration: d.duration, game_mode: d.game_mode, version: d.version ?? null,
      radiant_win: d.radiant_win, radiant_score: d.radiant_score, dire_score: d.dire_score,
      leagueid: d.leagueid, league: d.league ?? null, series_id: d.series_id, series_type: d.series_type,
      radiant_team_id: d.radiant_team_id ?? null, dire_team_id: d.dire_team_id ?? null, radiant_team: d.radiant_team ?? null, dire_team: d.dire_team ?? null,
      radiant_name: d.radiant_name ?? null, dire_name: d.dire_name ?? null,
      picks_bans: d.picks_bans ?? null,
      players: (d.players ?? []).map((x) => ({ account_id: x.account_id, player_slot: x.player_slot, isRadiant: x.isRadiant, team_number: x.team_number, team_slot: x.team_slot, hero_id: x.hero_id, kills: x.kills, deaths: x.deaths, assists: x.assists, name: x.name ?? null, personaname: x.personaname ?? null, item_0: x.item_0 ?? null, item_1: x.item_1 ?? null, item_2: x.item_2 ?? null, item_3: x.item_3 ?? null, item_4: x.item_4 ?? null, item_5: x.item_5 ?? null, item_neutral: x.item_neutral ?? null })),
    });
    console.log(`      saved as fixtures/opendota/match-${d.match_id}.json (trimmed from ${kb(got.size)})`);
  }
}

head('5. Heroes: names and pictures');
const heroes = (await od('/constants/heroes'))?.body;
if (heroes) {
  const list = Object.values(heroes);
  const missing = [...seenHeroes].filter((id) => !heroes[id]);
  console.log(`  ${list.length} heroes | a hero's fields: ${Object.keys(list[0]).join(', ')}`);
  console.log(`  heroes seen in the matches above: ${seenHeroes.size} | not in the list: ${missing.length ? missing.join(', ') : 'none'}`);
  await save(FIX_OD, 'heroes.json', Object.fromEntries(list.map((h) => [h.id, { id: h.id, name: h.name, localized_name: h.localized_name, img: h.img, icon: h.icon }])));
  // Items (added 2026-12-09): keyed by inner name, as OpenDota sends them; only what the site reads.
  const itemList = (await od('/constants/items'))?.body;
  if (itemList) await save(FIX_OD, 'items.json', Object.fromEntries(Object.entries(itemList).map(([key, i]) => [key, { id: i.id, dname: i.dname ?? null, img: i.img ?? null }])));
  const one = list[0];
  for (const [label, path] of [['picture', one.img], ['small icon', one.icon]]) {
    const address = `https://cdn.cloudflare.steamstatic.com${path}`;
    try {
      const res = await fetch(address, { signal: AbortSignal.timeout(15_000) });
      const buf = new Uint8Array(await res.arrayBuffer());
      const bytes = buf.byteLength;
      // A PNG's width and height sit at bytes 16 to 23.
      const dv = new DataView(buf.buffer);
      const size = bytes > 24 ? `${dv.getUint32(16)}x${dv.getUint32(20)} px` : '?';
      console.log(`  ${one.localized_name}, ${label}: ${address}\n    -> ${res.status} | ${res.headers.get('content-type')} | ${size} | ${kb(bytes)} (${bytes} bytes) | cache: ${res.headers.get('cache-control') ?? 'none'} | may be shown on other sites: ${res.headers.get('cross-origin-resource-policy') ?? 'no rule sent'}`);
    } catch (err) {
      console.log(`  ${one.localized_name}, ${label}: ${address}\n    -> request failed (${err instanceof Error ? err.message : err})`);
    }
  }
}

head('6. Finding an older match: a team\'s own list, the list of teams, and the query route');
const sample = paired[0];
if (sample) {
  const teamId = sample.pair.r.radiant_team_id;
  const mine = (await od(`/teams/${teamId}/matches`))?.body;
  if (mine?.length) console.log(`  team ${teamId} ("${sample.pair.r.radiant_name}"): ${mine.length} matches, back to ${at(mine.at(-1).start_time)} | a row's fields: ${Object.keys(mine[0]).join(', ')}`);
  const teams = (await od('/teams'))?.body;
  if (teams?.length) {
    const sides = [...new Map(picked.flatMap((p) => p.m.opponents).map((o) => [o.opponent.id, o])).values()];
    const found = sides.filter((o) => teams.some((t) => matchesSide(o, t.name) || matchesSide(o, t.tag)));
    console.log(`  the list of teams: ${teams.length} teams | a row's fields: ${Object.keys(teams[0]).join(', ')}`);
    console.log(`  PandaScore teams found in it by name or tag: ${found.length} of ${sides.length}${found.length < sides.length ? ` | not found: ${sides.filter((o) => !found.includes(o)).map((o) => o.opponent.name).join(', ')}` : ''}`);
  }
  const from = sample.pair.r.start_time - 1800, to = sample.pair.r.start_time + 1800;
  const sql = `SELECT match_id, start_time, radiant_team_id, dire_team_id, leagueid, series_id FROM matches WHERE start_time >= ${from} AND start_time <= ${to} ORDER BY start_time`;
  const asked = await od(`/explorer?sql=${encodeURIComponent(sql)}`);
  if (asked?.body) console.log(`  the query route, matches that began within 30 min of ${sample.pair.r.match_id}: ${asked.body.rows?.length ?? '?'} rows | holds that match: ${asked.body.rows?.some((r) => String(r.match_id) === String(sample.pair.r.match_id)) ? 'yes' : 'no'}`);
}

head('7. How soon after a game ends does OpenDota have it?');
const byAge = picked.filter((p) => p.game.end_at).sort((x, y) => Date.parse(y.game.end_at) - Date.parse(x.game.end_at));
for (const p of byAge.slice(0, 4)) {
  const ago = mins((now - Date.parse(p.game.end_at)) / 1000);
  console.log(`  game ${p.game.id} (${p.m.opponents.map((o) => o.opponent.name).join(' vs ')}) ended ${ago} before this run: ${p.pair ? `in OpenDota's list${p.details ? `, with ${(p.details.picks_bans ?? []).length} picks and bans and ${(p.details.players ?? []).length} players${p.details.version ? ', replay read' : ', replay not read yet'}` : ', details not read'}` : 'NOT in OpenDota\'s list'}`);
}

console.log(`\n${psCalls} PandaScore calls made | ${psUsed} of 1000 used this hour`);
console.log(`${odCalls} OpenDota calls made | what its answers say is left: ${Object.entries(limits).map(([k, v]) => `${k} ${v}`).join(' | ') || 'no limit headers seen'}`);
