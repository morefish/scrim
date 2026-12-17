// Phase 11 design review: draws the home page in the proposed look (shadcn/ui's parts, written as Tailwind classes),
// on a real busy day, so the look can be judged before anything is installed.
// Run from the project root:  node docs/design-review/phase-11/build.mjs
// Data: fixtures/pandascore/matches-day.json (Dec 6, 72 matches, 9 live) and series-running.json, turned into the site's
// own shapes by the site's own normalizer (lib/pandascore/normalize.ts; Node runs it directly).
// Writes docs/design-review/phase-11/home.html. Viewing it needs the internet: Tailwind's browser build, the two fonts,
// and the team logos load from their hosts. Times are shown in Pacific time.

import { readFileSync, writeFileSync } from 'node:fs';
import { seriesToEvents, toMatch } from '../../../lib/pandascore/normalize.ts';

const root = new URL('../../../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const TZ = 'America/Los_Angeles';

// The nine games the site shows (GAMES in lib/home.ts), with their tiles.
const GAMES = {
  'Counter-Strike': { label: 'CS2', code: 'CS2', tile: 'cs2', logo: 'cs2' },
  LoL: { label: 'LoL', code: 'LoL', tile: 'lol', logo: 'lol' },
  'Dota 2': { label: 'Dota 2', code: 'Dota 2', tile: 'dota2', logo: 'dota2' },
  Valorant: { label: 'Valorant', code: 'VAL', tile: 'val lite', logo: 'valorant' },
  'Call of Duty': { label: 'Call of Duty', code: 'CoD', tile: 'cod lite', logo: 'cod' },
  Overwatch: { label: 'Overwatch', code: 'OW', tile: 'ow lite', logo: 'ow' },
  'Rocket League': { label: 'Rocket League', code: 'RL', tile: 'rl lite', logo: 'rl' },
  'Rainbow 6 Siege': { label: 'R6 Siege', code: 'R6', tile: 'r6 lite' },
  PUBG: { label: 'PUBG', code: 'PUBG', tile: 'pubg', logo: 'pubg' },
};
const HOST = { 'youtube.com': 'YouTube', 'twitch.tv': 'Twitch', 'kick.com': 'Kick' };
// The stream sites as icons, not words (Collin, 2026-12-16). Simple Icons' drawings (CC0, as the game tiles), in each site's own colour.
const SITE_ICON = {
  'twitch.tv': { color: '#9146FF', d: 'M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z' },
  'youtube.com': { color: '#FF0000', d: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z' },
  'kick.com': { color: '#53FC19', d: 'M1.333 0h8v5.333H12V2.667h2.667V0h8v8H20v2.667h-2.667v2.666H20V16h2.667v8h-8v-2.667H12v-2.666H9.333V24h-8Z' },
};
const siteIcon = (host, cls) => {
  const s = SITE_ICON[host];
  return s ? `<svg class="${cls}" viewBox="0 0 24 24" fill="${s.color}" aria-hidden="true"><path d="${s.d}"/></svg>` : `<span class="text-xs font-medium">${esc(HOST[host] ?? host)}</span>`;
};
// One icon per site the stream is on (no box), labelled for screen readers and on hover.
// Collin, 2026-12-16: "Remove the square around the stream icons. Just the icon should suffice." The tap area stays (invisible).
const watchButtons = (m, size = 'size-9', iconSize = 'size-5') => watchLinks(m).map((s) => {
  const name = `Watch on ${HOST[s.host] ?? s.host}`;
  return `<a class="grid ${size} place-items-center rounded-md opacity-85 transition-opacity hover:opacity-100" href="${esc(s.url)}" aria-label="${esc(name)}" title="${esc(name)}">${siteIcon(s.host, iconSize)}</a>`;
}).join('');
const T = 'sabcd';
const rank = (t) => (t ? T.indexOf(t) : 9);

const day = read('fixtures/pandascore/matches-day.json').map(toMatch).filter((m) => GAMES[m.game.name] && !['canceled', 'postponed'].includes(m.status));
const live = day.filter((m) => m.status === 'live');
const NOW = new Date(Math.max(...live.map((m) => Date.parse(m.startsAt))) + 25 * 60_000);
const events = seriesToEvents(read('fixtures/pandascore/series-running.json'), new Date('2026-12-06T19:08:00Z'))
  .filter((e) => GAMES[e.game.name] && 'sab'.includes(e.tier ?? 'x'))
  .map((e) => ({ ...e, live: live.filter((m) => m.event.id === e.id).length }))
  .sort((a, b) => rank(a.tier) - rank(b.tier) || b.live - a.live || (a.startsAt ?? '').localeCompare(b.startsAt ?? ''));
// Collin, 2026-12-16: one pane, Ongoing then Upcoming; no Finished. Upcoming as upcomingEvents (lib/home.ts): the biggest only, within 14 days.
const upcoming = seriesToEvents(read('fixtures/pandascore/series-upcoming.json'), new Date('2026-12-06T19:08:00Z'))
  .filter((e) => GAMES[e.game.name] && e.tier === 's' && e.startsAt && Date.parse(e.startsAt) > NOW.getTime() && Date.parse(e.startsAt) - NOW.getTime() <= 14 * 86_400_000)
  .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

// ---- small helpers, after lib/home.ts and lib/format.ts ----
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const thumb = (url) => (/^https:\/\/cdn(-api)?\.pandascore\.co\//.test(url) ? url.replace(/\/([^/]+)$/, (_, f) => `/${f.startsWith('thumb_') ? f : `thumb_${f}`}`) : url);
const local = (url) => (url?.startsWith('/logos/') ? `../../../public${url}` : url);
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ });
const dayLabel = (d) => `${d.toLocaleDateString('en-US', { weekday: 'short', timeZone: TZ })} ${d.toLocaleDateString('en-US', { day: 'numeric', timeZone: TZ })}`;
const shortDay = (iso) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: TZ });
function until(iso) {
  const mins = Math.round((Date.parse(iso) - NOW.getTime()) / 60_000);
  if (mins <= 0) return 'Starting soon';
  const h = Math.floor(mins / 60);
  return h >= 48 ? `in ${Math.floor(h / 24)} days` : h ? `in ${h}h ${mins % 60}m` : `in ${mins}m`;
}
const shortName = (c) => (c ? c.short ?? c.name : 'TBD');
const formatLabel = (m) => (m.format.type === 'first_to' ? `First to ${m.format.games}` : `Best of ${m.format.games}`);
const lost = (m, i) => m.status === 'finished' && m.winner !== null && m.winner !== i;
const liveGame = (m) => (m.games.find((g) => g.status === 'live')?.number ?? m.games.filter((g) => g.status === 'finished').length + 1);
function stageLabel(stages) {
  const groups = stages.filter((s) => /^group\b/i.test(s));
  return [...new Set(stages.map((s) => (groups.length > 1 && groups.includes(s) ? 'Group Stage' : s)))].join(' · ');
}
function eventStage(e) {
  const t = NOW.getTime();
  const at = (iso) => (iso ? Date.parse(iso) : NaN);
  const current = e.stages.filter((s) => at(s.startsAt) <= t && (s.endsAt ? t <= at(s.endsAt) : t - at(s.startsAt) <= 14 * 86_400_000));
  if (current.length) return stageLabel(current.map((s) => s.name));
  const next = e.stages.find((s) => at(s.startsAt) > t);
  return next?.startsAt ? `${next.name} from ${shortDay(next.startsAt)}` : e.stages.at(-1)?.name ?? '';
}
function watchLinks(m) {
  const main = m.streams[0];
  if (!main) return [];
  const sites = new Set([main.host]);
  return [main, ...m.streams.slice(1).filter((s) => s.language === main.language && !sites.has(s.host) && sites.add(s.host))];
}

// ---- pieces of the page ----
const icon = (paths, cls = 'size-4') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const I = {
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  out: '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>',
};
const tile = (game, size = 18) => {
  const g = GAMES[game];
  return g ? `<i class="gi ${g.tile}" style="--g:${size}px" aria-hidden="true">${g.logo ? `<svg viewBox="0 0 24 24"><use href="#g-${g.logo}"/></svg>` : `<b>${esc(g.code)}</b>`}</i>` : '';
};
const initials = (c) => {
  const w = String(c.short ?? c.name).replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
};
// `side` (1 or 2): the team's colour shows behind its logo (Collin, 2026-12-16: "add back in the team colors behind the logos").
// `big`: the featured card's version, with the floor light under the logo as well (app/globals.css, .duel .side .lg).
const logo = (c, cls = 'size-6', full = false, side = 0, big = false) => {
  if (!c) return `<span class="${cls} shrink-0 rounded-full border border-dashed border-border"></span>`;
  const url = c.logoDark ?? c.logo;
  if (!url) return `<span class="${cls} grid shrink-0 place-items-center rounded-md bg-muted text-[10px] font-semibold text-muted-foreground">${esc(initials(c))}</span>`;
  const img = `<img class="${cls} shrink-0 object-contain" data-tone src="${esc(full ? url : thumb(url))}" crossorigin="anonymous" alt="">`;
  return side ? `<span class="halo${big ? ' big' : ''} shrink-0" data-side="${side}">${img}</span>` : img;
};
// The site's own ESL mark is a local file: no cross-origin request for it (a page opened from disk would refuse it).
const orgLogo = (url) => (!url ? '' : url.startsWith('/logos/')
  ? `<img class="h-4 max-w-8 shrink-0 object-contain inv" src="${esc(local(url))}" alt="">`
  : `<img class="h-4 max-w-8 shrink-0 object-contain" data-tone src="${esc(thumb(url))}" crossorigin="anonymous" alt="">`);
const dot = (size = 'size-2') => `<span class="relative flex ${size}"><span class="absolute inline-flex size-full animate-ping rounded-full bg-live opacity-50"></span><span class="relative inline-flex ${size} rounded-full bg-live"></span></span>`;
const badge = (inner, cls = '') => `<span class="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/50 px-2 py-0.5 text-xs font-medium ${cls}">${inner}</span>`;
const liveBadge = (text = 'Live') => `<span class="inline-flex items-center gap-1.5 rounded-md bg-live/15 px-2 py-0.5 text-xs font-semibold text-live">${dot('size-1.5')}${esc(text)}</span>`;
const lit = (m, small = false) => `data-c="${esc([m.sides[0]?.competitor.logo, m.sides[1]?.competitor.logo].map((u) => (u ? (small ? thumb(u) : u) : "")).join("|"))}"`;
const lightLayer = '<div class="pointer-events-none absolute inset-0 team-light" aria-hidden="true"></div>';

function featured(m) {
  const [a, b] = m.sides;
  const n = liveGame(m);
  const games = Array.from({ length: m.format.games }, (_, i) => {
    const g = m.games[i];
    if (g?.status === 'finished') return `<li class="flex shrink-0 items-center gap-1.5 rounded-md border border-border bg-background/40 px-2.5 py-1 text-xs"><span class="text-muted-foreground">Game ${i + 1}</span><b class="font-semibold">${esc(shortName(m.sides[g.winner]?.competitor))}</b><span class="text-muted-foreground max-md:hidden">${g.minutes} min</span></li>`;
    if (g?.status === 'live') return `<li class="flex shrink-0 items-center gap-1.5 rounded-md border border-live/40 bg-live/10 px-2.5 py-1 text-xs font-medium">Game ${i + 1}${dot('size-1.5')}<span class="text-live">Live</span></li>`;
    return `<li class="shrink-0 rounded-md border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground">Game ${i + 1}</li>`;
  }).join('');
  const side = (c, n) => `<div class="flex flex-col items-center gap-3 text-center max-md:gap-2.5">${logo(c, 'size-24 max-md:size-16', true, n, true)}<h3 class="font-display text-[30px] font-bold leading-none max-md:text-[21px] max-md:leading-[.95] max-md:[overflow-wrap:anywhere]">${esc(c.name)}</h3></div>`;
  return `
  <article class="group relative isolate overflow-hidden rounded-2xl border border-border bg-card shadow-sm rim weave" ${lit(m)}>
    ${lightLayer}
    <header class="relative flex items-center justify-between gap-3 px-6 pt-5 max-md:px-4 max-md:pt-4">
      <div class="flex min-w-0 items-center gap-2.5 text-sm max-md:gap-2">${badge(`${tile(m.game.name, 16)}<span class="max-md:hidden">${esc(GAMES[m.game.name].label)}</span><span class="md:hidden">${esc(GAMES[m.game.name].code)}</span>`, 'shrink-0 whitespace-nowrap')}<span class="truncate font-semibold">${esc(m.event.name)}</span><span class="text-muted-foreground max-md:hidden">${esc(m.stage.name)}</span></div>
      ${liveBadge()}
    </header>
    <div class="relative grid grid-cols-[1fr_auto_1fr] items-center gap-6 px-6 pb-4 pt-6 max-md:gap-1.5 max-md:px-3 max-md:pt-5">
      ${side(a.competitor, 1)}
      <div class="flex flex-col items-center gap-2">
        <div class="font-display text-[104px] font-extrabold leading-[.85] tabular-nums max-md:text-[76px]">${a.score}<span class="mx-4 font-thin text-muted-foreground/40 max-md:mx-1.5">–</span>${b.score}</div>
        <p class="text-sm text-muted-foreground max-md:text-xs"><span class="max-md:hidden">Game ${n} · </span>${esc(formatLabel(m))}</p>
        <span class="-my-1 flex gap-1 md:hidden">${watchButtons(m)}</span>
      </div>
      ${side(b.competitor, 2)}
    </div>
    <!-- The games in the middle, and the stream sites on the same row (a whole strip for one button wasted room). -->
    <!-- Phone: the games alone on this row, centred, scrolling only when they do not fit; the stream icons sit under the score. -->
    <div class="relative grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-6 pb-6 max-md:block max-md:px-4 max-md:pb-4">
      <span class="max-md:hidden"></span>
      <ol class="flex justify-center gap-2 max-md:mx-auto max-md:w-max max-md:max-w-full max-md:justify-start max-md:overflow-x-auto noscroll">${games}</ol>
      <span class="-mr-2 flex justify-end gap-1 max-md:hidden">${watchButtons(m)}</span>
    </div>
  </article>`;
}

function liveCard(m) {
  return `
  <article class="relative isolate overflow-hidden rounded-xl border border-border bg-card p-4 shadow-sm rim v" ${lit(m)}>
    ${lightLayer}
    <header class="relative mb-3 flex items-center justify-between gap-2 text-xs">
      <span class="flex min-w-0 items-center gap-2">${badge(`${tile(m.game.name, 14)}${esc(GAMES[m.game.name].label)}`)}<span class="truncate text-muted-foreground">${esc(m.event.name)}</span></span>
      ${liveBadge(`Game ${liveGame(m)}`)}
    </header>
    ${m.sides.map((s, i) => `<div class="relative flex items-center gap-3 py-1.5">${logo(s.competitor, 'size-7', false, i + 1)}<span class="flex-1 truncate font-medium">${esc(s.competitor.name)}</span><b class="font-display text-[26px] font-bold leading-none tabular-nums">${s.score}</b></div>`).join('')}
    <footer class="relative mt-3 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
      <span class="-ml-1.5 flex gap-0.5">${watchButtons(m, 'size-7', 'size-4') || 'No stream listed'}</span><span>${esc(formatLabel(m))}</span>
    </footer>
  </article>`;
}

const alsoRow = (m) => {
  const [a, b] = m.sides;
  return `<div data-live class="edge grid grid-cols-[88px_1fr_64px_1fr] items-center gap-3 border-t border-border/60 px-5 py-2.5 text-sm first:border-t-0 hover:bg-accent/40" ${lit(m, true)}>
    <span class="flex items-center gap-2 text-xs text-muted-foreground">${tile(m.game.name, 16)}${esc(GAMES[m.game.name].code)}</span>
    <span class="flex items-center justify-end gap-2.5 truncate font-medium">${esc(shortName(a?.competitor))}${logo(a?.competitor, 'size-6', false, 1)}</span>
    <span class="text-center font-display text-xl font-bold tabular-nums">${a?.score ?? 0}<span class="mx-1 text-muted-foreground/50">–</span>${b?.score ?? 0}</span>
    <span class="flex items-center gap-2.5 truncate font-medium">${logo(b?.competitor, 'size-6', false, 2)}${esc(shortName(b?.competitor))}</span>
  </div>`;
};

function scheduleRow(m, multi) {
  const isLive = m.status === 'live';
  const done = m.status === 'finished';
  const when = isLive ? `<span class="flex items-center gap-1.5 font-semibold text-live">${dot('size-1.5')}Live</span>` : done ? '<span class="text-muted-foreground">Final</span>' : `<span class="text-muted-foreground">${fmtTime(m.startsAt)}</span>`;
  const detail = isLive ? `Game ${liveGame(m)}` : done ? (m.forfeit ? 'Forfeit' : '') : until(m.startsAt);
  const side = (i) => {
    const c = m.sides[i]?.competitor;
    const name = `<span class="truncate ${lost(m, i) ? 'text-muted-foreground' : ''}">${esc(c ? c.name : 'To be decided')}</span>`;
    return i === 0 ? `<span class="flex min-w-0 items-center justify-end gap-2.5 font-medium max-md:flex-row-reverse max-md:[grid-area:t0]">${name}${logo(c, 'size-6 max-md:size-5', false, 1)}</span>` : `<span class="flex min-w-0 items-center gap-2.5 font-medium max-md:[grid-area:t1]">${logo(c, 'size-6 max-md:size-5', false, 2)}${name}</span>`;
  };
  const score = isLive || done
    ? `<span class="font-display text-xl font-bold tabular-nums max-md:contents"><span class="${lost(m, 0) ? 'text-muted-foreground' : ''} max-md:text-right max-md:[grid-area:s0]">${m.sides[0]?.score ?? 0}</span><span class="mx-1 text-muted-foreground/50 max-md:hidden">–</span><span class="${lost(m, 1) ? 'text-muted-foreground' : ''} max-md:text-right max-md:[grid-area:s1]">${m.sides[1]?.score ?? 0}</span></span>`
    : '<span class="text-xs text-muted-foreground max-md:hidden">vs</span>';
  return `<div ${lit(m, true)}${isLive ? " data-live" : ""} class="edge grid h-12 grid-cols-[84px_minmax(0,1fr)_64px_minmax(0,1fr)_120px] items-center gap-3 border-t border-border/60 px-5 text-sm hover:bg-accent/40 ${isLive ? 'bg-live/[.03]' : ''} max-md:h-auto max-md:grid-cols-[62px_minmax(0,1fr)_auto] max-md:gap-x-2.5 max-md:gap-y-1.5 max-md:px-4 max-md:py-2.5 max-md:[grid-template-areas:'when_t0_s0'_'when_t1_s1']">
    <span class="tabular-nums max-md:[grid-area:when]">${when}</span>${side(0)}<span class="text-center max-md:contents">${score}</span>${side(1)}
    <span class="truncate text-right text-xs text-muted-foreground max-md:hidden">${esc([multi ? m.stage.name : '', detail].filter(Boolean).join(' · '))}</span>
  </div>`;
}

function visibleRows(matches) {
  if (matches.length <= 7) return matches;
  const done = matches.filter((m) => m.status === 'finished');
  const rest = matches.length - done.length;
  const keep = new Set(done.slice(-Math.max(6 - rest, 2)));
  return matches.filter((m) => m.status !== 'finished' || keep.has(m));
}

function groups() {
  const map = new Map();
  for (const m of [...day].sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? '') || a.id - b.id)) {
    let g = map.get(m.event.id);
    if (!g) map.set(m.event.id, (g = { id: m.event.id, name: m.event.name, logo: m.event.logo, game: m.game.name, tier: m.tier, stages: [], startsAt: m.startsAt, live: false, matches: [], undecided: 0 }));
    if (!g.stages.includes(m.stage.name)) g.stages.push(m.stage.name);
    if (rank(m.tier) < rank(g.tier)) g.tier = m.tier;
    if (m.sides.length === 0) { g.undecided++; continue; }
    g.matches.push(m);
    if (m.status === 'live') g.live = true;
  }
  return [...map.values()].sort((a, b) => Number(b.live) - Number(a.live) || rank(a.tier) - rank(b.tier) || a.startsAt.localeCompare(b.startsAt));
}

function eventCard(g) {
  const shown = visibleRows(g.matches);
  const multi = g.stages.length > 1;
  return `
  <section class="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
    <header class="flex items-center gap-3 px-5 py-3.5 max-md:px-4">
      ${tile(g.game, 32)}
      <div class="min-w-0 flex-1">
        <a class="flex items-center gap-2 truncate text-[15px] font-semibold hover:underline max-md:items-start max-md:whitespace-normal max-md:leading-snug">${orgLogo(g.logo).replace('class="h-4', 'class="max-md:mt-0.5 h-4')}<span class="truncate max-md:line-clamp-2 max-md:whitespace-normal">${esc(g.name)}</span></a>
        <p class="text-xs text-muted-foreground">${esc(stageLabel(g.stages))}</p>
      </div>
    </header>
    ${shown.map((m) => scheduleRow(m, multi)).join('')}
    ${shown.length < g.matches.length ? `<button class="flex h-10 w-full items-center justify-center gap-1.5 border-t border-border/60 text-sm font-medium text-muted-foreground hover:bg-accent/40 hover:text-foreground">Show all ${g.matches.length} matches${icon(I.down, 'size-4')}</button>` : ''}
    ${g.undecided ? `<p class="border-t border-border/60 px-5 py-2.5 text-xs text-muted-foreground max-md:px-4">${g.matches.length ? `${g.undecided} more` : g.undecided} ${g.undecided === 1 ? 'match' : 'matches'}, teams to be decided</p>` : ''}
  </section>`;
}

function eventRow(e, soon = false) {
  const line = soon ? shortDay(e.startsAt) : eventStage(e);
  return `<div class="flex items-center gap-3 px-5 py-2.5 hover:bg-accent/40 max-md:px-4">
    ${tile(e.game.name, 36)}
    <div class="min-w-0 flex-1">
      <p class="flex items-start gap-2 text-sm font-semibold leading-tight">${e.logo ? `<span class="mt-px">${orgLogo(e.logo)}</span>` : ''}<span class="line-clamp-2">${esc(e.name)}</span></p>
      <p class="mt-0.5 text-xs text-muted-foreground">${esc(line)}</p>
    </div>
  </div>`;
}

// ---- Live now, as the site picks it (splitLive and liveRoom in lib/home.ts, simplified): one featured match, two cards, three rows ----
const top = live.filter((m) => 'sab'.includes(m.tier ?? 'x')).sort((a, b) => rank(a.tier) - rank(b.tier) || b.streams.length - a.streams.length);
const lead = top.find((m) => m.sides.some((s) => s.competitor.name === 'Team Spirit')) ?? top[0];
// Collin, 2026-12-16: "Can you show different teams for the main card that are a more notable color ... Spirit and Legion are both basically white".
// The drawing's featured card can hold three matches (a switch picks; drawing only). The first is from the saved busy hour of Dec 7
// (fixtures/live-busy.json), the day after the rest of the page: Natus Vincere's yellow against Aurora's teal, at the PGL Major.
const FEATURED = [
  { key: 'navi', label: 'NAVI vs Aurora', m: read('fixtures/live-busy.json').matches.find((m) => m.id === 1817172) },
  { key: 'pgm', label: 'PGM vs Huntsmen', m: live.find((m) => m.id === 1834876) },
  { key: 'spirit', label: 'Spirit vs LEGION', m: lead },
].filter((f) => f.m);
const cards = top.filter((m) => m !== lead).slice(0, 2);
const low = live.filter((m) => !top.includes(m));
const rows = low.slice(0, 3);
const behind = [...top.filter((m) => m !== lead && !cards.includes(m)), ...low.slice(3)];
const byGame = Object.entries(behind.reduce((t, m) => ({ ...t, [GAMES[m.game.name].label]: (t[GAMES[m.game.name].label] ?? 0) + 1 }), {}));
const restPhone = live.filter((m) => m !== lead);
const byGamePhone = Object.entries(restPhone.reduce((t, m) => ({ ...t, [GAMES[m.game.name].label]: (t[GAMES[m.game.name].label] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
const counts = live.reduce((t, m) => ({ ...t, [m.game.name]: (t[m.game.name] ?? 0) + 1 }), {});
const tabs = ['Counter-Strike', 'LoL', 'Dota 2', 'Valorant', 'Call of Duty', 'Overwatch', 'Rocket League', 'Rainbow 6 Siege', 'PUBG'];
const days = [-1, 0, 1, 2, 3].map((n) => ({ n, label: n === 0 ? 'Today' : dayLabel(new Date(NOW.getTime() + n * 86_400_000)) }));
const sprite = [...readFileSync(new URL('components/GameMark.tsx', root), 'utf8').matchAll(/<symbol id="g-[^"]+"[\s\S]*?<\/symbol>/g)].map((x) => x[0]).join('');

const html = `<!DOCTYPE html>
<html lang="en" class="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Scrim · Phase 11 drawing · home</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders:opsz,wght@10..72,100..900&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">
<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
<style type="text/tailwindcss">
  /* shadcn/ui's tokens, set to the site's own dark colours (cool ink, a touch less blue than Phase 9). Dark only. */
  @theme {
    --color-background: oklch(0.155 0.011 250);
    --color-card: oklch(0.192 0.012 250);
    --color-muted: oklch(0.24 0.013 250);
    --color-accent: oklch(0.265 0.014 250);
    --color-border: oklch(1 0 0 / 0.085);
    --color-input: oklch(1 0 0 / 0.13);
    --color-foreground: oklch(0.97 0.004 250);
    --color-muted-foreground: oklch(0.71 0.014 250);
    --color-live: oklch(0.68 0.2 20);
    --color-brand: #e0283c;
    --color-fav: oklch(0.85 0.15 84);
    --font-sans: "Instrument Sans", ui-sans-serif, system-ui, sans-serif;
    --font-display: "Big Shoulders", "Instrument Sans", sans-serif;
  }
  body { @apply bg-background text-foreground font-sans antialiased; }
</style>
<style>
  /* The game tiles, as the site draws them (app/globals.css, .gi). */
  .gi{--g:18px;--gc:oklch(.305 .018 240);--gg:#fff;--gr:transparent;flex:none;display:inline-grid;place-items:center;width:var(--g);height:var(--g);border-radius:30%;background:linear-gradient(oklch(1 0 0 / .14),oklch(1 0 0 / 0) 55%),var(--gc);color:var(--gg);fill:currentColor;box-shadow:inset 0 0 0 1px var(--gr),inset 0 -1px 0 oklch(0 0 0 / .2)}
  .gi svg{width:62%;height:62%}
  .gi b{font:900 calc(var(--g) * .44)/1 "Big Shoulders",sans-serif;letter-spacing:.01em}
  .gi.lite{--gg:oklch(.2 .03 258)}
  .gi.cs2{--gc:oklch(.57 .125 78)}.gi.lol{--gc:oklch(.55 .085 222)}.gi.dota2{--gc:oklch(.535 .17 30)}.gi.val{--gc:oklch(.77 .13 0)}
  .gi.cod{--gc:oklch(.73 .07 112)}.gi.ow{--gc:oklch(.77 .15 52)}.gi.rl{--gc:oklch(.75 .12 248)}.gi.r6{--gc:oklch(.8 .012 250)}
  .gi.pubg{--gc:oklch(.3 .02 85);--gg:oklch(.87 .16 92);--gr:oklch(.87 .16 92 / .55)}
  /* The team light kept from Phase 9, quieter: each team's colour from its own side. Behind the content (the cards are isolated). */
  .team-light{z-index:-2;background:radial-gradient(55% 90% at 0% 45%,color-mix(in oklab,var(--c1,transparent) 32%,transparent),transparent 72%),radial-gradient(55% 90% at 100% 45%,color-mix(in oklab,var(--c2,transparent) 32%,transparent),transparent 72%)}
  /* Phase 9's lit edge (app/globals.css, .wash), back on the live cards (Collin, 2026-12-16): the border takes each team's colour
     from its own side, fading to the plain line in the middle. On the stacked cards it runs top to bottom. Brighter on hover. */
  .rim{--rim:34%;--ln:oklch(1 0 0 / .085);--ln2:oklch(1 0 0 / .17);border-color:transparent;transition:--c1 .9s ease,--c2 .9s ease;
    background:linear-gradient(var(--color-card),var(--color-card)) padding-box,linear-gradient(100deg,color-mix(in oklab,var(--c1,var(--ln2)) var(--rim),var(--ln2)),var(--ln) 34% 66%,color-mix(in oklab,var(--c2,var(--ln2)) var(--rim),var(--ln2))) border-box}
  .rim.v{background:linear-gradient(var(--color-card),var(--color-card)) padding-box,linear-gradient(180deg,color-mix(in oklab,var(--c1,var(--ln2)) var(--rim),var(--ln2)),var(--ln) 45% 55%,color-mix(in oklab,var(--c2,var(--ln2)) var(--rim),var(--ln2))) border-box}
  .rim:hover{--rim:62%}
  /* Phase 9's weave, on the featured card only (Collin, 2026-12-16): a fine 4px grid the light shows through, clear over the middle. */
  .weave::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;background:repeating-linear-gradient(90deg,oklch(1 0 0 / .05) 0 1px,transparent 1px 4px),repeating-linear-gradient(0deg,oklch(1 0 0 / .05) 0 1px,transparent 1px 4px);-webkit-mask-image:radial-gradient(62% 85% at 50% 50%,transparent 25%,#000 100%);mask-image:radial-gradient(62% 85% at 50% 50%,transparent 25%,#000 100%)}
  /* Tried for Collin (2026-12-16): the same edge on the smaller rows. Each team's colour as a 2px edge at its own end of the row,
     with a faint light running in from it. A team with no colour in its logo leaves its end plain. */
  .edge{position:relative}
  .edge::before,.edge::after{content:"";position:absolute;top:0;bottom:0;width:64px;pointer-events:none}
  .edge::before{left:0;background:linear-gradient(90deg,color-mix(in oklab,var(--c1,transparent) 75%,transparent) 0 2px,color-mix(in oklab,var(--c1,transparent) 13%,transparent) 2px,transparent)}
  .edge::after{right:0;background:linear-gradient(270deg,color-mix(in oklab,var(--c2,transparent) 75%,transparent) 0 2px,color-mix(in oklab,var(--c2,transparent) 13%,transparent) 2px,transparent)}
  /* Collin, 2026-12-16: "Live only for sure". A row that is not live has no edges. */
  .edge:not([data-live])::before,.edge:not([data-live])::after{display:none}
  /* The team's colour behind its logo (app/globals.css, .duel .side .lg): a soft halo, and on the featured card a floor light under it. */
  .halo{position:relative;isolation:isolate;display:inline-grid;place-items:center;--c:var(--c1,transparent)}
  .halo[data-side="2"]{--c:var(--c2,transparent)}
  .halo::before{content:"";position:absolute;z-index:-1;inset:-38%;border-radius:50%;pointer-events:none;background:radial-gradient(closest-side,color-mix(in oklab,var(--c) 40%,transparent),transparent)}
  .halo.big::before{inset:-34%;background:radial-gradient(closest-side,color-mix(in oklab,var(--c) 38%,transparent),transparent)}
  .halo.big::after{content:"";position:absolute;z-index:-1;left:-8%;right:-8%;bottom:-15%;height:20%;border-radius:50%;pointer-events:none;background:radial-gradient(closest-side,color-mix(in oklab,var(--c) 60%,transparent),transparent)}
  /* Collin, 2026-12-16: "On the other live rows, I don't want the color behind the logos, just coming off the edges".
     No halo in the rows (Also live, the schedule); the featured card and the live cards keep theirs. */
  .edge .halo::before{display:none}
  /* Collin, 2026-12-16 ("Let's see what this looks like on the live rows also"): the featured card's team light on the live rows,
     each team's colour coming in from its own end. A team with no colour leaves its end plain. The weave stays on the featured card only. */
  .edge[data-live]{background-image:radial-gradient(38% 170% at 0% 50%,color-mix(in oklab,var(--c1,transparent) 24%,transparent),transparent 75%),radial-gradient(38% 170% at 100% 50%,color-mix(in oklab,var(--c2,transparent) 24%,transparent),transparent 75%)}
  /* A strip that scrolls sideways shows no scroll bar. */
  .noscroll{scrollbar-width:none}.noscroll::-webkit-scrollbar{display:none}
  /* Phone: the two teams of a schedule row are stacked, so each team's colour comes in at the start of its own line:
     team 1 on the top half of the left edge, team 2 on the bottom half. */
  @media (max-width:767px){
    .edge::before,.edge::after{left:0;right:auto;width:56px}
    .edge::before{top:0;bottom:50%}
    .edge::after{top:50%;bottom:0;background:linear-gradient(90deg,color-mix(in oklab,var(--c2,transparent) 75%,transparent) 0 2px,color-mix(in oklab,var(--c2,transparent) 13%,transparent) 2px,transparent)}
    .edge[data-live]{background-image:radial-gradient(48% 75% at 0% 25%,color-mix(in oklab,var(--c1,transparent) 22%,transparent),transparent 75%),radial-gradient(48% 75% at 0% 75%,color-mix(in oklab,var(--c2,transparent) 22%,transparent),transparent 75%)}
  }
  /* The drawing's switch for the featured card's teams. */
  ${FEATURED.map((f) => `html:not([data-feat="${f.key}"]) [data-feat="${f.key}"]{display:none}`).join('\n  ')}
  .inv{filter:brightness(0) invert(.94)}
  @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">${sprite}</svg>

<header class="border-b border-border">
  <div class="mx-auto flex h-16 max-w-[1296px] items-center gap-8 px-8 max-md:h-14 max-md:justify-between max-md:px-4">
    <a class="flex items-center gap-2.5 max-md:gap-2">
      <svg class="size-8 max-md:size-7" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#e0283c"/><path fill="#fff" d="M25 4.75H13A7 7 0 0 0 13 18.75H19A1.5 1.5 0 0 1 19 21.75H7V27.25H19A7 7 0 0 0 19 13.25H13A1.5 1.5 0 0 1 13 10.25H25z"/></svg>
      <span class="font-display text-[28px] font-extrabold leading-none tracking-tight">scrim</span>
    </a>
    <button class="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground md:hidden" aria-label="Search">${icon(I.search, 'size-5')}</button>
    <label class="relative flex h-10 w-[420px] items-center rounded-lg border border-input bg-card/60 pl-10 pr-3 text-sm text-muted-foreground shadow-xs max-md:hidden">
      <span class="absolute left-3.5">${icon(I.search)}</span>
      <span class="flex-1">Search teams, players, events</span>
      <kbd class="rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[11px] text-muted-foreground">/</kbd>
    </label>
  </div>
  <nav class="mx-auto max-w-[1296px] px-8 pb-3 max-md:overflow-x-auto max-md:px-4 noscroll">
    <div class="inline-flex h-10 items-center gap-1 rounded-lg bg-muted/60 p-1 text-sm font-medium max-md:w-max">
      <button class="h-8 rounded-md bg-background px-3 text-foreground shadow-sm">All games</button>
      ${tabs.map((name) => `<button class="flex h-8 items-center gap-1.5 rounded-md px-3 text-muted-foreground hover:text-foreground">${esc(GAMES[name].label)}${counts[name] ? `<span class="flex items-center gap-1 text-xs font-semibold text-live"><span class="size-1.5 rounded-full bg-live"></span>${counts[name]}</span>` : ''}</button>`).join('')}
    </div>
  </nav>
</header>

<main class="mx-auto grid max-w-[1296px] grid-cols-[minmax(0,1fr)_360px] items-start gap-8 px-8 pb-16 pt-8 max-lg:grid-cols-[minmax(0,1fr)] max-md:gap-8 max-md:px-4 max-md:pb-10 max-md:pt-5">
  <div class="flex min-w-0 flex-col gap-10 max-md:gap-8">
    <section>
      <h2 class="mb-4 flex items-center gap-3 font-display text-[32px] font-extrabold uppercase leading-none tracking-wide max-md:mb-3 max-md:text-[28px]">${dot('size-2.5')}Live now</h2>
      ${FEATURED.map((f) => `<div data-feat="${f.key}">${featured(f.m)}</div>`).join('')}
      <div class="mt-4 grid grid-cols-2 gap-4 max-md:hidden">${cards.map(liveCard).join('')}</div>
      <div class="mt-4 overflow-hidden rounded-xl border border-border bg-card shadow-sm max-md:hidden">
        <h3 class="px-5 pb-2 pt-4 font-display text-xl font-bold">Also live</h3>
        ${rows.map(alsoRow).join('')}
      </div>
      <button class="mt-3 flex h-12 w-full items-center gap-3 rounded-xl border border-border bg-card px-4 text-sm shadow-sm hover:bg-accent/40 md:hidden">
        <b class="shrink-0 font-display text-lg font-bold">${restPhone.length} more live</b>
        <span class="min-w-0 truncate text-muted-foreground">${byGamePhone.map(([g, n]) => `${esc(g)} ${n}`).join(' · ')}</span>
        <span class="ml-auto flex shrink-0 items-center gap-1 font-medium text-muted-foreground">Show${icon(I.down)}</span>
      </button>
      ${behind.length ? `<button class="mt-4 flex h-11 w-full items-center gap-3 rounded-xl border border-border bg-card px-5 text-sm shadow-sm hover:bg-accent/40 max-md:hidden">
        <b class="font-display text-lg font-bold">${behind.length} more live</b>
        <span class="text-muted-foreground">${byGame.map(([g, n]) => `${esc(g)} ${n}`).join(' · ')}</span>
        <span class="ml-auto flex items-center gap-1 font-medium text-muted-foreground">Show${icon(I.down)}</span>
      </button>` : ''}
    </section>

    <section>
      <div class="mb-4 flex items-end justify-between max-md:mb-3 max-md:flex-col max-md:items-stretch max-md:gap-3">
        <h2 class="font-display text-[32px] font-extrabold uppercase leading-none tracking-wide max-md:text-[28px]">Schedule</h2>
        <div class="inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-card p-1 text-sm font-medium max-md:grid max-md:grid-cols-5">
          ${days.map((d) => `<button class="h-8 rounded-md px-3 max-md:px-0 ${d.n === 0 ? 'bg-muted text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}">${esc(d.label)}</button>`).join('')}
        </div>
      </div>
      <div class="flex flex-col gap-4">${groups().map(eventCard).join('')}</div>
    </section>
  </div>

  <!-- Collin, 2026-12-17: the pane starts level with the featured card, not the Live now heading (32px heading + 16px gap). -->
  <aside class="sticky top-6 mt-12 flex flex-col gap-4 max-lg:static max-lg:mt-0">
    <section class="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <header class="px-5 pb-1 pt-5 max-md:px-4">
        <h2 class="font-display text-2xl font-bold leading-none">Events</h2>
      </header>
      <h3 class="px-5 pb-1 pt-3 text-xs font-medium uppercase tracking-wider text-muted-foreground max-md:px-4">Ongoing</h3>
      <div>${events.map((e) => eventRow(e)).join('')}</div>
      <h3 class="mt-2 border-t border-border/60 px-5 pb-1 pt-4 text-xs font-medium uppercase tracking-wider text-muted-foreground max-md:px-4">Upcoming</h3>
      <div class="pb-2">${upcoming.length ? upcoming.map((e) => eventRow(e, true)).join('') : '<p class="px-5 py-3 text-sm text-muted-foreground">None in the next two weeks</p>'}</div>
    </section>
  </aside>
</main>

<!-- The drawing's own switches. Not part of the design. -->
<div class="max-md:hidden fixed bottom-5 right-5 z-50 grid grid-cols-[auto_auto] items-center gap-x-2 gap-y-1.5 rounded-xl border border-dashed border-fav/60 bg-background/95 p-2 pl-3 text-xs shadow-lg">
  <span class="text-fav">Drawing only · featured card:</span>
  <span class="inline-flex rounded-lg bg-muted/60 p-0.5 font-medium" id="feat">
    ${FEATURED.map((f) => `<button class="h-7 rounded-md px-2.5" data-v="${f.key}">${esc(f.label)}</button>`).join('')}
  </span>
</div>
<script>
  const switcher = (id, key, first) => {
    const pick = (v) => { document.documentElement.dataset[key] = v; for (const b of document.querySelectorAll('#' + id + ' button')) b.className = 'h-7 rounded-md px-2.5 ' + (b.dataset.v === v ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'); };
    document.getElementById(id).addEventListener('click', (e) => { if (e.target.dataset.v) pick(e.target.dataset.v); });
    pick(new URLSearchParams(location.search).get(key) ?? first);
  };
  switcher('feat', 'feat', '${FEATURED[0].key}');
  // Inside phone.html's 360px frame: no scroll bar, so the page keeps the whole 360px (Windows draws a 17px one).
  if (window.self !== window.top) document.documentElement.style.scrollbarWidth = 'none';
</script>

<footer class="border-t border-border">
  <div class="mx-auto flex max-w-[1296px] justify-between px-8 py-6 text-xs text-muted-foreground max-md:flex-col max-md:gap-2 max-md:px-4">
    <span>Scores can run a few minutes behind the broadcast.</span><span>Source: PandaScore</span>
    <span>Rocket League shield: Psyonix, cut from <a class="underline">the original</a>, <a class="underline">CC BY-SA 4.0</a></span>
  </div>
</footer>

<script>
  // As the site does (lib/logo-tone.ts, simplified): each lit card takes its teams' main colours from their logos,
  // and a dark one-colour logo is flipped to light on the dark page.
  const tone = (img) => { try {
    const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data; let n = 0, r = 0, g = 0, b = 0, lum = 0, seen = 0, vivid = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; seen++; const [R, G, B] = [d[i], d[i + 1], d[i + 2]]; const mx = Math.max(R, G, B), mn = Math.min(R, G, B); lum += (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255; if (mx - mn > 36) { vivid++; n++; r += R; g += G; b += B; } }
    return { color: n > 8 ? 'rgb(' + [r, g, b].map((v) => Math.round(v / n)).join(',') + ')' : null, lum: seen ? lum / seen : 1, vivid: seen ? vivid / seen : 0 };
  } catch { return null; } };
  const load = (src) => new Promise((ok) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(tone(i)); i.onerror = () => ok(null); i.src = src; });
  for (const card of document.querySelectorAll('[data-c]')) card.dataset.c.split('|').forEach(async (src, k) => { if (!src) return; const t = await load(src); if (t?.color) card.style.setProperty(k ? '--c2' : '--c1', t.color); });
  for (const img of document.querySelectorAll('img[data-tone]')) { const go = () => { const t = tone(img); if (t && t.vivid < 0.12 && t.lum < 0.32) img.classList.add('inv'); }; img.complete ? go() : img.addEventListener('load', go); }
</script>
</body>
</html>
`;
writeFileSync(new URL('home.html', import.meta.url), html);
console.log(`home.html written | now ${NOW.toISOString()} | live ${live.length} (featured ${lead.sides.map((s) => s.competitor.name).join(' vs ')}, cards ${cards.length}, rows ${rows.length}, behind ${behind.length}) | schedule events ${groups().length} | events ${events.length}`);
