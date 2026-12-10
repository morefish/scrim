// Live Dota 2 data check (2026-12-09, plan B step 1): while a pro Dota 2 match is live, which free source says which hero
// each player is on? Two are tried, once each:
//   - OpenDota's /live: no key; the ~100 most-watched live games of all of Dota.
//   - Valve's GetLiveLeagueGames (Steam Web API): needs STEAM_API_KEY; every live league game.
// Run from the project root, while a match is live:
//   node --env-file-if-exists=.env.local scripts/verify-live-dota.mjs
// The live matches come from the live site's own /api/live (no PandaScore key used here). The Steam key is read from the
// environment, sent to Valve only, and never printed or saved: error lines give the status only, never the address.
// Calls: 1 to the live site, 1 to OpenDota, 1 to Valve. Saves trimmed samples of the site's live matches only, to
// fixtures/steam/ and fixtures/opendota/.
// Exit: 0 when a live Dota 2 match was found in at least one source, 2 when no Dota 2 match was live, 1 on a failure.

import { mkdir, readFile, writeFile } from 'node:fs/promises';

const SITE = 'https://scrim-gules.vercel.app';
const KEY = process.env.STEAM_API_KEY;
const head = (t) => console.log(`\n=== ${t} ===`);
const kb = (n) => `${Math.round(n / 1024)} KB`;
const save = async (folder, name, data) => { await mkdir(new URL(folder, import.meta.url), { recursive: true }); await writeFile(new URL(folder + name, import.meta.url), JSON.stringify(data, null, 2)); };

// Names compared as the site does (lib/opendota/normalize.ts): case, punctuation, and filler words dropped; one may contain the other.
const FILLER = new Set(['team', 'esports', 'esport', 'gaming', 'club']);
const core = (n) => (n ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !FILLER.has(w)).join('');
const same = (team, name) => {
  const theirs = core(name);
  return !!theirs && [team.name, team.short].some((n) => { const ours = core(n); return !!ours && (ours === theirs || (Math.min(ours.length, theirs.length) >= 3 && (ours.includes(theirs) || theirs.includes(ours)))); });
};
const heroes = JSON.parse(await readFile(new URL('../fixtures/opendota/heroes.json', import.meta.url), 'utf8'));
const hero = (id) => heroes[id]?.localized_name ?? (id ? `hero ${id}` : 'not picked yet');

async function get(label, url, secret = false) {
  const started = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    const text = await res.text();
    console.log(`  ${label} -> ${res.status} | ${kb(text.length)} | ${Date.now() - started} ms`);
    if (!res.ok) return null;
    return JSON.parse(text);
  } catch (err) {
    // A failed request's message can hold its address; with the key in it, only the kind of error is printed.
    console.log(`  ${label} -> failed (${secret ? (err?.name ?? 'error') : (err instanceof Error ? err.message : err)})`);
    return null;
  }
}

head('1. Dota 2 matches live on the site (PandaScore, through /api/live)');
const site = await get('GET /api/live on the live site', `${SITE}/api/live`);
if (!site) process.exit(1);
const live = (site.matches ?? []).filter((m) => m.game?.slug === 'dota-2' && m.sides?.length === 2);
for (const m of live) {
  const g = (m.games ?? []).find((x) => x.status === 'live' || x.status === 'running');
  console.log(`  ${m.id} ${m.sides.map((s) => s.competitor.name).join(' vs ')} | ${m.event?.name} | ${m.tier}-tier | games ${m.games?.map((x) => `${x.number}:${x.status}`).join(' ')}${g ? ` | game ${g.number} began ${g.startedAt}` : ''}`);
}
// With none live, the two sources are still asked, to see that they answer and what they hold (the key works, for one).
if (!live.length) console.log('  NOT TESTED: no Dota 2 match is live on the site right now. The two sources are still asked, once each.');

head('2. OpenDota /live (no key)');
const od = await get('GET api.opendota.com/api/live', 'https://api.opendota.com/api/live');
const odLeague = (od ?? []).filter((l) => l.league_id > 0 || l.team_name_radiant || l.team_name_dire);
console.log(`  ${od?.length ?? 0} live games, ${odLeague.length} with a league or a team name`);
const odFound = new Map();
for (const m of live) {
  const [a, b] = m.sides.map((s) => s.competitor);
  const hit = odLeague.find((l) => (same(a, l.team_name_radiant) && same(b, l.team_name_dire)) || (same(b, l.team_name_radiant) && same(a, l.team_name_dire)));
  if (!hit) { console.log(`  ${m.id}: not in OpenDota's live list`); continue; }
  odFound.set(m.id, hit);
  console.log(`  ${m.id}: OpenDota match ${hit.match_id}, league ${hit.league_id} | ${hit.team_name_radiant} (Radiant) ${hit.radiant_score}-${hit.dire_score} ${hit.team_name_dire} (Dire) | game time ${hit.game_time}s | delay ${hit.delay}s | updated ${Math.round(Date.now() / 1000 - hit.last_update_time)}s ago | spectators ${hit.spectators}`);
  console.log(`    a player's fields: ${Object.keys(hit.players?.[0] ?? {}).join(', ')}`);
  for (const side of [0, 1]) console.log(`    ${side ? 'Dire' : 'Radiant'}: ${(hit.players ?? []).filter((p) => p.team === side).map((p) => `${p.name ?? p.account_id} ${hero(p.hero_id)}`).join(' · ')}`);
}
// Only the games of the site's live matches are saved: the rest are other people's games, some of them not pro.
if (odFound.size) {
  await save('../fixtures/opendota/', 'live.json', [...odFound.values()].map(({ match_id, league_id, series_id, game_time, delay, last_update_time, team_name_radiant, team_name_dire, team_id_radiant, team_id_dire, radiant_score, dire_score, radiant_lead, players }) =>
    ({ match_id, league_id, series_id, game_time, delay, last_update_time, team_name_radiant, team_name_dire, team_id_radiant, team_id_dire, radiant_score, dire_score, radiant_lead, players })));
  console.log(`  saved fixtures/opendota/live.json (${odFound.size} games)`);
}

head('3. Valve GetLiveLeagueGames (Steam key)');
const steamFound = new Map();
if (!KEY) {
  console.log('  NOT TESTED: no STEAM_API_KEY in the environment.');
} else {
  const steam = await get('GET IDOTA2Match_570/GetLiveLeagueGames/v1', `https://api.steampowered.com/IDOTA2Match_570/GetLiveLeagueGames/v1/?key=${encodeURIComponent(KEY)}`, true);
  const games = steam?.result?.games ?? [];
  console.log(`  ${games.length} live league games | status ${steam?.result?.status ?? '?'}`);
  if (games[0]) console.log(`  a game's fields: ${Object.keys(games[0]).join(', ')}`);
  for (const m of live) {
    const [a, b] = m.sides.map((s) => s.competitor);
    const r = (g) => g.radiant_team?.team_name, d = (g) => g.dire_team?.team_name;
    const hit = games.find((g) => (same(a, r(g)) && same(b, d(g))) || (same(b, r(g)) && same(a, d(g))));
    if (!hit) { console.log(`  ${m.id}: not in Valve's live league games`); continue; }
    steamFound.set(m.id, hit);
    const sb = hit.scoreboard ?? {};
    console.log(`  ${m.id}: Valve match ${hit.match_id}, league ${hit.league_id} | ${r(hit)} (Radiant) ${sb.radiant?.score ?? '?'}-${sb.dire?.score ?? '?'} ${d(hit)} (Dire) | series ${hit.radiant_series_wins}-${hit.dire_series_wins} | clock ${Math.round(sb.duration ?? 0)}s | stream delay ${hit.stream_delay_s}s | spectators ${hit.spectators}`);
    console.log(`    draft so far: Radiant picks ${sb.radiant?.picks?.length ?? 0}, bans ${sb.radiant?.bans?.length ?? 0}; Dire picks ${sb.dire?.picks?.length ?? 0}, bans ${sb.dire?.bans?.length ?? 0}`);
    console.log(`    a scoreboard player's fields: ${Object.keys(sb.radiant?.players?.[0] ?? {}).join(', ')}`);
    for (const [side, key] of [[0, 'radiant'], [1, 'dire']]) {
      const named = new Map((hit.players ?? []).filter((p) => p.team === side).map((p) => [p.account_id, p.name]));
      console.log(`    ${key}: ${(sb[key]?.players ?? []).map((p) => `${named.get(p.account_id) ?? p.account_id} ${hero(p.hero_id)} ${p.kills}/${p.death}/${p.assists} items ${[0, 1, 2, 3, 4, 5].map((i) => p[`item${i}`]).join(',')}`).join(' · ')}`);
    }
  }
  // Trimmed: no map positions, abilities, or casters (team 2 and up).
  const trim = (g) => ({
    match_id: g.match_id, lobby_id: g.lobby_id, league_id: g.league_id, series_id: g.series_id, series_type: g.series_type, radiant_series_wins: g.radiant_series_wins, dire_series_wins: g.dire_series_wins,
    stream_delay_s: g.stream_delay_s, radiant_team: g.radiant_team, dire_team: g.dire_team,
    players: (g.players ?? []).filter((p) => p.team === 0 || p.team === 1).map(({ account_id, name, hero_id, team }) => ({ account_id, name, hero_id, team })),
    scoreboard: g.scoreboard && {
      duration: g.scoreboard.duration,
      ...Object.fromEntries(['radiant', 'dire'].map((k) => [k, g.scoreboard[k] && {
        score: g.scoreboard[k].score, picks: g.scoreboard[k].picks, bans: g.scoreboard[k].bans,
        players: (g.scoreboard[k].players ?? []).map(({ player_slot, account_id, hero_id, kills, death, assists, net_worth, level, item0, item1, item2, item3, item4, item5 }) => ({ player_slot, account_id, hero_id, kills, death, assists, net_worth, level, item0, item1, item2, item3, item4, item5 })),
      }])),
    },
  });
  // Only the games of the site's live matches are saved: the rest are other people's games, some of them not pro.
  if (steamFound.size) {
    await save('../fixtures/steam/', 'live-league-games.json', [...steamFound.values()].map(trim));
    console.log(`  saved fixtures/steam/live-league-games.json (${steamFound.size} games, trimmed)`);
  }
  // What the rest look like, without names: how many have teams named, a draft, and heroes on the scoreboard.
  const shape = games.map((g) => `${g.radiant_team?.team_name ? 'teams' : 'no teams'}/${(g.scoreboard?.radiant?.picks?.length ?? 0) + (g.scoreboard?.dire?.picks?.length ?? 0)} picks/${(g.scoreboard?.radiant?.players ?? []).filter((p) => p.hero_id).length + (g.scoreboard?.dire?.players ?? []).filter((p) => p.hero_id).length} heroes`);
  console.log(`  every live league game (teams named / picks so far / heroes on the scoreboard): ${shape.join(' | ') || 'none'}`);
}

head('4. The two sources side by side');
for (const m of live) {
  const o = odFound.get(m.id), s = steamFound.get(m.id);
  if (!o || !s) { console.log(`  ${m.id}: in OpenDota ${o ? 'yes' : 'no'}, in Valve ${s ? 'yes' : 'no'}`); continue; }
  const odHeroes = (side) => (o.players ?? []).filter((p) => p.team === side).map((p) => p.hero_id).sort().join();
  const vHeroes = (side) => (s.scoreboard?.[side ? 'dire' : 'radiant']?.players ?? []).map((p) => p.hero_id).sort().join();
  console.log(`  ${m.id}: same match number ${String(o.match_id) === String(s.match_id) ? 'yes' : `no (${o.match_id} / ${s.match_id})`} | same heroes: Radiant ${odHeroes(0) === vHeroes(0) ? 'yes' : 'no'}, Dire ${odHeroes(1) === vHeroes(1) ? 'yes' : 'no'}`);
}
const any = odFound.size + steamFound.size;
console.log(`\nResult: ${live.length} Dota 2 matches live; ${odFound.size} found in OpenDota's live list, ${steamFound.size} in Valve's live league games.`);
process.exit(!live.length ? 2 : any ? 0 : 1);
