// Builds fixtures/live-busy.json: what /api/live answers at a busy hour, for "browser-check.mjs --busy" (Phase 7c).
// On 2026-12-07 at about 11:20, 19 matches were live: CS2 12, Dota 2 5, Valorant 2. That answer was not saved.
// This one is made of real matches from yesterday and today (real teams, logos, streams, and tiers), in the same mix,
// each made live in its second game. Only this file is written. The site and its data are not touched.
// Usage, with a copy of the site running: node scripts/make-busy-live.mjs [site address, default http://localhost:3000]
// It costs at most two PandaScore calls (one per day), fewer when the site has the days cached.
import { writeFile } from 'node:fs/promises';

const SITE = process.argv[2] ?? 'http://localhost:3000';
const MIX = { 'Counter-Strike': 12, 'Dota 2': 5, Valorant: 2 };

const day = async (offset) => {
  const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() + offset);
  const to = new Date(from); to.setDate(to.getDate() + 1);
  const res = await fetch(`${SITE}/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`);
  if (!res.ok) throw new Error(`${SITE}/api/matches answered ${res.status}`);
  return (await res.json()).matches ?? [];
};

const pool = [...(await day(-1)), ...(await day(0))].filter((m) => m.sides.length === 2 && m.games.length >= 2);
const picked = [];
for (const [game, n] of Object.entries(MIX)) {
  const of = pool.filter((m) => m.game.name === game);
  if (of.length < n) throw new Error(`only ${of.length} ${game} matches to pick from, ${n} needed`);
  picked.push(...of.slice(0, n));
}

// Game 1 played and won by whoever won it (side 0 when it was not played), game 2 live, the rest to come.
const live = picked.map((m) => {
  const won = m.games[0].winner ?? 0;
  return {
    ...m, status: 'live', winner: null, endedAt: null,
    sides: m.sides.map((s, i) => ({ ...s, score: i === won ? 1 : 0 })),
    games: m.games.map((g, i) => (i === 0 ? { ...g, status: 'finished', winner: won }
      : i === 1 ? { ...g, status: 'live', winner: null, minutes: null }
      : { ...g, status: 'upcoming', winner: null, minutes: null, startedAt: null })),
  };
});

await writeFile('fixtures/live-busy.json', `${JSON.stringify({ source: 'PandaScore', generatedAt: new Date().toISOString(), count: live.length, matches: live })}\n`);
const tiers = {};
for (const m of live) tiers[`${m.game.name} ${m.tier ?? '-'}`] = (tiers[`${m.game.name} ${m.tier ?? '-'}`] ?? 0) + 1;
console.log(`wrote fixtures/live-busy.json: ${live.length} live matches | by game and tier: ${JSON.stringify(tiers)}`);
