// Opens the built site in a headless browser and checks the home page the way a visitor would see it.
// Run from the project root, after "npm run build":
//   node scripts/browser-check.mjs [output-folder] [--pages | --load | --details | --busy | --around | --cs2 | --match]
// It starts the site on port 3210, drives Microsoft Edge through its debugging port, and then stops both.
// "--site=https://..." checks a deployed copy instead, with no server started here (Phase 8).
// "--pages" runs only the steps for the team, player, and event pages (17 on).
// "--load" runs only the step that measures the home page as it loads (24).
// "--match" runs only the steps for the match page and the way there and back (12 to 16).
// "--details" runs only the step for the draft, heroes, and kills of a finished Dota 2 game (26). It also asks OpenDota itself.
// "--busy" runs the load step (24) and the Live now step (27) with a saved busy hour, 19 live (fixtures/live-busy.json),
//   given to the test browser in place of what is live now. Step 27 always uses it; step 24 only with this switch.
// "--around" runs only the step for the stream before and after a match (29), with made-up times on real matches.
// "--cs2" runs only the step for the maps of a big finished CS2 match, from Cito (30). It does not ask Cito itself: Cito's free
//   plan is small, and the site keeps Cito's answers in its shared cache, so a run usually costs no Cito call at all.
// It writes screenshots (desktop, Events, one game, phone at 360px, search, following, match pages,
// team, player, and event pages) and prints:
//   - whether the event, team, and player pages show what the data says, for two events in two games,
//     with a standings table and a bracket, and whether every link into them works
//   - whether a live score changes on screen with no reload
//   - whether search finds a known team and a known player
//   - whether following a team survives a reload and reorders the home page (while following is switched on)
//   - whether a live match page plays its stream inside the page, and a finished one shows each game's result
//   - whether the way back from a match page keeps the chosen game and day
//   - everything the browser console reported
// Nothing is installed. It uses the Edge that ships with Windows and Node's built-in WebSocket.

import { spawn, execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const OUT = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'docs/evidence');
const LOAD_ONLY = process.argv.includes('--load');
const DETAILS_ONLY = process.argv.includes('--details');
const BUSY = process.argv.includes('--busy');
const AROUND_ONLY = process.argv.includes('--around');
const CS2_ONLY = process.argv.includes('--cs2');
// Only steps 12 to 16, the match page and the way there and back (Phase 12, 2026-12-27).
const MATCH_ONLY = process.argv.includes('--match');
// The home page only (steps 1 to 7, and 28), with no stream opened (Phase 12).
const HOME_ONLY = process.argv.includes('--home');
const PAGES_ONLY = process.argv.includes('--pages') || LOAD_ONLY || DETAILS_ONLY || BUSY || AROUND_ONLY || CS2_ONLY;
// Hide scores is switched off in the site for now (Phase 9b, HIDE_SCORES in lib/hide-scores.ts). Its parts of this check
// (step 22, and parts of steps 26 and 27) wait for it. Set this to true when it comes back.
const HIDE_SCORES = false;
// "Your teams" is off the home page for now (Collin, 2026-12-16; components/Home.tsx says how to bring it back). The parts of
// this check that look at its card wait for it; following is checked through the Follow buttons and the order of the page.
// Set this to true when it comes back.
const YOUR_TEAMS = false;
// Following is switched off for now (Collin, Phase 11: FOLLOWING in lib/use-following.ts). Steps 8, 9, 11 and 18 and a part
// of 28 follow and unfollow; while it is off, step 8 checks that a list saved earlier changes nothing instead, and every
// page opened is watched for a star or a Follow button. Set this to true when it comes back.
const FOLLOWING = false;
// "--site=<address>" checks a deployed copy instead of starting one here (Phase 8). The server's own log cannot be read
// from here then: its PandaScore calls are in the host's log.
const SITE_ARG = process.argv.find((a) => a.startsWith('--site='));
const REMOTE = !!SITE_ARG;
const SITE = REMOTE ? new URL(SITE_ARG.slice('--site='.length)).origin : 'http://127.0.0.1:3210';
const pandaCalls = () => serverLog.filter((l) => l.includes('[pandascore] GET')).length;
const counted = (n) => (REMOTE ? 'not visible from here (they are in the host\'s log)' : n);
const DEBUG_PORT = 9333;
const EDGE = process.env.EDGE_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A browser left open after a failure is the one the next run would talk to, with this run's errors still in it.
const killTree = (pid) => { if (process.platform !== 'win32') { try { process.kill(pid); } catch { /* already gone */ } return; } try { execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ } };
// The site's rule for showing a country as a flag (`flagOf` in lib/page-rules.ts, its NO_FLAG too), to check pages against the data.
const REGION = new Intl.DisplayNames(['en'], { type: 'region' });
const NO_FLAG = new Set(['AC', 'AN', 'BU', 'CQ', 'CS', 'DD', 'DY', 'EA', 'EZ', 'FX', 'HV', 'NH', 'QO', 'RH', 'SU', 'TA', 'TP', 'UK', 'VD', 'XA', 'XB', 'YD', 'YU', 'ZR', 'ZZ']);
const hasFlag = (code) => {
  if (!code || !/^[a-z]{2}$/i.test(code) || NO_FLAG.has(code.toUpperCase())) return false;
  try { const name = REGION.of(code.toUpperCase()); return !!name && name.toUpperCase() !== code.toUpperCase(); } catch { return false; }
};

await mkdir(OUT, { recursive: true });
const profile = await mkdtemp(path.join(tmpdir(), 'scrim-check-'));
const serverLog = [];
const server = REMOTE ? null : spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3210'], { stdio: ['ignore', 'pipe', 'pipe'] });
if (server) for (const s of [server.stdout, server.stderr]) s.on('data', (b) => serverLog.push(...String(b).split(/\r?\n/).filter(Boolean)));
// The browser runs in a throwaway profile, as a private window, with sign-in, sync and extensions switched off.
// Without those switches Edge signs the throwaway profile into the Windows user's Microsoft account, syncs their
// extensions into it, and opens the extensions' welcome tabs on top of the page under test.
// --mute-audio: streams play in it without a sound on the speakers (Collin, 2026-12-18). The page still sees an unmuted player.
const EDGE_FLAGS = [
  '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
  '--inprivate', '--disable-sync', '--disable-extensions', '--disable-features=msImplicitSignin,msEdgeSyncFre',
  '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
  '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', 'about:blank',
];
const edge = spawn(EDGE, EDGE_FLAGS, { stdio: 'ignore' });

// A part the check could not try (no live match with a stream just now, say) prints "NOT TESTED".
// Those are counted, so a run with gaps cannot pass for a full one: it ends with exit code 2.
let gaps = 0;
const say = console.log;
console.log = (...args) => { if (String(args[0]).includes('NOT TESTED')) gaps++; say(...args); };

const problems = []; // console errors and warnings, page exceptions, failed requests
const apiCalls = [];
let failed = false;
// While a stream site's player is on the page, what the console reports can come from that site and not from us.
// It is kept apart and printed, and it does not fail the check.
let playerOn = false;
const playerNoise = [];
// The check asks for a match that does not exist, on purpose. The browser reports those failed requests. They are kept apart too.
let expecting = null;
const expected = [];
// Set once every step is over. The server is stopped then, and a page still open may ask it for scores once more: not a fault.
let over = false;
const report = (text) => over ? 0 : (expecting?.test(text) ? expected : playerOn ? playerNoise : problems).push(text);

// Last resort: if the whole check runs longer than 12 minutes, stop everything it started and fail.
setTimeout(() => { console.log('CHECK FAILED: ran longer than 16 minutes'); killTree(edge.pid); server?.kill(); process.exit(1); }, 960_000).unref();

try {
  // Wait for the site and the browser.
  if (REMOTE) console.log(`CHECKING A DEPLOYED COPY: ${SITE}`);
  for (let i = 0; !REMOTE && i < 60 && !serverLog.some((l) => l.includes('Ready')); i++) await wait(250);
  if (serverLog.some((l) => l.includes('EADDRINUSE'))) throw new Error('port 3210 is in use: another copy of the site is running');

  // The data route must refuse a range the page never asks for. Refusing costs no PandaScore call.
  console.log('=== 0. The data route refuses ranges the page never asks for ===');
  const callsBefore = pandaCalls();
  for (const [what, query] of [['a day last January', 'from=2026-01-10T00:00:00Z&to=2026-01-11T00:00:00Z'], ['a ten-day range', `from=${new Date().toISOString()}&to=${new Date(Date.now() + 10 * 86_400_000).toISOString()}`], ['nonsense', 'from=abc&to=def']]) {
    const status = (await fetch(`${SITE}/api/matches?${query}`)).status;
    console.log(`  ${what}: HTTP ${status}`);
    if (status !== 400) throw new Error(`/api/matches accepted ${what}`);
  }
  for (const [what, url] of [['an events list that does not exist', '/api/events?when=later'], ['the Finished events list, gone since Phase 11', '/api/events?when=finished'], ['a one-letter search', '/api/search?q=a'], ['a 41-letter search', `/api/search?q=${'x'.repeat(41)}`], ['team numbers that are not numbers', '/api/following?teams=1669,abc'], ['31 teams at once', `/api/following?teams=${Array.from({ length: 31 }, (_, i) => i + 1).join(',')}`]]) {
    const status = (await fetch(SITE + url)).status;
    console.log(`  ${what}: HTTP ${status}`);
    if (status !== 400) throw new Error(`${url.split('?')[0]} accepted ${what}`);
  }
  console.log(`  PandaScore calls caused: ${counted(pandaCalls() - callsBefore)}`);

  let tab;
  for (let i = 0; i < 60 && !tab; i++) {
    tab = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
    if (!tab) await wait(250);
  }
  if (!tab) throw new Error('the browser did not start');

  // A very small client for the browser's debugging protocol.
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('could not connect to the browser')); });
  let seq = 0;
  const waiting = new Map();
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.id) { const w = waiting.get(msg.id); waiting.delete(msg.id); if (msg.error) w.no(new Error(msg.error.message)); else w.ok(msg.result); return; }
    const p = msg.params;
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(p.type)) report(`console.${p.type}: ${p.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300)}`);
    if (msg.method === 'Runtime.exceptionThrown') report(`exception: ${(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).slice(0, 300)}`);
    if (msg.method === 'Log.entryAdded' && ['error', 'warning'].includes(p.entry.level)) report(`${p.entry.source} ${p.entry.level}: ${p.entry.text.slice(0, 200)} ${p.entry.url ?? ''}`);
    if (msg.method === 'Network.requestWillBeSent' && p.request.url.startsWith(`${SITE}/api/`)) apiCalls.push({ t: Date.now(), url: p.request.url.replace(SITE, '').split('?')[0].replace(/\d+/g, ':id') });
    // Requests the check is holding back on purpose, to look at a page before its data arrives (step 23).
    // While a stand-in is set (step 22), the check answers those requests itself and lets the others through.
    if (msg.method === 'Fetch.requestPaused') {
      const body = standIn?.(p.request.url.split('?')[0]);
      if (body) send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'application/json' }], body: Buffer.from(body).toString('base64') }).catch(() => {});
      else if (standIn) send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
      else held.push(p.requestId);
    }
    // What a page load weighs, by kind of file, while step 24 is counting.
    if (weight && msg.method === 'Network.responseReceived') kinds.set(p.requestId, p.type);
    if (weight && msg.method === 'Network.loadingFinished') { const k = kinds.get(p.requestId) ?? 'Other'; weight[k] = (weight[k] ?? 0) + p.encodedDataLength; }
  };
  const held = [];
  let standIn = null; // (address) => the answer to give in place of the site's own, or null
  const kinds = new Map();
  let weight = null;
  // Every command gives up after 30 seconds, so a stuck browser fails the check instead of hanging it.
  const send = (method, params = {}) => new Promise((ok, no) => {
    const id = ++seq;
    const timer = setTimeout(() => { waiting.delete(id); no(new Error(`the browser did not answer ${method} within 30 s`)); }, 30_000);
    waiting.set(id, { ok: (v) => { clearTimeout(timer); ok(v); }, no: (e) => { clearTimeout(timer); no(e); } });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  const until = async (expression, what, ms = 20_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await wait(200)) if (await js(expression)) return;
    throw new Error(`timed out waiting for ${what}`);
  };
  const size = (width, height, mobile = false) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  const shot = async (name, full = false) => {
    const params = { format: 'png' };
    if (full) {
      // Logos further down load as they come into view, so scroll through the page first.
      // Waits up to 4 seconds for them. An image that never finishes is counted, not waited for.
      const slow = await js(`(async () => {
        const pause = (ms) => new Promise((r) => setTimeout(r, ms));
        for (let y = 0; y < document.body.scrollHeight; y += innerHeight) { scrollTo(0, y); await pause(200); }
        scrollTo(0, 0);
        for (let i = 0; i < 20 && [...document.images].some((im) => !im.complete); i++) await pause(200);
        await pause(600);
        return [...document.images].filter((im) => !im.complete).map((im) => im.currentSrc || im.src);
      })()`);
      if (slow.length) console.log(`  ${slow.length} image(s) had not finished loading: ${slow.slice(0, 3).join(', ')}`);
      const { cssContentSize: c } = await send('Page.getLayoutMetrics');
      Object.assign(params, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: c.width, height: Math.min(c.height, 6000), scale: 1 } });
    }
    const { data } = await send('Page.captureScreenshot', params);
    await writeFile(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
    console.log(`  saved ${name}.png`);
  };
  const settle = () => wait(2500); // images, logo colors, and the color fade
  // A long list starts with 10 rows and grows by 5 as its end comes near (Collin, 2026-12-28). Scrolls down a screen at a time to the page's end
  // and gives the rows counted after each change.
  const scrollToEnd = async (rows) => {
    const seen = [await js(rows)];
    await js('scrollTo(0, 0)');
    for (let i = 0; i < 80; i++) {
      await js('scrollBy(0, 700)');
      await wait(300);
      const n = await js(rows);
      if (n !== seen[seen.length - 1]) seen.push(n);
      if (await js('innerHeight + scrollY >= document.documentElement.scrollHeight - 2')) { await wait(600); const last = await js(rows); if (last === seen[seen.length - 1]) break; seen.push(last); }
    }
    await js('scrollTo(0, 0)');
    return seen;
  };
  // The word "tier" is kept off the site (Collin, 2026-12-09: "I don't think it's necessary for users to see"). The data keeps it for ordering.
  // Looks at the words on the page and at the names read out to screen readers.
  const noTier = async (where) => {
    const found = await js(`(() => {
      const said = [document.body.innerText, ...[...document.querySelectorAll('[aria-label], [title]')].map((e) => (e.getAttribute('aria-label') ?? '') + ' ' + (e.getAttribute('title') ?? ''))];
      return said.join(' \\n ').match(/.{0,30}\\btiers?\\b.{0,30}/i)?.[0] ?? null;
    })()`);
    if (found) throw new Error(`${where} shows the word "tier": "${found.trim()}"`);
    console.log(`  no "tier" on ${where}`);
  };
  // Guard: the page under test must be the only tab, and visible. A hidden page stops refreshing, which would fake a failure.
  const guard = async (label) => {
    const tabs = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json()).then((l) => l.filter((t) => t.type === 'page').map((t) => t.url.slice(0, 70)));
    const visible = await js('document.visibilityState');
    if (tabs.length !== 1 || visible !== 'visible') throw new Error(`after ${label}: the test page is ${visible} and ${tabs.length} tabs are open (${tabs.join(', ')}). The browser opened something on its own.`);
  };

  // A real mouse click in the middle of an element. The browser treats it as the visitor's own action,
  // and it lands on whatever is on top there, so it also proves nothing covers the thing being clicked.
  const tap = async (selector) => {
    // While a page opens, a part not drawn yet cannot be pressed (the stream's screen, for a third of a second). Two seconds at most.
    for (let i = 0; i < 20 && !(await js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return true; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })()`)); i++) await wait(100);
    const at = await js(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if (!at) throw new Error(`nothing on the page matches ${selector}`);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
  };
  const api = (url) => fetch(SITE + url).then((r) => r.json());
  // Phase 7c: a saved busy hour (19 live) is given to the test browser in place of what is live now. Only the answers
  // this browser receives are changed; the site and its data are not touched. Made by scripts/make-busy-live.mjs.
  // `alone`: the day lists are given empty too, so Live now holds the saved hour and nothing else. Since 2026-12-09 a real match
  // 15 minutes before its start or 10 minutes after its end joins Live now from today's list, which made step 27 depend on the hour.
  const busyLive = async (on, alone = false) => {
    if (!on) { standIn = null; await send('Fetch.disable'); return 0; }
    const saved = JSON.parse(await readFile('fixtures/live-busy.json', 'utf8'));
    const now = () => new Date().toISOString();
    standIn = (address) => (address.endsWith('/api/live') ? JSON.stringify({ ...saved, generatedAt: now() })
      : alone && address.endsWith('/api/matches') ? JSON.stringify({ source: 'PandaScore', generatedAt: now(), count: 0, matches: [] }) : null);
    await send('Fetch.enable', { patterns: [{ urlPattern: `${SITE}/api/live*` }, ...(alone ? [{ urlPattern: `${SITE}/api/matches*` }] : [])] });
    return saved.matches.length;
  };

  await Promise.all(['Page.enable', 'Runtime.enable', 'Log.enable', 'Network.enable'].map((m) => send(m)));
  // Following is switched off: a star or a Follow button on any page this check opens fails it. Each page watches from its
  // first moment, through every change of page inside it, and reports one as a console error (report() counts those).
  if (!FOLLOWING) await send('Page.addScriptToEvaluateOnNewDocument', { source: `new MutationObserver((_, o) => { if (!document.querySelector('.starbtn, .star, [aria-label^="Follow "]')) return; o.disconnect(); console.error('following is switched off, but a star or a Follow button is on ' + location.pathname); }).observe(document, { childList: true, subtree: true });` });

  // No list says "Show all" (Collin, 2026-12-17: lists show everything, grow as they scroll, or say "Show more").
  // Every page this check opens is watched for one, as for the stars above, and reports it as a console error.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `new MutationObserver((_, o) => { if (![...document.querySelectorAll('button')].some((b) => /^Show all/i.test(b.textContent.trim()))) return; o.disconnect(); console.error('a "Show all" button is on ' + location.pathname); }).observe(document, { childList: true, subtree: true });` });

  // "--pages" runs only the team, player, and event page steps (17 on). For working on those pages.
  if (!PAGES_ONLY) {
  if (!MATCH_ONLY) { // Steps 1 to 11.
  console.log('=== 1. Desktop, 1440 wide ===');
  await size(1440, 900);
  await send('Page.navigate', { url: SITE });
  await until(`!!document.querySelector('.s-live .hero, .s-live .empty') && !!document.querySelector('.sched .grp:not(.skel), .sched .empty') && !!document.querySelector('.s-events .erow, .s-events .quiet')`, 'the home page to show data');
  await settle();
  const facts = await js(`(() => {
    const q = (s) => document.querySelectorAll(s).length;
    const text = (s) => document.querySelector(s)?.innerText.replace(/\\s+/g, ' ').trim() ?? null;
    const brand = getComputedStyle(document.querySelector('.brand'));
    return {
      liveNote: text('.s-live .note'), featured: text('.hero:not(.up) .score'), featuredEvent: text('.hero:not(.up) .ev'), watch: document.querySelector('.hero:not(.up) > a.mlink')?.href ?? null,
      liveCards: q('.lc'), alsoLive: q('.s-live .low'), scheduleEvents: q('.sched .grp'), scheduleRows: q('.sched .row'), liveRows: q('.sched .row.live'),
      events: q('.erow'), tabs: q('.tab'), tabsWithLiveCount: q('.tab .n'), logos: q('.lg img'), initialsTiles: q('.lg.ini'), flippedLogos: q('.lg.inv'),
      colorOnFeatured: document.querySelector('.hero:not(.up)')?.getAttribute('style') ?? null,
      fontsLoaded: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.stretch).slice(0, 3), brandStretch: brand.fontStretch,
      railVisibleWithoutScrolling: document.querySelector('.rail').getBoundingClientRect().top < innerHeight,
      yourTeamsCard: !!document.querySelector('.s-teams'),
      scheduleSubLines: [...new Set([...document.querySelectorAll('.sched .grp-n > span')].map((s) => s.innerText.trim()))],
      sourceCredit: document.querySelector('.foot').innerText.includes('Source: PandaScore'),
    };
  })()`);
  for (const [k, v] of Object.entries(facts)) console.log(`  ${k}: ${JSON.stringify(v)}`);
  // Less wordy (Collin, 2026-12-16): no count or "updated" note over Live now, no Your teams card, and only the stage under an event's name.
  if (facts.liveNote) throw new Error(`Live now still has a note while the scores are fresh: "${facts.liveNote}"`);
  if (facts.yourTeamsCard !== YOUR_TEAMS) throw new Error(`the Your teams card is ${facts.yourTeamsCard ? 'on' : 'off'} the home page`);
  const wordy = facts.scheduleSubLines.find((s) => /\b(best of|first to)\b/i.test(s) || /^(CS2|LoL|Dota 2|Valorant|Call of Duty|Overwatch|Rocket League|R6 Siege|PUBG)\b/.test(s));
  if (wordy) throw new Error(`a schedule event says more than its stage under its name: "${wordy}"`);
  await noTier('the home page');
  await shot('home-desktop');
  await shot('home-desktop-full', true);

  await guard('step 1');
  // The light theme was checked here until the site became dark only (Collin, 2026-12-16).
  console.log('=== 2. Dark only, and Events in one pane: Ongoing, then Upcoming (Phase 11) ===');
  {
    // No light and dark switch. A browser that saved the light theme before still gets the dark page.
    const switches = await js(`document.querySelectorAll('.top .ib, .top [aria-label*="theme" i]').length`);
    await js(`localStorage.setItem('theme', 'light')`);
    await send('Page.reload');
    await until(`!!document.querySelector('.s-live .hero, .s-live .empty') && !!document.querySelector('.sched .grp:not(.skel), .sched .empty') && !!document.querySelector('.s-events .erow, .s-events .quiet')`, 'the home page after a reload');
    const scheme = await js(`getComputedStyle(document.documentElement).colorScheme`);
    const bg = await js(`getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()`);
    await js(`localStorage.removeItem('theme')`);
    console.log(`  a light and dark switch in the header: ${switches ? 'YES (bad)' : 'none'} | with "light" saved from before, the page is: ${scheme} (--bg ${bg})`);
    if (switches || scheme !== 'dark') throw new Error('the site can still be light');

    // Events is one pane (Collin, 2026-12-16: "all on one pane, with different sections ... get rid of the finished section").
    // Both sections against the site's own lists. Ongoing says each event's stage, never "N live"; Upcoming says the start date,
    // and leaves out an event still under way. (Ongoing's order is checked against the data in steps 8, 9 and 19.)
    // Upcoming is drawn only once its list is in (so nothing in the pane moves when the lists arrive).
    await until(`!document.querySelector('.s-events .eskel') && !!document.querySelector('.s-events [data-section=upcoming]')`, 'both sections of Events to arrive');
    const pane = await js(`(() => {
      const top = (e) => Math.round(e.getBoundingClientRect().top);
      const part = (name) => {
        const s = document.querySelector('.s-events [data-section=' + name + ']');
        if (!s) return null;
        return { title: s.querySelector('h3')?.innerText.trim() ?? '', top: top(s), quiet: s.querySelector('.quiet')?.innerText.trim() ?? null,
          rows: [...s.querySelectorAll('.erow')].map((r) => ({ id: Number(r.dataset.event), name: r.querySelector('b').innerText.trim(), line: r.querySelector('.eline')?.innerText.trim() ?? '' })) };
      };
      const card = document.querySelector('.s-events'), live = document.querySelector('.s-live h2');
      return { buttons: [...card.querySelectorAll('button')].map((b) => b.innerText.trim()), ongoing: part('ongoing'), upcoming: part('upcoming'), level: live ? top(card.querySelector('h2')) - top(live) : null };
    })()`);
    const { ongoing, upcoming } = pane;
    if (!ongoing || !upcoming) throw new Error('Events does not have both its sections');
    const list = (x) => (x.rows.length ? x.rows.slice(0, 3).map((r) => `${r.name}: ${r.line}`).join(' ; ') : `"${x.quiet}"`);
    console.log(`  tabs or other buttons in Events: ${pane.buttons.length ? pane.buttons.join(', ') + ' (bad)' : 'none'} | sections: ${ongoing.title} then ${upcoming.title}, in that order: ${ongoing.top < upcoming.top ? 'yes' : 'NO'}`);
    console.log(`  the Events title against Live now's: ${pane.level === null ? 'no Live now' : `${pane.level}px`}`);
    console.log(`  Ongoing: ${ongoing.rows.length} event(s) | ${list(ongoing)}`);
    console.log(`  Upcoming: ${upcoming.rows.length} event(s) | ${list(upcoming)}`);
    if (pane.buttons.length || !/^ongoing$/i.test(ongoing.title) || !/^upcoming$/i.test(upcoming.title) || ongoing.top >= upcoming.top) throw new Error('Events is not one pane with Ongoing above Upcoming');
    if (pane.level !== null && Math.abs(pane.level) > 1) throw new Error(`the Events title is ${pane.level}px off Live now's (Phase 12: one line)`);
    for (const [name, x] of [['Ongoing', ongoing], ['Upcoming', upcoming]]) if (!x.rows.length && !x.quiet) throw new Error(`the ${name} section is empty and says nothing`);
    // Ongoing: the stage only (Collin, 2026-12-16: "Remove the # live under the event"), also for an event with a match live now.
    const liveIn = new Set(((await api('/api/live')).matches ?? []).filter((m) => m.status === 'live').map((m) => m.event.id));
    const playing = ongoing.rows.filter((r) => liveIn.has(r.id));
    console.log(`    ${playing.length} of the ongoing events have a match live now, and say: ${playing.slice(0, 3).map((r) => `"${r.line}"`).join(', ') || '(none to look at)'}`);
    if (ongoing.rows.some((r) => !r.line || /\blive\b/i.test(r.line))) throw new Error('an ongoing event does not say its stage, or says how many matches are live');
    // Upcoming against the route's own rule, read again from the data it gives: the biggest events, starting within two weeks.
    const DAY = 86_400_000, now = Date.now();
    const ongoingIds = new Set(((await api('/api/events')).events ?? []).map((e) => e.id));
    const coming = (await api('/api/events?when=upcoming')).events ?? [];
    const bad = coming.find((e) => e.tier !== 's' || !e.startsAt || Date.parse(e.startsAt) - now > 14 * DAY);
    if (bad) throw new Error(`/api/events?when=upcoming gave ${bad.name}, which its rule leaves out`);
    const want = coming.filter((e) => !ongoingIds.has(e.id));
    const same = upcoming.rows.map((r) => r.id).join() === want.map((e) => e.id).join();
    console.log(`    the data gives ${coming.length} upcoming, ${coming.length - want.length} of them still under way | the section shows the rest, in its order: ${same ? 'yes' : `NO: ${want.map((e) => e.name).join(', ') || 'none'}`}`);
    if (!same) throw new Error('the Upcoming section does not show what the data gives');
    if (upcoming.rows.some((r) => !/^\w{3}, \w{3} \d{1,2}$/.test(r.line))) throw new Error('an upcoming event does not say only its start date');
    // A quiet fortnight has no upcoming event, and then no Upcoming row would be seen drawn. Two events under way are handed
    // to this test browser as upcoming instead, with made-up numbers and start dates in 2 and 3 days. A stand-in, said as one:
    // only the answers this browser receives are changed, not the site or its data.
    if (!upcoming.rows.length) {
      const base = ((await api('/api/events')).events ?? []).slice(0, 2);
      if (!base.length) console.log('  NOT TESTED: no upcoming event, and no event under way to stand in for one, so an Upcoming row was not seen drawn.');
      else {
        const fake = base.map((e, i) => ({ ...e, id: 900_000_000 + e.id, tier: 's', startsAt: new Date(Date.now() + (i + 2) * DAY).toISOString() }));
        standIn = (address) => (address.endsWith('/api/events') ? JSON.stringify({ source: 'PandaScore', generatedAt: new Date().toISOString(), count: fake.length, events: fake }) : null);
        await send('Fetch.enable', { patterns: [{ urlPattern: `${SITE}/api/events?when=upcoming*` }] });
        await send('Page.reload');
        await until(`document.querySelectorAll('.s-events [data-section=upcoming] .erow').length === ${fake.length}`, 'the stand-in upcoming events');
        const rows = await js(`[...document.querySelectorAll('.s-events [data-section=upcoming] .erow')].map((r) => ({ name: r.querySelector('b').innerText.trim(), line: r.querySelector('.eline').innerText.trim() }))`);
        console.log(`  Upcoming with a STAND-IN (${fake.length} events under way handed to the page as upcoming, starting in 2 and 3 days): ${rows.map((r) => `${r.name}: ${r.line}`).join(' ; ')}`);
        if (rows.some((r) => !/^\w{3}, \w{3} \d{1,2}$/.test(r.line))) throw new Error('an upcoming event does not say only its start date');
        await js(`document.querySelector('.s-events').scrollIntoView({ block: 'nearest' })`);
        await shot('home-desktop-events-upcoming-standin');
        standIn = null;
        await send('Fetch.disable');
        await send('Page.reload');
        await until(`!!document.querySelector('.s-live .hero, .s-live .empty') && !!document.querySelector('.sched .grp:not(.skel), .sched .empty') && !!document.querySelector('.s-events .erow, .s-events .quiet')`, 'the home page after the stand-in');
      }
    }
    await noTier('Events');
    await js(`document.querySelector('.s-events').scrollIntoView({ block: 'nearest' })`);
    await shot('home-desktop-events');
  }

  console.log('=== 3. One game ===');
  const picked = await js(`(() => { const t = [...document.querySelectorAll('.tab')].find((b) => b.querySelector('.n')) ?? document.querySelectorAll('.tab')[1]; t.click(); return t.innerText.replace(/\\s+/g, ' ').trim(); })()`);
  await settle();
  console.log(`  clicked the tab: ${picked} | pressed tab now: ${await js(`document.querySelector('.tab[aria-pressed=true]').innerText.trim()`)}`);
  console.log(`  schedule events: ${await js(`document.querySelectorAll('.sched .grp').length`)} | every schedule event is that game: ${await js(`(() => { const g = document.querySelector('.tab[aria-pressed=true]').dataset.game; return [...document.querySelectorAll('.sched .grp')].every((e) => e.dataset.game === g); })()`)}`);
  await shot('home-desktop-one-game');
  await js(`document.querySelector('.tab').click()`);

  await guard('step 3');
  // Every tier is listed, with no switch (Collin, 2026-12-08: "Just one less button to press").
  console.log('=== 4. Tomorrow, every tier ===');
  if (await js(`!!document.querySelector('.sched .sw')`)) throw new Error('the schedule still has a switch for smaller events');
  await js(`document.querySelectorAll('.day')[2].click()`);
  await until(`!!document.querySelector('.sched .grp:not(.skel), .sched .empty')`, 'tomorrow to load');
  await settle();
  console.log(`  day: ${await js(`document.querySelector('.day[aria-pressed=true]').innerText`)} | events: ${await js(`document.querySelectorAll('.sched .grp').length`)} | rows: ${await js(`document.querySelectorAll('.sched .row').length`)} | rows with a start time: ${await js(`document.querySelectorAll('.sched .row.up').length`)}`);
  // The first rows only, then more as the page scrolls, to the last match of the day.
  {
    const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() + 1); const to = new Date(from); to.setDate(to.getDate() + 1);
    const want = (await api(`/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`)).matches.filter((m) => m.sides.length && m.status !== 'canceled' && m.status !== 'postponed').length;
    const grown = await scrollToEnd(`document.querySelectorAll('.sched .row').length`);
    console.log(`  rows drawn as the page scrolls down: ${grown.join(' → ')} | the data has ${want}`);
    if (grown.at(-1) !== want) throw new Error(`scrolled to its end, tomorrow shows ${grown.at(-1)} of ${want} matches`);
    if (want > 25 && grown[0] > 20) throw new Error(`tomorrow drew ${grown[0]} rows before the page was scrolled`);
  }
  await noTier("tomorrow's schedule");
  await shot('home-desktop-tomorrow-full', true);
  await js(`document.querySelectorAll('.day')[1].click()`);

  console.log('=== 5. Phone, 360 wide ===');
  await size(360, 780, true);
  await settle();
  const phone = await js(`({ pageWidth: document.documentElement.scrollWidth, screenWidth: innerWidth, widest: [...document.querySelectorAll('main *')].reduce((m, e) => Math.max(m, Math.round(e.getBoundingClientRect().right)), 0) })`);
  console.log(`  page width ${phone.pageWidth}px on a ${phone.screenWidth}px screen | sideways scrolling: ${phone.pageWidth > phone.screenWidth ? 'YES (bad)' : 'none'}`);
  await shot('home-phone-360');
  await shot('home-phone-360-full', true);
  const swipe = await js(`(() => {
    const g = document.querySelector('.hero:not(.up) .gms');
    if (!g) return null;
    g.scrollIntoView({ block: 'center' });
    const r = g.getBoundingClientRect();
    // 8px inside the games' own left edge: since Phase 11 a short series sits centred and does not reach the screen's edge.
    const hit = document.elementFromPoint(Math.max(r.left + 8, 1), r.top + r.height / 2);
    return { onGames: !!hit?.closest('.gms'), hit: hit?.className || hit?.tagName, wider: g.scrollWidth > g.clientWidth };
  })()`);
  if (!swipe) console.log('  no featured match, so swiping along its games was not tested');
  else console.log(`  featured card's games: ${swipe.wider ? 'WIDER than the card (bad)' : 'fit the screen'} | a tap on them lands on: ${swipe.onGames ? 'the games' : swipe.hit}`);
  // Since Phase 12 the games share the card's width, however many, so none scroll and a tap on them opens the match like the rest of the card.
  if (swipe?.wider) throw new Error('on a phone, the games of the featured card are wider than it');
  await size(1440, 900);

  await guard('step 5');
  console.log('=== 6. A live score changes with no reload ===');
  // The page asks /api/live again every 30 seconds. From now on, add 1 to one live score in what it receives,
  // the way a real score change would arrive. Then watch the screen. A marker on the page proves it never reloaded.
  const before = await js(`(() => {
    // A live match: the featured card when it is live, a live card, or a row of the smaller live matches. Not the "Up next" card.
    const el = document.querySelector('.s-live :is(.hero:not(.up), .lc, .low)[data-match]');
    if (!el) return null;
    const id = Number(el.dataset.match), read = () => [...document.querySelectorAll('.s-live [data-match="' + id + '"] :is(.big b, .pl)')].map((b) => b.innerText).join(' ');
    window.__marker = 'same page'; window.__read = read; window.__calls = 0;
    const real = window.__realFetch = window.fetch;
    window.fetch = async (...args) => {
      const res = await real(...args);
      if (!String(args[0]).includes('/api/live')) return res;
      window.__calls++;
      const body = await res.json();
      const m = body.matches.find((x) => x.id === id);
      if (m) m.sides[0].score += 1;
      return new Response(JSON.stringify(body), { status: res.status, headers: { 'content-type': 'application/json' } });
    };
    return { id, name: el.querySelector('h3, .nm')?.innerText.trim(), score: read(), row: ([...document.querySelectorAll('.sched [data-match="' + id + '"] .pl')].map((b) => b.innerText).join(' ') || null) ?? null };
  })()`);
  if (!before) {
    console.log('  No match is live right now, so this could not be tested.');
  } else {
    const started = Date.now();
    console.log(`  watching match ${before.id} (${before.name}) | on screen now: ${before.score}${before.row ? ` | schedule row: ${before.row}` : ''}`);
    await until(`window.__read() !== ${JSON.stringify(before.score)}`, 'the score to change on screen', 45_000);
    const after = await js(`({ score: window.__read(), row: ([...document.querySelectorAll('.sched [data-match="${before.id}"] .pl')].map((b) => b.innerText).join(' ') || null) ?? null, marker: window.__marker, navigations: performance.getEntriesByType('navigation').length, calls: window.__calls })`);
    console.log(`  after ${((Date.now() - started) / 1000).toFixed(0)} s: ${after.score}${after.row ? ` | schedule row: ${after.row}` : ''}`);
    console.log(`  page reloaded: ${after.marker === 'same page' && after.navigations === 1 ? 'no' : 'YES (bad)'} | refreshes of live data seen: ${after.calls}`);
    // The number that changed swells and glows for a moment (Phase 9d), in Live now and in its schedule row.
    const popped = await js(`({ live: !!document.querySelector('.s-live [data-match="${before.id}"] .pop'), row: !!document.querySelector('.sched [data-match="${before.id}"] .pop'), others: document.querySelectorAll('.pop').length })`);
    console.log(`  the changed number popped: in Live now ${popped.live ? 'yes' : 'NO'}${after.row ? ` | in its schedule row ${popped.row ? 'yes' : 'NO'}` : ''} | numbers popping on the page: ${popped.others}`);
    if (!popped.live) throw new Error('a live score changed without its pop');
  }

  await js(`if (window.__realFetch) window.fetch = window.__realFetch`); // stop changing the score

  await guard('step 6');
  console.log('=== 7. Search finds a known team and a known player ===');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const key = async (name, code, vk) => { for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: name, code, windowsVirtualKeyCode: vk }); };
  await js(`document.activeElement?.blur()`);
  await key('/', 'Slash', 191);
  console.log(`  pressing "/" puts the cursor in the search box: ${await js(`document.activeElement === document.querySelector('.search input')`)}`);
  // Types into the search box the way a visitor does, waits for the answer, and reads the rows.
  const lookUp = async (text) => {
    await js(`(() => { const i = document.querySelector('.search input'); i.focus(); i.select(); })()`);
    await send('Input.insertText', { text });
    await wait(500);
    await until(`document.querySelector('.results')?.getAttribute('aria-busy') === 'false'`, `search results for "${text}"`, 25_000);
    return js(`({
      said: document.querySelector('.results > .quiet')?.innerText ?? null,
      rows: [...document.querySelectorAll('.results .trow')].map((r) => ({
        kind: r.dataset.team ? 'team' : r.dataset.player ? 'player' : 'event', id: Number(r.dataset.team ?? r.dataset.player ?? r.dataset.event),
        name: r.querySelector('.tinfo b').innerText, about: r.querySelector('.tinfo > span').innerText,
      })),
    })`);
  };
  const names = (found, kind) => found.rows.filter((r) => r.kind === kind).map((r) => `${r.name} (${r.about})`).join(' | ') || 'none';
  for (const [text, kind, id, who] of [['team spirit', 'team', 1669, 'Team Spirit in Dota 2'], ['team spirit', 'team', 124523, 'Spirit in CS2'], ['navi', 'team', 3216, 'Natus Vincere in CS2'], ['navi', 'team', 1699, 'Natus Vincere in Dota 2'], ['s1mple', 'player', 17541, 's1mple'], ['yatoro', 'player', 30258, 'Yatoro']]) {
    const found = await lookUp(text);
    const hit = found.rows.find((r) => r.kind === kind && r.id === id);
    console.log(`  "${text}" finds ${who}: ${hit ? `yes, as "${hit.name}" (${hit.about})` : 'NO'}`);
    if (!hit) throw new Error(`search for "${text}" did not find ${who}. It showed teams: ${names(found, 'team')}; players: ${names(found, 'player')}; message: ${found.said}`);
    if (id === 1669) {
      console.log(`    all teams shown: ${names(found, 'team')}`);
      await settle();
      await shot('search-desktop');
      // The open search box stays in its place in the header: right of the logo, and its results clear of the logo too.
      const place = await js(`(() => {
        const r = (s) => document.querySelector(s).getBoundingClientRect();
        const brand = r('.brand'), box = r('.searchbox'), results = r('.results'), input = r('.search input');
        return { clear: box.left >= brand.right && results.left >= brand.right, sameLine: input.top < brand.bottom && input.bottom > brand.top, box: Math.round(box.left) + 'px from the left', brand: Math.round(brand.right) + 'px' };
      })()`);
      console.log(`    the open search box sits right of the logo, on the same line: ${place.clear && place.sameLine ? 'yes' : 'NO (bad)'} (box starts ${place.box}, logo ends at ${place.brand})`);
      if (!place.clear || !place.sameLine) throw new Error('the open search box is out of place and covers the logo');
    }
    if (id === 17541) console.log(`    all players shown: ${names(found, 'player')}`);
  }
  const nothing = await lookUp('zzqqxx');
  console.log(`  a search with no match says: ${JSON.stringify(nothing.said)}`);
  await key('Escape', 'Escape', 27);
  await wait(150);
  console.log(`  Esc closes the results: ${await js(`!document.querySelector('.results')`)} | what was typed is kept: ${await js(`document.querySelector('.search input').value === 'zzqqxx'`)}`);
  // Closed by a tap somewhere else, the results come back with a tap on the box. The cursor never left it.
  await lookUp('team spirit');
  await js(`document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))`);
  await wait(150);
  const closedByTap = await js(`!document.querySelector('.results')`);
  await js(`document.querySelector('.search').click()`);
  await until(`!!document.querySelector('.results .trow')`, 'the results to come back after a tap on the search box');
  console.log(`  a tap elsewhere closes the results: ${closedByTap} | a tap on the box brings them back: true`);
  if (!closedByTap) throw new Error('a tap outside the search box did not close the results');
  await key('Escape', 'Escape', 27);

  await guard('step 7');
  if (!HOME_ONLY) { // Steps 8 to 11. (Not indented, as `if (!PAGES_ONLY)` above.)
  console.log(FOLLOWING ? '=== 8. Your games come first: follow a Dota 2 team and a CS2 team ===' : '=== 8. Following is switched off: no star or Follow button, and a list saved earlier changes nothing ===');
  // Games are not followed directly since Phase 9b: a followed team brings its game first. Team Spirit plays Dota 2, NAVI (3216) CS2.
  const MINE = [{ name: 'Dota 2', label: 'Dota 2', team: 1669, search: 'team spirit' }, { name: 'Counter-Strike', label: 'CS2', team: 3216, search: 'natus vincere' }];
  // The page from top to bottom, each item with its game: tabs, featured card and live cards, "Also live", the schedule, Events.
  // Game labels are read as written in the page, not as styled.
  const layout = () => js(`(async () => {
    const [live, events] = await Promise.all([
      fetch('/api/live').then((r) => r.json()).then((b) => b.matches),
      fetch('/api/events').then((r) => r.json()).then((b) => b.events),
    ]);
    const match = new Map(live.map((m) => [m.id, m]));
    const eventGame = new Map(events.map((e) => [e.id, e.game.name]));
    const teams = (m) => (m ? m.sides.map((s) => s.competitor.name).join(' vs ') : '?');
    return {
      tabs: [...document.querySelectorAll('.tab')].slice(1).map((t) => ({ id: t.firstChild.textContent.trim(), name: t.firstChild.textContent.trim(), game: t.firstChild.textContent.trim() })),
      cards: [...document.querySelectorAll('.s-live .hero:not(.up), .s-live .lc')].map((el) => { const m = match.get(Number(el.dataset.match)); return { id: Number(el.dataset.match), game: el.querySelector('.gm .vh').innerText.trim(), name: teams(m), tier: m?.tier ?? null }; }),
      also: [...document.querySelectorAll('.s-live .low')].map((el) => { const m = match.get(Number(el.dataset.match)); return { id: Number(el.dataset.match), game: m?.game.name ?? '?', name: teams(m) }; }),
      schedule: [...document.querySelectorAll('.sched .grp[data-event]')].map((el) => ({ id: Number(el.dataset.event), game: el.dataset.game, name: el.querySelector('.grp-n b').textContent, live: !!el.querySelector('.row.live') })),
      events: [...document.querySelectorAll('.s-events .erow')].map((el) => ({ id: Number(el.dataset.event), game: eventGame.get(Number(el.dataset.event)) ?? '?', name: el.querySelector('b').textContent })),
      suggested: [...document.querySelectorAll('.s-teams [data-suggest]')].map((el) => ({ id: Number(el.dataset.suggest), game: el.querySelector('.tinfo > span').textContent.trim(), name: el.querySelector('.tinfo b').textContent })), // empty while Your teams is off
      liveInMine: live.filter((m) => m.status === 'live' && m.sides.length === 2 && ${JSON.stringify(MINE.map((g) => g.name))}.includes(m.game.name)).length,
    };
  })()`);
  const mine = (x) => MINE.some((g) => g.name === x.game || g.label === x.game);
  // True when nothing that fails the test sits above something that passes it.
  const comesFirst = (list, is) => { const other = list.findIndex((x) => !is(x)); return other === -1 || !list.slice(other).some(is); };
  const brief = (list, n = 4) => list.slice(0, n).map((x) => `${x.name} (${x.game}${x.live ? ', live' : ''})`).join(' ; ') || 'none';
  const yesNo = (checks) => Object.entries(checks).map(([what, ok]) => `${what} ${ok ? 'yes' : 'NO'}`).join(' | ');
  const follow = async (g) => {
    const found = await lookUp(g.search);
    if (!found.rows.some((r) => r.kind === 'team' && r.id === g.team)) throw new Error(`search for "${g.search}" did not list team ${g.team} (${g.label})`);
    await js(`document.querySelector('.results [data-team="${g.team}"] .chip').click()`);
    await until(`document.querySelector('.results [data-team="${g.team}"] .chip')?.getAttribute('aria-pressed') === 'true'`, `the Follow button of team ${g.team} to say Following`);
    if (YOUR_TEAMS) await until(`!!document.querySelector('.s-teams [data-follow="team-${g.team}"]')`, `team ${g.team} to appear in Your teams`);
    await key('Escape', 'Escape', 27);
  };
  // Unfollows them all the way they were followed: search, and the Follow button again. (From Your teams while it was on the page.)
  const unfollowAll = async () => {
    for (const g of MINE) {
      await lookUp(g.search);
      await js(`document.querySelector('.results [data-team="${g.team}"] .chip').click()`);
      await until(`document.querySelector('.results [data-team="${g.team}"] .chip')?.getAttribute('aria-pressed') === 'false'`, `the Follow button of team ${g.team} to turn off`);
      await key('Escape', 'Escape', 27);
    }
  };

  const plain = await layout();
  console.log(`  nothing followed: featured ${brief(plain.cards, 1)} | tabs ${plain.tabs.slice(0, 4).map((t) => t.name).join(', ')}`);
  console.log(`    schedule: ${brief(plain.schedule, 5)}`);
  const order = (l) => [l.tabs, l.cards, l.also, l.schedule, l.events].map((list) => list.map((x) => x.id).join()).join(' / ');
  const members = (l) => [l.cards, l.also, l.schedule, l.events].map((list) => list.map((x) => x.id).sort().join()).join(' / ');
  // What steps 9 and 11 read from the page.
  const state = () => js(`({
    featured: Number(document.querySelector('.hero:not(.up)')?.dataset.match ?? 0),
    featuredTeams: [...document.querySelectorAll('.hero:not(.up) h3')].map((h) => h.innerText.trim()).join(' vs ') || null,
    tabs: [...document.querySelectorAll('.tab')].slice(1, 5).map((t) => t.firstChild.textContent.trim()),
    firstBigEvent: document.querySelector('.s-events .erow b')?.innerText ?? null,
    firstScheduleEvents: [...document.querySelectorAll('.sched .grp')].slice(0, 3).map((g) => g.querySelector('.grp-n b').innerText),
    yourTeams: [...document.querySelectorAll('.s-teams [data-follow]')].map((r) => r.innerText.replace(/\\s+/g, ' ').trim()), // empty while Your teams is off
    stars: document.querySelectorAll('.s-live .starbtn[aria-pressed=true], .s-live .star, .sched .star').length,
    stored: localStorage.getItem('following'),
  })`);
  let target = null; // the team followed in step 9
  if (!FOLLOWING) {
    // Following is switched off (Phase 11, FOLLOWING in lib/use-following.ts). A list saved while it was on stays in the browser,
    // unread and unchanged: nothing comes first and no star shows. It stays saved for the rest of this check, so a star drawn
    // from it on any later page would be caught too (the watcher set up before step 1).
    const last = plain.events.at(-1);
    const list = JSON.stringify({
      teams: [{ id: 1669, name: 'Team Spirit', short: null, logo: null, logoDark: null, game: 'Dota 2' }, { id: 3216, name: 'Natus Vincere', short: 'NAVI', logo: null, logoDark: null, game: 'Counter-Strike' }],
      players: [],
      events: last ? [{ id: last.id, name: last.name, league: last.name, logo: null, game: last.game }] : [],
    });
    await js(`localStorage.setItem('following', ${JSON.stringify(list)})`);
    await send('Page.reload');
    await until(`!!document.querySelector('.s-live .hero, .s-live .empty') && !!document.querySelector('.sched .grp:not(.skel), .sched .empty') && !!document.querySelector('.s-events .erow, .s-events .quiet')`, 'the home page to show data after the reload');
    await wait(300);
    const kept = await layout();
    const marks = await js(`document.querySelectorAll('.starbtn, .star, [aria-label^="Follow "]').length`);
    console.log(`  a list saved earlier (Team Spirit, NAVI${last ? `, ${last.name}` : ''}): featured ${brief(kept.cards, 1)} | tabs ${kept.tabs.slice(0, 4).map((t) => t.name).join(', ')} | stars and Follow buttons on the page: ${marks}`);
    console.log(`    schedule: ${brief(kept.schedule, 5)}`);
    if (order(kept) === order(plain)) console.log('  the page is in the same order as with nothing saved: yes');
    else if (members(kept) !== members(plain)) console.log('  (a match started or ended meanwhile, so the order could not be compared)');
    else throw new Error('with following switched off, a list saved earlier still changed the order of the home page');
    const found = await lookUp('team spirit');
    const offered = await js(`document.querySelectorAll('.results .starbtn, .results [aria-label^="Follow "]').length`);
    await key('Escape', 'Escape', 27);
    const stored = await js(`localStorage.getItem('following')`);
    console.log(`  search for "team spirit": ${found.rows.length} results, ${offered} Follow buttons | the saved list left as it was: ${stored === list ? 'yes' : 'NO'}`);
    if (marks || offered) throw new Error('with following switched off, a star or a Follow button is on the home page or in search');
    if (stored !== list) throw new Error('with following switched off, the list saved earlier was changed');
  } else {
  // Following is switched on: the rest of step 8, and step 9. (Not indented, as `if (!PAGES_ONLY)` above.)
  for (const g of MINE) await follow(g);
  await wait(300);
  let yours = await layout();
  // The page reads live scores on its own clock. Give it one more look before calling the featured card wrong.
  if (yours.liveInMine && yours.cards[0] && !mine(yours.cards[0])) { await wait(2500); yours = await layout(); }
  console.log(`  followed Team Spirit (Dota 2) and NAVI (CS2): featured ${brief(yours.cards, 1)} | tabs ${yours.tabs.slice(0, 4).map((t) => t.name).join(', ')}`);
  console.log(`    schedule: ${brief(yours.schedule, 5)}`);
  const count = (list) => `${list.filter(mine).length} of ${list.length}`;
  console.log(`    in your games: live cards ${count(yours.cards)} | Also live ${count(yours.also)} | schedule events ${count(yours.schedule)} | Events ${count(yours.events)}`);
  if (YOUR_TEAMS) console.log(`    teams suggested before: ${brief(plain.suggested)} | now: ${brief(yours.suggested)}`);
  const checks = { tabs: comesFirst(yours.tabs, mine), 'live cards': comesFirst(yours.cards, mine), 'Also live': comesFirst(yours.also, mine), schedule: comesFirst(yours.schedule, mine), Events: comesFirst(yours.events, mine), ...(YOUR_TEAMS ? { 'suggested teams': comesFirst(yours.suggested, mine) } : {}) };
  console.log(`  nothing from another game sits above your games: ${yesNo(checks)}`);
  for (const [what, was, now] of [['schedule', plain.schedule, yours.schedule], ['live cards', plain.cards, yours.cards], ['Events', plain.events, yours.events]]) {
    const above = was.find((x, i) => !mine(x) && was.slice(i + 1).some(mine)); // the first item of another game that sat above one of yours
    if (!above) { console.log(`    ${what}: nothing from another game was above your games to begin with`); continue; }
    const place = (list) => list.findIndex((x) => x.id === above.id) + 1;
    console.log(`    ${what}: ${above.name} (${above.game}) was number ${place(was)}, and is now ${place(now) ? `number ${place(now)}` : 'further down'}, below ${now.filter(mine).length} of yours`);
  }
  const lead = yours.cards[0];
  if (yours.liveInMine) console.log(`  ${yours.liveInMine} live in your games, so the featured card is one of them: ${lead && mine(lead) ? 'yes' : 'NO'}${lead && mine(lead) && !['s', 'a', 'b'].includes(lead.tier) ? ` (a smaller match, ${lead.tier ?? 'no'}-tier, moved up from "Also live")` : ''}`);
  else console.log(`  nothing is live in your games right now, so another game fills the featured card: ${lead ? `${lead.name} (${lead.game})` : 'no bigger match is live at all'}`);
  if (Object.values(checks).includes(false) || (yours.liveInMine && !(lead && mine(lead)))) throw new Error('with a Dota 2 and a CS2 team followed, something from another game still sits above their games');
  await settle();
  await shot('your-games-desktop');

  await unfollowAll();
  await wait(300);
  const back = await layout();
  if (order(back) === order(plain)) console.log('  unfollowed both: the page is back in its first order: yes');
  else if (members(back) !== members(plain)) console.log('  unfollowed both: (a match started or ended meanwhile, so the order could not be compared)');
  else throw new Error('unfollowing the two teams did not put the page back in its first order');

  await guard('step 8');
  console.log('=== 9. Following: one tap, the home page reorders, and it survives a reload ===');
  const before8 = await state();
  console.log(`  before: featured ${before8.featuredTeams} (match ${before8.featured}) | tabs ${before8.tabs.join(', ')} | first event: ${before8.firstBigEvent} | saved list: ${before8.stored}`);

  // Pick a team to follow: one in a live match that is NOT the featured one, smaller events first.
  // If nothing else is live, pick a team from the last event in today's schedule.
  // If the schedule holds one event only, a team of the featured match itself: since Phase 9b a lone live match, even a
  // lower-tier one, is the featured card, so a quiet hour can have nothing else to pick. Its card then cannot be seen to change.
  const pick = await js(`(async () => {
    const featured = Number(document.querySelector('.hero:not(.up)')?.dataset.match ?? 0);
    const teams = (m, extra) => m.sides.filter((s) => s.competitor.kind === 'team').map((s) => ({ match: m.id, team: s.competitor.id, name: s.competitor.name, event: m.event.id, eventName: m.event.name, tier: m.tier, ...extra }));
    const small = new Set([...document.querySelectorAll('.s-live .low')].map((e) => Number(e.dataset.match)));
    const liveAll = (await (await fetch('/api/live')).json()).matches.filter((m) => m.status === 'live' && m.sides.length === 2);
    const live = liveAll.filter((m) => m.id !== featured);
    live.sort((a, b) => Number(small.has(b.id)) - Number(small.has(a.id)));
    if (live.length) return live.flatMap((m) => teams(m, { live: true, small: small.has(m.id) }));
    const d = new Date(), from = new Date(d.getFullYear(), d.getMonth(), d.getDate()), to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    const day = (await (await fetch('/api/matches?from=' + from.toISOString() + '&to=' + to.toISOString())).json()).matches;
    const rows = [...document.querySelectorAll('.sched .grp')].slice(1).flatMap((g) => [...g.querySelectorAll('.row:not(.live)')].map((r) => Number(r.dataset.match))).reverse();
    const fromSchedule = rows.flatMap((id) => { const m = day.find((x) => x.id === id); return m ? teams(m, { live: false, small: false }) : []; });
    if (fromSchedule.length) return fromSchedule;
    return liveAll.filter((m) => m.id === featured).flatMap((m) => teams(m, { live: true, small: false, featured: true }));
  })()`);
  for (const t of pick.slice(0, 5)) {
    const found = await lookUp(t.name.slice(0, 40));
    if (!found.rows.some((r) => r.kind === 'team' && r.id === t.team)) { console.log(`  (search for "${t.name}" did not list team ${t.team}; trying another)`); continue; }
    await js(`document.querySelector('.results [data-team="${t.team}"] .chip').click()`);
    await until(`document.querySelector('.results [data-team="${t.team}"] .chip')?.getAttribute('aria-pressed') === 'true'`, 'the Follow button to say Following');
    target = t;
    break;
  }
  await key('Escape', 'Escape', 27);
  if (!target) throw new Error(pick.length ? 'could not find any of the candidate teams through search' : 'no match on the page to follow a team from');
  console.log(`  followed ${target.name} through search with one tap (team ${target.team}, ${target.live ? `live in ${target.eventName}, ${target.tier ?? '?'}-tier${target.small ? ', listed under "Also live"' : ''}` : `playing later in ${target.eventName}`})`);

  // What must be true while that team is followed. Used now, and again after the reload.
  let alsoFollowed = null; // the number of the event followed later in this step
  const followedLooksRight = async (label) => {
    if (YOUR_TEAMS) {
      await until(`!!document.querySelector('.s-teams [data-follow="team-${target.team}"]')`, `${target.name} to appear in Your teams (${label})`);
      await until(`!!document.querySelector('.s-teams [data-follow="team-${target.team}"] .tstat')`, `${target.name}'s match to appear in Your teams (${label})`, 25_000);
    }
    const stillLive = target.live && await js(`fetch('/api/live').then((r) => r.json()).then((b) => b.matches.some((m) => m.id === ${target.match} && m.status === 'live'))`);
    if (stillLive) await until(`Number(document.querySelector('.hero:not(.up)')?.dataset.match) === ${target.match}`, `${target.name}'s live match to become the featured card (${label})`);
    else if (target.live) console.log(`  (${label}: that match has just ended, so the featured card could not be checked)`);
    // The team's event leads the schedule. Only the event followed further down this step may sit above it: both are followed, and the tie goes to the tier and then the earlier start.
    else await until(`(() => { const ids = [...document.querySelectorAll('.sched .grp:not(:has(.row.live))')].map((g) => g.dataset.event); const at = ids.indexOf('${target.event}'); return at >= 0 && ids.slice(0, at).every((id) => id === '${alsoFollowed}'); })()`, `${target.eventName} to move up the schedule (${label})`);
    const s = await state();
    console.log(`  ${label}: featured ${s.featuredTeams} (match ${s.featured})${YOUR_TEAMS ? ` | Your teams: ${s.yourTeams.join(' ; ')}` : ''} | stars on the page: ${s.stars} | schedule starts with: ${s.firstScheduleEvents.join(' ; ')}`);
    if (!JSON.parse(s.stored ?? '{}').teams?.some((t) => t.id === target.team)) throw new Error(`${label}: the team is not in the saved list`);
    if (!s.stars) throw new Error(`${label}: no star is shown next to the followed team`);
    return s;
  };
  await followedLooksRight('after following');
  if (target.featured) console.log('  NOT TESTED: the featured card changing, because the followed team\'s match was the only one live, and featured already');
  else if (target.live) console.log(`  the featured card changed: ${before8.featured !== target.match ? 'yes' : 'NO'}`);

  // Follow an event from the page itself. (Games were followed here too until Phase 9b, when following a game went.)
  const lastEvent = await js(`(() => { const rows = [...document.querySelectorAll('.s-events .erow')]; const r = rows.at(-1); if (!r || rows.length < 2) return null; r.querySelector('.starbtn').click(); return { id: r.dataset.event, name: r.querySelector('b').innerText }; })()`);
  if (lastEvent) await until(`document.querySelector('.s-events .erow')?.dataset.event === '${lastEvent.id}'`, 'the followed event to move to the top of Events');
  else console.log('  NOT TESTED: Events lists fewer than two events under way, so following one from the card was not tried.');
  alsoFollowed = lastEvent?.id ?? null;
  const mid = await state();
  console.log(`  tabs now ${mid.tabs.join(', ')}`);
  console.log(`  followed the last event under way (${lastEvent?.name ?? 'none to follow'}): first event now ${mid.firstBigEvent}`);

  await send('Page.reload');
  await until(`!!document.querySelector('.s-live .hero, .s-live .empty') && !!document.querySelector('.sched .grp:not(.skel), .sched .empty') && !!document.querySelector('.s-events .erow, .s-events .quiet')`, 'the home page to show data after the reload');
  const after8 = await followedLooksRight('after a reload');
  console.log(`  after a reload: tabs ${after8.tabs.join(', ')} | first event: ${after8.firstBigEvent}`);
  console.log(`  saved list is the same as before the reload: ${after8.stored === mid.stored ? 'yes' : 'NO'} (${after8.stored.length} characters, kept in this browser only)`);
  if (after8.stored !== mid.stored || after8.tabs.join() !== mid.tabs.join() || after8.firstBigEvent !== mid.firstBigEvent) throw new Error('the page is not the same after a reload');
  await settle();
  await shot('following-desktop');
  await shot('following-desktop-full', true);
  }

  console.log(`=== 10. Phone, 360 wide, ${FOLLOWING ? 'with a follow list and ' : ''}with search open ===`);
  await size(360, 780, true);
  await settle();
  const phone2 = await js(`({ pageWidth: document.documentElement.scrollWidth, screenWidth: innerWidth, order: (() => { const top = (s) => document.querySelector(s)?.getBoundingClientRect().top ?? NaN; return ${YOUR_TEAMS} ? top('.s-live') < top('.s-teams') && top('.s-teams') < top('.s-sched') : top('.s-live') < top('.s-sched') && top('.s-sched') < top('.s-events'); })() })`);
  console.log(`  page width ${phone2.pageWidth}px on a ${phone2.screenWidth}px screen | sideways scrolling: ${phone2.pageWidth > phone2.screenWidth ? 'YES (bad)' : 'none'} | ${YOUR_TEAMS ? 'Your teams sits between Live now and the schedule' : 'Live now, the schedule, then Events'}: ${phone2.order}`);
  // A card hides what runs past its edge, so the page width alone would not catch a cut-off button or name.
  const cut = await js(`(() => {
    const hero = document.querySelector(".hero");
    if (!hero) return null;
    const edge = hero.getBoundingClientRect();
    // Only what is drawn: since Phase 11 the stream icons are in the card twice, one copy for a phone and one for a wider screen,
    // and the hidden copy measures as an empty box at the page's left edge. A name is measured by its words: with a long word its box
    // is wider than its column, up to the card's edge, and draws nothing there.
    const out = [...hero.querySelectorAll('.watch, h3, .starbtn')].filter((e) => { if (!e.getClientRects().length) return false; const words = document.createRange(); words.selectNodeContents(e); const r = (e.tagName === 'H3' ? words : e).getBoundingClientRect(); return r.right > edge.right - 4 || r.left < edge.left + 4; });
    const tops = [...hero.querySelectorAll('.who h3')].map((h) => Math.round(h.getBoundingClientRect().top));
    return { buttons: [...hero.querySelectorAll('.watch')].filter((e) => e.getClientRects().length).length, cutOff: out.map((e) => e.innerText.trim() || e.getAttribute('aria-label') || e.className), namesLevel: tops[0] === tops[1] };
  })()`);
  if (cut) console.log(`  featured card: ${cut.buttons} stream icon(s) shown | anything cut off at the card edge: ${cut.cutOff.length ? cut.cutOff.join(', ') + ' (bad)' : 'no'} | both team names start level: ${cut.namesLevel}`);
  if (cut && (cut.cutOff.length || !cut.namesLevel)) throw new Error('the featured card does not fit a 360px phone');
  await shot(FOLLOWING ? 'following-phone-360' : 'phone-360-step10');
  await shot(FOLLOWING ? 'following-phone-360-full' : 'phone-360-step10-full', true);
  await js(`document.querySelector('.s-events').scrollIntoView({ block: 'center' })`);
  await wait(300);
  await shot('events-phone-360');
  await js('scrollTo(0, 0)');
  await lookUp('team spirit');
  await settle();
  const box = await js(`(() => { const r = document.querySelector('.results').getBoundingClientRect(), s = document.querySelector('.search').getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), boxWidth: Math.round(s.width), pageWidth: document.documentElement.scrollWidth, rows: document.querySelectorAll('.results .trow').length }; })()`);
  console.log(`  search on the phone: box ${box.boxWidth}px wide, results from ${box.left}px to ${box.right}px with ${box.rows} rows | sideways scrolling: ${box.pageWidth > 360 || box.right > 360 || box.left < 0 ? 'YES (bad)' : 'none'}`);
  if (phone2.pageWidth > phone2.screenWidth || box.pageWidth > 360 || box.right > 360 || box.left < 0) throw new Error('the page scrolls sideways on a phone');
  await shot('search-phone-360');
  await key('Escape', 'Escape', 27);
  await wait(150);
  const folded = await js(`!document.querySelector('.searchbox.open') && document.querySelector('.search').getBoundingClientRect().width < 60`);
  console.log(`  Esc folds search back into its icon: ${folded}`);
  if (!folded) throw new Error('search stayed open over the header after Esc on a phone');
  await size(1440, 900);
  await settle();

  if (FOLLOWING) {
  console.log('=== 11. Unfollowing puts things back ===');
  if (YOUR_TEAMS) {
    await js(`document.querySelector('.s-teams .lnk').click()`);
    await js(`document.querySelector('.s-teams [data-follow="team-${target.team}"] .starbtn').click()`);
    await until(`!document.querySelector('.s-teams [data-follow="team-${target.team}"]')`, 'the team to leave Your teams');
    // The button that was pressed is gone with its row. Keyboard focus must land on something in the panel, not on nothing.
    await wait(150);
    const focus = await js(`document.querySelector('.s-teams').contains(document.activeElement) ? document.activeElement.innerText.trim() || document.activeElement.getAttribute('aria-label') : null`);
    console.log(`  keyboard focus after the row left: ${focus ? `on "${focus}"` : 'LOST (bad)'}`);
    if (!focus) throw new Error('keyboard focus was lost when a row left Your teams');
    await js(`document.querySelector('.s-teams .lnk')?.click()`);
  } else {
    // The way it was followed: search, and the Follow button again.
    await lookUp(target.name.slice(0, 40));
    await js(`document.querySelector('.results [data-team="${target.team}"] .chip').click()`);
    await until(`document.querySelector('.results [data-team="${target.team}"] .chip')?.getAttribute('aria-pressed') === 'false'`, 'the Follow button to turn off');
    await key('Escape', 'Escape', 27);
  }
  const end = await state();
  console.log(`  unfollowed ${target.name}: ${YOUR_TEAMS ? `Your teams now ${end.yourTeams.length ? end.yourTeams.join(' ; ') : 'empty'} | ` : ''}featured ${end.featuredTeams} (match ${end.featured}) | still in the saved list: ${JSON.parse(end.stored).teams.some((t) => t.id === target.team) ? 'YES (bad)' : 'no'}`);
  if (JSON.parse(end.stored).teams.some((t) => t.id === target.team)) throw new Error('unfollowing did not remove the team from the saved list');
  }

  await guard('step 11');
  } // the end of steps 8 to 11
  } // the end of steps 1 to 11
  if (!HOME_ONLY) { // Steps 12 to 16.
  console.log('=== 12. A live match page, opened from the home page, plays its stream ===');
  const PLAYER = /^https:\/\/(player\.twitch\.tv|www\.youtube\.com\/embed|player\.kick\.com)\//;
  const playable = (m) => m.streams.find((s) => PLAYER.test(s.embedUrl ?? ''));
  const line = (m) => m.sides.map((s) => `${s.competitor.name} ${s.score}`).join(', ');
  // Reads the match page that is on screen.
  const readMatch = () => js(`(() => {
    const text = (s) => document.querySelector(s)?.innerText.replace(/\\s+/g, ' ').trim() ?? null;
    const page = document.querySelector('.mp');
    return {
      id: Number(page?.dataset.match ?? 0), status: page?.dataset.status ?? null, title: document.title, crumbs: text('.mhead .ev'),
      names: [...document.querySelectorAll('.mhead .who h2')].map((h) => h.innerText.trim()), score: [...document.querySelectorAll('.mhead .big b')].map((b) => Number(b.innerText)),
      // A finished match keeps the winner's colour only: the side that lost is grey (Phase 12).
      dimmed: ['a', 'b'].map((x) => document.querySelector('.mhead')?.dataset.lost === x), middle: text('.mhead .h-end'),
      screen: text('.player'), frames: document.querySelectorAll('iframe').length,
      chips: [...document.querySelectorAll('.pl-bar .chan')].map((c) => c.innerText.trim() + (c.tagName === 'A' ? ' (link out)' : ' (plays here)')),
      // One block a game (Phase 12): its number, who won it (or what it waits for), and how long it took. A map's name (from Cito) is left out: step 30 checks it.
      games: [...document.querySelectorAll('.strip .gp')].map((g) => [(g.querySelector('small').textContent.match(/Game \\d+/) ?? [''])[0], g.querySelector('.g-t b')?.textContent ?? g.querySelector('.g-t').lastChild.textContent, g.querySelector('.len')?.innerText.replace(/\\s+/g, ' ') ?? '', g.classList.contains('won') ? 'over' : g.classList.contains('now') ? 'on' : 'not played']),
      lineups: [...document.querySelectorAll('.lu')].map((l) => l.querySelector('h3').innerText.trim() + ': ' + ([...l.querySelectorAll('.pn b')].map((b) => b.innerText).join(', ') || 'not listed')),
      lineupsSay: text('[data-part=lineups] > .quiet'),
      stage: text('[data-part=stage] .ttl'), stageRows: [...document.querySelectorAll('[data-part=stage] .mn')].map((r) => r.innerText.replace(/\\s+/g, ' ').trim()),
      meetings: text('[data-part=meetings]'),
    };
  })()`);
  // Looks inside a stream player and says whether its video is running.
  // The player is another site's page inside ours, so it is reached through the browser's debugging port.
  const lookInside = async (src) => {
    let inner = null;
    for (let i = 0; i < 60 && !inner; i++) {
      inner = (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json())).find((t) => t.type === 'iframe' && t.url.startsWith(src.split('?')[0]));
      if (!inner) await wait(250);
    }
    if (!inner) { console.log('  the player did not load its page within 15 s'); return false; }
    const look = new WebSocket(inner.webSocketDebuggerUrl);
    await new Promise((ok, no) => { look.onopen = ok; look.onerror = () => no(new Error('could not look inside the player')); });
    const peek = () => new Promise((ok) => {
      look.onmessage = (e) => ok(JSON.parse(e.data).result?.result?.value ?? null);
      look.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { returnByValue: true, expression: `(() => { const v = document.querySelector('video'); return { video: v ? { paused: v.paused, time: Math.round(v.currentTime * 10) / 10, width: v.videoWidth, muted: v.muted } : null, says: document.body.innerText.replace(/\\s+/g, ' ').trim().slice(0, 140) }; })()` } }));
      setTimeout(() => ok(null), 10_000);
    });
    let first = null;
    for (let i = 0; i < 40 && !(first?.video?.time > 0); i++) { await wait(500); first = await peek(); }
    await wait(5000);
    const second = await peek();
    look.close();
    const running = !!second?.video && !second.video.paused && second.video.time > (first?.video?.time ?? 0);
    console.log(`  inside the player: ${JSON.stringify(second?.says ?? null)}`);
    console.log(`  video: ${second?.video ? `${second.video.width}px wide, ${second.video.paused ? 'paused' : 'running'}, ${second.video.muted ? 'muted' : 'with sound'}, clock went from ${first?.video?.time ?? 0} s to ${second.video.time} s in 5 s` : 'no video found in the player'}`);
    console.log(`  the stream is playing inside our page: ${running ? 'yes' : 'NOT CONFIRMED'}`);
    return running;
  };
  const matchReady = (id) => until(`document.querySelector('.mp')?.dataset.match === '${id}' && !document.querySelector('.mp [aria-busy=true]')`, `the page of match ${id}`, 30_000);
  const show = (p) => {
    console.log(`  page title: ${JSON.stringify(p.title)} | ${p.crumbs}`);
    console.log(`  header: ${p.names.join(' vs ')} | ${p.middle}`);
    console.log(`  stream panel: ${JSON.stringify(p.screen)} | players loaded before any click: ${p.frames}`);
    console.log(`  streams offered: ${p.chips.join(' | ') || 'none'}`);
    console.log(`  lineups: ${p.lineups.join(' | ') || p.lineupsSay || 'not shown (one-on-one game)'}`);
    console.log(`  ${p.stage ?? 'Also in the stage: none'}${p.stageRows.length ? `: ${p.stageRows.slice(0, 3).join(' | ')}${p.stageRows.length > 3 ? ' | …' : ''}` : ''}`);
    console.log(`  ${p.meetings ?? 'Earlier meetings: not shown'}`);
  };

  await send('Page.navigate', { url: SITE });
  await until(`!!document.querySelector('.s-live .hero, .s-live .empty') && !!document.querySelector('.sched .grp:not(.skel), .sched .empty')`, 'the home page');
  await js(`window.__marker = 'same page'`);
  const liveNow = (await api('/api/live')).matches;
  // A tap on the featured card is a press on play (2026-12-11), so this step opens a live match a way that is not:
  // another live card, or else the featured match's row in the schedule. Step 12's end taps the featured card itself.
  const onHome = await js(`[...document.querySelectorAll('.s-live [data-match]')].filter((e) => e.getClientRects().length).map((e) => ({ id: Number(e.dataset.match), featured: e.classList.contains('hero'), row: !!document.querySelector('.sched .row[data-match="' + e.dataset.match + '"]') }))`);
  const usable = onHome.map((x) => ({ ...x, m: liveNow.find((m) => m.id === x.id) })).filter((x) => x.m && x.m.sides.length === 2 && playable(x.m));
  const via = usable.find((x) => !x.featured) ?? usable.find((x) => x.row);
  const liveMatch = via?.m ?? null;
  let played = false;
  if (!liveMatch) {
    console.log(`  NOT TESTED: no live match with a Twitch, YouTube, or Kick stream is on the home page right now, other than the featured card with no schedule row (${liveNow.length} live).`);
  } else {
    const heroLink = await js(`document.querySelector('.hero:not(.up) > a.mlink')?.getAttribute('href') ?? null`);
    console.log(`  a tap on the featured card leads to: ${heroLink} | this step opens match ${liveMatch.id} from ${via.featured ? 'its row in the schedule' : 'its card in Live now'}`);
    await tap(via.featured ? `.sched .row[data-match="${liveMatch.id}"]` : `.s-live [data-match="${liveMatch.id}"]`);
    await matchReady(liveMatch.id);
    const p = await readMatch();
    const fresh = (await api(`/api/match/${liveMatch.id}`)).match;
    console.log(`  opened match ${liveMatch.id} by clicking its card | page reloaded: ${await js(`window.__marker === 'same page' ? 'no' : 'YES'`)} | address: ${await js('location.pathname')}`);
    show(p);
    console.log(`  score on the page: ${p.score.join(' – ')} | /api/match says: ${line(fresh)} (${fresh.status})`);
    console.log(`  games: ${p.games.map((g) => g.slice(0, 3).filter(Boolean).join(' / ')).join(' | ')}`);
    if (p.frames !== 0) throw new Error('a stream player was loaded before the visitor asked for it');
    if (fresh.status === 'live' && p.score.join() !== fresh.sides.map((s) => s.score).join()) throw new Error('the score on the match page is not the live score');
    if (p.status === 'live' && !p.games.length) throw new Error('a live match page shows no games');
    await settle();
    await shot('match-live-desktop');

    if (p.status !== 'live') {
      console.log('  NOT TESTED: the match ended while the check was running, so the stream was not played.');
    } else {
      playerOn = true;
      await tap('.playbtn');
      await until(`!!document.querySelector('.player iframe')`, 'the stream player');
      const frame = await js(`(() => { const f = document.querySelector('.player iframe'), r = f.getBoundingClientRect(), box = document.querySelector('.player').getBoundingClientRect(); return { src: f.src, allow: f.allow, title: f.title, fills: Math.abs(r.width - box.width) < 4 && Math.abs(r.height - box.height) < 4, size: Math.round(r.width) + ' x ' + Math.round(r.height) }; })()`);
      console.log(`  pressed play | player address: ${frame.src}`);
      console.log(`  player is named "${frame.title}" | allowed: ${frame.allow} | fills the 16:9 panel: ${frame.fills} (${frame.size})`);
      if (!PLAYER.test(frame.src)) throw new Error(`the player address is not a Twitch, YouTube, or Kick player: ${frame.src}`);
      // Twitch needs the address of the site it is shown on: 127.0.0.1 here, the live address with --site.
      if (frame.src.includes('twitch.tv') && !frame.src.includes(`parent=${new URL(SITE).hostname}`)) throw new Error('the Twitch player was not told which site it is shown on');
      // The play button is gone now. Keyboard focus must not be left nowhere: it moves to the player.
      const focus = await js(`document.activeElement === document.querySelector('.player iframe') ? 'the player' : (document.activeElement?.tagName ?? 'nothing')`);
      console.log(`  keyboard focus after pressing play is on: ${focus}${focus === 'the player' ? '' : ' (bad)'}`);
      if (focus !== 'the player') throw new Error('keyboard focus was lost when the play button was replaced by the player');
      played = await lookInside(frame.src);
      await wait(1500);
      await shot('match-live-playing-desktop');
      const other = await js(`(() => { const b = [...document.querySelectorAll('.pl-bar button.chan')].find((c) => c.getAttribute('aria-pressed') !== 'true'); if (!b) return null; b.click(); return b.innerText.trim(); })()`);
      if (other) {
        await until(`document.querySelector('.player iframe')?.src !== ${JSON.stringify(frame.src)}`, 'the player to switch streams');
        console.log(`  picked another stream (${other}) | player address now: ${await js(`document.querySelector('.player iframe').src`)}`);
      } else {
        console.log('  only one stream can play here, so switching streams was not tested');
      }
    }

    // The same page on a phone.
    await size(360, 780, true);
    await settle();
    const small = await js(`(() => {
      const head = document.querySelector('.mhead').getBoundingClientRect();
      const out = [...document.querySelectorAll('.mhead h2, .mhead .big, .mhead .ev-n, .mhead .h-end, .pl-bar > *, .strip .gp, .lus, .pn, .mn .na, .mn .nb')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); });
      const tops = [...document.querySelectorAll('.mhead .who h2')].map((h) => Math.round(h.getBoundingClientRect().top));
      const player = document.querySelector('.player').getBoundingClientRect();
      return { pageWidth: document.documentElement.scrollWidth, screenWidth: innerWidth, out: out.map((e) => e.className || e.tagName), namesLevel: tops[0] === tops[1], header: Math.round(head.width), player: Math.round(player.width) + ' x ' + Math.round(player.height), order: [...document.querySelectorAll('.player, [data-part]')].map((e) => e.dataset.part ?? 'stream').join(', ') };
    })()`);
    console.log(`  on a 360px phone: page width ${small.pageWidth}px | sideways scrolling: ${small.pageWidth > small.screenWidth ? 'YES (bad)' : 'none'} | anything past the screen edge: ${small.out.length ? small.out.join(', ') + ' (bad)' : 'no'} | both names start level: ${small.namesLevel}`);
    console.log(`  phone layout, top to bottom: ${small.order} | player ${small.player}`);
    await shot('match-live-phone-360');
    await shot('match-live-phone-360-full', true);
    if (small.pageWidth > small.screenWidth || small.out.length || !small.namesLevel) throw new Error('the match page does not fit a 360px phone');
    // An event can run several channels in one language, and then each stream button carries its channel name.
    // Give one button a very long name and see that it is cut short instead of widening the page.
    const long = await js(`(() => {
      const text = document.querySelector('.pl-bar .chan .ct')?.firstChild;
      if (!text) return null;
      const was = text.nodeValue;
      text.nodeValue = 'Channel · Twitch · English · a_very_long_channel_name_for_a_small_phone';
      const chip = text.parentElement.closest('.chan').getBoundingClientRect();
      const seen = { pageWidth: document.documentElement.scrollWidth, screenWidth: innerWidth, chip: Math.round(chip.width), inside: chip.right <= innerWidth + 1 };
      text.nodeValue = was;
      return seen;
    })()`);
    if (long) {
      console.log(`  a stream button with a very long name: ${long.chip}px wide on a ${long.screenWidth}px screen | page width ${long.pageWidth}px | cut short, page not widened: ${long.inside && long.pageWidth <= long.screenWidth ? 'yes' : 'NO (bad)'}`);
      if (!long.inside || long.pageWidth > long.screenWidth) throw new Error('a long stream name makes the match page wider than a 360px phone');
    }
    await size(1440, 900);

    // A tap on the featured card: one tap from the home page to a running stream. The card replaced its "Watch live"
    // button, and its stream line went (Collin, 2026-12-11).
    await tap('.back');
    await until(`location.pathname === '/' && !!document.querySelector('.s-live .hero, .s-live .empty')`, 'the home page');
    playerOn = false;
    const card = await js(`(() => { const h = document.querySelector('.s-live .hero'); return h ? { buttons: [...h.querySelectorAll('.btn, .watch')].map((b) => b.innerText.trim() || b.getAttribute('aria-label')), line: h.querySelector('.hero-bot .dim')?.innerText.trim() ?? null } : null; })()`);
    if (card) {
      console.log(`  featured card: its buttons ${card.buttons.length ? card.buttons.map((b) => JSON.stringify(b)).join(', ') : 'none'} | a stream line: ${card.line ? JSON.stringify(card.line) + ' (bad)' : 'none'}`);
      if (card.line || card.buttons.some((b) => /^(Watch live|Match details)$/.test(b))) throw new Error('the featured card still has its "Watch live" or "Match details" button, or its stream line');
    }
    const watch = await js(`(() => { const h = document.querySelector('.hero:not(.up)'), a = h?.querySelector(':scope > a.mlink[data-watch]'); return a ? { href: a.getAttribute('href'), id: Number(h.dataset.match), others: [...h.querySelectorAll('.acts a.watch')].filter((b) => b.getClientRects().length).map((b) => b.getAttribute('aria-label') + ' → ' + new URL(b.href).hostname) } : null; })()`);
    if (!watch) {
      console.log('  the featured match has no stream that plays here, so a tap on its card starting the stream was not tested');
    } else {
      console.log(`  a tap on the featured card leads to ${watch.href} | links out: ${watch.others.join(', ') || 'none'}`);
      playerOn = true;
      await tap('.hero:not(.up) > a.mlink');
      await until(`document.querySelector('.mp')?.dataset.match === '${watch.id}' && !!document.querySelector('.player iframe')`, 'the stream to start after a tap on the featured card', 30_000);
      console.log(`  one tap on the featured card opened the match page with the player already started: yes | address: ${await js('location.pathname + location.search')} | page title: ${JSON.stringify(await js('document.title'))}`);
      await lookInside(await js(`document.querySelector('.player iframe').src`));
      // The same address opened again, as a reload or a copied link would: nothing may start by itself.
      await send('Page.reload');
      await wait(500);
      await matchReady(watch.id);
      playerOn = false;
      const alone = await js(`document.querySelectorAll('iframe').length`);
      console.log(`  the same address opened again (a reload, or a copied link): players started with no press on play: ${alone}${alone ? ' (bad)' : ''}`);
      if (alone) throw new Error('a match page started a stream that nobody asked for');
      await tap('.back');
      await until(`location.pathname === '/'`, 'the home page');
    }

    // The other stream sites that have a live match right now, one match each, opened by address.
    const siteOf = (m) => new URL(playable(m).embedUrl).hostname;
    const sites = new Set([siteOf(liveMatch)]);
    for (const m of liveNow.filter((x) => x.sides.length === 2 && playable(x))) {
      if (sites.has(siteOf(m))) continue;
      sites.add(siteOf(m));
      await send('Page.navigate', { url: `${SITE}/match/${m.id}` });
      await matchReady(m.id);
      const state = await js(`({ status: document.querySelector('.mp').dataset.status, button: !!document.querySelector('.playbtn'), title: document.title })`);
      console.log(`  another site, ${siteOf(m)}: match ${m.id}, ${JSON.stringify(state.title)} (${state.status})`);
      if (!state.button) { console.log('  no play button (the match is no longer live), so this site was not tested'); continue; }
      playerOn = true;
      await tap('.playbtn');
      await until(`!!document.querySelector('.player iframe')`, 'the stream player');
      const src = await js(`document.querySelector('.player iframe').src`);
      console.log(`  pressed play | player address: ${src}`);
      if (await lookInside(src)) played = true;
      await wait(1000);
      await shot(`match-live-playing-${siteOf(m).split('.').at(-2)}`);
    }
    console.log(`  stream sites tested with a live match: ${[...sites].join(', ')}`);
  }

  await guard('step 12');
  console.log('=== 13. A finished match page shows the result of each game ===');
  const dayMatches = async (offset) => { const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() + offset); const to = new Date(from); to.setDate(to.getDate() + 1); return (await api(`/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`)).matches; };
  const complete = (m) => m.status === 'finished' && !m.forfeit && m.sides.length === 2 && m.winner !== null && m.games.filter((g) => g.status === 'finished' && g.winner !== null).length >= 2;
  const big = (m) => ['s', 'a', 'b'].includes(m.tier);
  const today = await dayMatches(0);
  const finished = today.filter(complete).sort((a, b) => Number(big(b)) - Number(big(a)))[0] ?? (await dayMatches(-1)).filter(complete).sort((a, b) => Number(big(b)) - Number(big(a)))[0];
  if (!finished) {
    console.log('  NOT TESTED: no finished match with game results today or yesterday.');
  } else {
    // Opened by its address, the way a shared link or a bookmark opens it: placeholders first, then the match, then its other cards.
    // How much the page moves while that happens (Phase 11, 2026-12-17: the placeholders were measured again for the new look).
    const { identifier: matchShift } = await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__shift = 0; window.__moved = []; new PerformanceObserver((l) => { for (const x of l.getEntries()) if (!x.hadRecentInput) { window.__shift += x.value; window.__moved.push(x.value.toFixed(3) + ' ' + (x.sources ?? []).map((s) => s.node?.className || s.node?.nodeName || '?').join(' + ')); } }).observe({ type: 'layout-shift', buffered: true });" });
    await send('Page.navigate', { url: `${SITE}/match/${finished.id}` });
    playerOn = false;
    await matchReady(finished.id);
    await settle();
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: matchShift });
    const shift = await js('({ total: window.__shift ?? null, moved: window.__moved ?? [] })');
    console.log(`  the match page moved while it loaded: layout shift ${shift.total === null ? 'not measured' : shift.total.toFixed(3)} (good is 0.1 or less)${shift.moved.length ? ` | ${shift.moved.slice(0, 4).map((x) => String(x).slice(0, 90)).join(' | ')}` : ''}`);
    if (shift.total > 0.1) throw new Error(`the match page moves too much while it loads: ${shift.total.toFixed(3)}`);
    const p = await readMatch();
    show(p);
    const expected = finished.games.filter((g) => g.status === 'finished').map((g) => `Game ${g.number}: ${g.winner === null ? 'Played' : finished.sides[g.winner].competitor.short ?? finished.sides[g.winner].competitor.name}`);
    const shown = p.games.filter((g) => g[3] === 'over').map((g) => `${g[0]}: ${g[1]}`);
    console.log(`  final score on the page: ${p.names[0]} ${p.score[0]} – ${p.score[1]} ${p.names[1]} | loser's colour gone: ${p.dimmed.map((d) => (d ? 'yes' : 'no')).join(' / ')}`);
    for (const g of p.games) console.log(`    ${g.filter(Boolean).join(' | ')}`);
    console.log(`  per-game results match the data (${expected.length} games): ${shown.join() === expected.join() ? 'yes' : `NO, expected ${expected.join('; ')}`}`);
    if (shown.join() !== expected.join()) throw new Error('the games under the score do not match the data');
    if (p.score.join() !== finished.sides.map((s) => s.score).join() || p.dimmed[finished.winner] || !p.dimmed[1 - finished.winner]) throw new Error('the final score is wrong, or the wrong side has lost its colour');
    if (!/Final/.test(p.middle)) throw new Error('a finished match does not say Final');
    // Only a recording is offered, never the channel it was on, and nothing at all when there is none (Collin, 2026-12-28).
    // Not so in the 10 minutes after the end, when the stream is still on.
    if (Date.now() - Date.parse(finished.endedAt) > 11 * 60_000) {
      const replays = finished.streams.filter((s) => /^https:\/\/www\.youtube\.com\/embed\//.test(s.embedUrl ?? '')).length;
      console.log(`  recordings in the data: ${replays} of ${finished.streams.length} streams | offered: ${p.chips.join(', ') || 'none'} | the place for the stream: ${p.screen ?? 'not there'}`);
      if (p.chips.length !== replays || p.chips.some((c) => c.includes('link out')) || !!p.screen !== replays > 0) throw new Error('a finished match offers something other than its recordings');
    }
    await shot('match-finished-desktop');
    await shot('match-finished-desktop-full', true);
    if (await js(`!!document.querySelector('.playbtn')`)) {
      playerOn = true;
      await tap('.playbtn');
      await until(`!!document.querySelector('.player iframe')`, 'the replay player');
      const src = await js(`document.querySelector('.player iframe').src`);
      console.log(`  pressed play on the replay | player address: ${src}`);
      await lookInside(src);
      await wait(1000);
      await shot('match-finished-replay');
    } else {
      console.log('  this match has no recording that plays here, so the replay was not tested');
    }
  }

  await guard('step 13');
  console.log('=== 14. A match that has not started, and the way back keeps the game and the day ===');
  await tap('.back');
  await until(`location.pathname === '/' && !!document.querySelector('.sched .grp:not(.skel), .sched .empty')`, 'the home page after pressing Scores');
  await wait(800);
  playerOn = false;
  const homeTitle = await js('document.title');
  console.log(`  "All matches" leads back to: ${await js('location.pathname')} | page title: ${JSON.stringify(homeTitle)}`);
  if (!homeTitle.includes('live esports scores')) throw new Error('the home page kept the match page\'s title');
  await js(`document.querySelectorAll('.day')[2].click()`);
  await until(`!!document.querySelector('.sched .row.up')`, 'tomorrow to show a match that has not started');
  // Pick the game of the first match that has not started, so two choices are set: a game and a day.
  const chosen = await js(`(() => {
    const game = document.querySelector('.sched .grp:has(.row.up)').dataset.game;
    const tab = [...document.querySelectorAll('.tab')].find((t) => t.dataset.game === game);
    tab?.click();
    return { game, tabFound: !!tab };
  })()`);
  await wait(400);
  const choices = () => js(`({ tab: document.querySelector('.tab[aria-pressed=true]')?.childNodes[0].textContent.trim() ?? null, day: document.querySelector('.day[aria-pressed=true]')?.innerText ?? null })`);
  const set = await choices();
  const nextId = await js(`Number(document.querySelector('.sched .row.up')?.dataset.match ?? 0)`);
  console.log(`  chose on the home page: ${JSON.stringify(set)}`);
  if (!nextId) {
    console.log('  NOT TESTED: no match that has not started is listed for tomorrow.');
  } else {
    await tap(`.sched .row.up[data-match="${nextId}"]`);
    await matchReady(nextId);
    await settle();
    const p = await readMatch();
    console.log(`  opened match ${nextId} by clicking its schedule row | status: ${p.status}`);
    show(p);
    console.log(`  Games shown: ${await js(`!!document.querySelector('[data-part=games]')`)} (a match that has not started has none)`);
    console.log(`  pressed tab on the match page: ${(await choices()).tab}`);
    if (p.status === 'upcoming' && (p.frames !== 0 || p.games.length)) throw new Error('a match that has not started shows a player or game results');
    await shot('match-upcoming-desktop');
    await send('Page.navigateToHistoryEntry', { entryId: (await send('Page.getNavigationHistory')).entries.at(-2).id }).catch(() => js('history.back()'));
    await until(`location.pathname === '/' && !!document.querySelector('.sched .grp:not(.skel), .sched .empty')`, 'the home page after going back');
    await wait(400);
    const back = await choices();
    console.log(`  after the browser's Back button: ${JSON.stringify(back)} | kept: ${JSON.stringify(back) === JSON.stringify(set) ? 'yes' : 'NO'}`);
    if (JSON.stringify(back) !== JSON.stringify(set)) throw new Error('the game or day choice was lost on the way back from a match page');
    await tap(`.sched .row.up[data-match="${nextId}"]`);
    await matchReady(nextId);
    await tap('.back');
    await until(`location.pathname === '/' && !!document.querySelector('.sched .grp:not(.skel), .sched .empty')`, 'the home page after pressing Scores');
    await wait(400);
    const again = await choices();
    console.log(`  after the page's own "Scores" button: ${JSON.stringify(again)} | kept: ${JSON.stringify(again) === JSON.stringify(set) ? 'yes' : 'NO'}`);
    if (JSON.stringify(again) !== JSON.stringify(set)) throw new Error('the game or day choice was lost after pressing Scores');
    // A game tab on a match page leads home with that game chosen.
    await tap(`.sched .row.up[data-match="${nextId}"]`);
    await matchReady(nextId);
    await js(`document.querySelector('.tab').click()`);
    await until(`location.pathname === '/'`, 'the home page after pressing a game tab on a match page');
    await wait(600);
    const titleAfter = await js('document.title');
    console.log(`  "All games" on the match page leads to: ${await js('location.pathname')} with ${JSON.stringify((await choices()).tab)} pressed | page title: ${JSON.stringify(titleAfter)}`);
    if (!titleAfter.includes('live esports scores')) throw new Error('the home page kept the match page\'s title');
  }
  console.log(`  the page was never reloaded along the way: ${await js(`performance.getEntriesByType('navigation').length === 1`)}`);

  await guard('step 14');
  console.log('=== 15. A match that ends turns to Final at once ===');
  // The live list is refreshed every 30 seconds and the day's list every 60. So a match that has just ended is gone from
  // "Live now" while its schedule row still says Live. The page should ask for that one match and show its result.
  // To see it happen, the answers the page receives are edited on their way in: one live match is taken out of the
  // live list, and the answer for that match is turned into a finished one. The day's list is left saying "live".
  await send('Page.navigate', { url: SITE });
  await until(`!!document.querySelector('.s-live .hero, .s-live .empty') && !!document.querySelector('.sched .grp:not(.skel), .sched .empty')`, 'the home page');
  await wait(600);
  const ending = await js(`(() => {
    const row = document.querySelector('.sched .row.live');
    if (!row) return null;
    const id = Number(row.dataset.match);
    window.__asked = 0;
    const real = window.__realFetch = window.fetch;
    const json = (body, res) => new Response(JSON.stringify(body), { status: res.status, headers: { 'content-type': 'application/json' } });
    window.fetch = async (...args) => {
      const url = String(args[0]), res = await real(...args);
      if (url.includes('/api/live')) { const body = await res.json(); body.matches = body.matches.filter((m) => m.id !== id); return json(body, res); }
      if (url.endsWith('/api/match/' + id)) { window.__asked++; const body = await res.json(); Object.assign(body.match, { status: 'finished', winner: 0, endedAt: new Date().toISOString() }); return json(body, res); }
      return res;
    };
    return { id, row: row.innerText.replace(/\\s+/g, ' ').trim(), inLiveNow: !!document.querySelector('.s-live [data-match="' + id + '"]') };
  })()`);
  if (!ending) {
    console.log('  NOT TESTED: no live match is in today\'s schedule right now.');
  } else {
    const t0 = Date.now();
    console.log(`  match ${ending.id} | schedule row before: ${ending.row}`);
    await until(`document.querySelector('.sched [data-match="${ending.id}"]')?.classList.contains('fin')`, 'the schedule row to turn to Final', 50_000);
    // Since 2026-12-09 a match that has just ended may stay under Live now as a post-show, for 10 minutes, when no match
    // follows on its stream. Anything else there is wrong.
    const done = await js(`(() => { const c = document.querySelector('.s-live [data-match="${ending.id}"]'); return { row: document.querySelector('.sched [data-match="${ending.id}"]').innerText.replace(/\\s+/g, ' ').trim(), inLiveNow: !!c && c.dataset.on !== 'post', post: c?.dataset.on === 'post', asked: window.__asked }; })()`);
    console.log(`  after ${((Date.now() - t0) / 1000).toFixed(0)} s (the next refresh of the live list): ${done.row}`);
    console.log(`  still under Live now: ${done.inLiveNow ? 'YES (bad)' : done.post ? 'as a Post-show (no match follows on its stream)' : 'no'} | times the page asked for that one match: ${done.asked}`);
    if (done.inLiveNow || done.asked < 1 || done.asked > 2) throw new Error('the ended match was not looked up once, or it is still shown as live');
  }
  await js(`if (window.__realFetch) window.fetch = window.__realFetch`);

  // The same on a match page. Its list of the stage's other matches is loaded rarely, and never again once the match is over.
  // So that list must follow the live list: show a live score from it, and turn to Final when the match leaves it.
  // Seen the same way: one listed match is put into the live list the page receives, with a score of 1–0. Then it is taken
  // out again, and the answer for that one match is turned into a finished one.
  const host = finished ?? liveMatch;
  const others = host ? ((await api(`/api/match/${host.id}/more`)).stage?.matches ?? []).filter((m) => m.sides.length === 2) : [];
  const sibling = others.find((m) => m.status === 'upcoming') ?? others.find((m) => m.status === 'finished');
  if (!sibling) {
    console.log('  NOT TESTED on a match page: no match page with other matches in its stage was at hand.');
  } else {
    await send('Page.navigate', { url: `${SITE}/match/${host.id}` });
    playerOn = false;
    await matchReady(host.id);
    const rowText = `document.querySelector('[data-part=stage] [data-match="${sibling.id}"]')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''`;
    const before = await js(rowText);
    const fake = { ...sibling, status: 'live', winner: null, sides: sibling.sides.map((s, i) => ({ ...s, score: i === 0 ? 1 : 0 })) };
    await js(`(() => {
      window.__asked = 0; window.__phase = 'live';
      const real = window.__realFetch = window.fetch;
      const json = (body, res) => new Response(JSON.stringify(body), { status: res.status, headers: { 'content-type': 'application/json' } });
      window.fetch = async (...args) => {
        const url = String(args[0]);
        // Counted when the page asks, not when the answer comes back: the server may have to ask PandaScore first (2026-12-16).
        if (url.endsWith('/api/match/${sibling.id}')) window.__asked++;
        const res = await real(...args);
        if (url.includes('/api/live')) { const body = await res.json(); body.matches = body.matches.filter((m) => m.id !== ${sibling.id}); if (window.__phase === 'live') body.matches.push(${JSON.stringify(fake)}); return json(body, res); }
        if (url.endsWith('/api/match/${sibling.id}')) { const body = await res.json(); Object.assign(body.match, { status: 'finished', winner: 0, endedAt: new Date().toISOString(), sides: body.match.sides.map((s, i) => ({ ...s, score: i === 0 ? 2 : 0 })) }); return json(body, res); }
        return res;
      };
    })()`);
    console.log(`  match page ${host.id} (${host.status}) | row of match ${sibling.id} in its stage list, before: ${before}`);
    let t0 = Date.now();
    await until(`/^Live\\b.*\\b1 0\\b/.test(${rowText})`, 'the stage row to show the live score', 50_000);
    console.log(`  after it joined the live list (${((Date.now() - t0) / 1000).toFixed(0)} s): ${await js(rowText)}`);
    await js(`window.__phase = 'over'`);
    t0 = Date.now();
    await until(`!/^Live/.test(${rowText})`, 'the stage row to stop saying Live', 50_000);
    const gone = Date.now();
    // The answer for that one match can take a few seconds when the server has to ask PandaScore. Up to 15 s, then judged.
    if (sibling.status === 'upcoming') await until(`/\\b2 0\\b/.test(${rowText})`, 'the stage row to show the final score', 15_000).catch(() => {});
    else await wait(1500);
    const after = await js(`({ row: ${rowText}, asked: window.__asked })`);
    console.log(`  after it left the live list (${((gone - t0) / 1000).toFixed(0)} s, then ${((Date.now() - gone) / 1000).toFixed(1)} s for the answer): ${after.row} | times the page asked for that one match: ${after.asked}`);
    if (sibling.status === 'upcoming' && (!/\b2 0\b/.test(after.row) || after.asked < 1 || after.asked > 2)) throw new Error('a match that ended was not turned to Final in the stage list of a match page');
    if (sibling.status === 'finished' && after.row !== before) throw new Error('the stage list of a match page did not go back to the finished result');
    await js(`if (window.__realFetch) window.fetch = window.__realFetch`);
  }

  await guard('step 15');
  console.log('=== 16. Addresses that lead nowhere ===');
  for (const [what, url, want] of [['a match number that is not a number', '/api/match/abc', 400], ['match number 0', '/api/match/0', 400], ['a ten-digit match number', '/api/match/1234567890', 400], ['the extras of a bad number', '/api/match/12x/more', 400], ['a match that does not exist', '/api/match/999999999', 404], ['its extras', '/api/match/999999999/more', 404], ['a match page for a bad number', '/match/abc', 404], ['a page that does not exist', '/nothing-here', 404]]) {
    const res = await fetch(SITE + url);
    const body = await res.text();
    const said = url.startsWith('/api/') ? JSON.parse(body).error : body.includes('This page does not exist') ? 'our own "This page does not exist" page' : 'some other page';
    console.log(`  ${what}: HTTP ${res.status} | ${said}`);
    if (res.status !== want) throw new Error(`${url} answered ${res.status}, not ${want}`);
  }
  }
  expecting = /999999999/;
  await send('Page.navigate', { url: `${SITE}/match/999999999` });
  await until(`!!document.querySelector('.mp .empty')`, 'the page of a match that does not exist');
  const gone = await js(`document.querySelector('.mp .empty').innerText.replace(/\\s+/g, ' ').trim()`);
  console.log(`  the page of a match that does not exist says: ${JSON.stringify(gone)}`);
  if (!gone.startsWith('There is no match with that number')) throw new Error('the page of a match that does not exist says something else');
  await wait(1500);
  expecting = null;

  await guard('step 16');
  } // the end of steps 1 to 16

  if (!HOME_ONLY && !MATCH_ONLY && !LOAD_ONLY && !DETAILS_ONLY && !BUSY && !AROUND_ONLY && !CS2_ONLY) {
  console.log('=== 17. Event, team, and player pages, for two events that are on now in two different games ===');
  // No number here is fixed. The events are found through the site's own routes, so the check keeps working
  // once today's events are over. Dota 2 and CS2 are tried first.
  await size(1440, 900);
  const tidy = `((e) => e?.innerText.replace(/\\s+/g, ' ').trim() ?? null)`;
  const text = (selector) => js(`${tidy}(document.querySelector(${JSON.stringify(selector)}))`);
  // One row of results in words: "W | Opponent | 2 – 0 | event · stage | date". Read part by part, so a logo drawn as initials adds nothing.
  const rowWords = `((r) => ['.smark', '.sopp .nm', '.ssc', '.sev', '.sdate'].map((s) => r.querySelector(s)?.innerText.replace(/\\s+/g, ' ').trim() ?? '').filter(Boolean).join(' | '))`;
  // Nothing in the top right of any section on these pages (Collin, 2026-12-17): its title stands alone.
  const notes = `[...document.querySelectorAll('main [data-part] > h2.ttl')].filter((h) => h.children.length || h.previousElementSibling).map((h) => h.innerText.replace(/\\s+/g, ' ').trim())`;
  const onPhone = async (what, name) => {
    await size(360, 780, true);
    await settle();
    const w = await js(`({ page: document.documentElement.scrollWidth, screen: innerWidth })`);
    console.log(`    at 360px, ${what}: page width ${w.page}px on a ${w.screen}px screen | sideways scrolling: ${w.page > w.screen ? 'YES (bad)' : 'none'}`);
    await shot(`${name}-phone-360`, true);
    await size(1440, 900);
    await settle();
    if (w.page > w.screen) throw new Error(`${what} scrolls sideways on a phone`);
  };
  const eventReady = (id) => until(`document.querySelector('.mp')?.dataset.event === '${id}' && !!document.querySelector('.stage[data-stage] [data-part]')`, `the page of event ${id}`, 30_000);
  const teamReady = (id) => until(`document.querySelector('.mp')?.dataset.team === '${id}' && !!document.querySelector('[data-part=results] :is(.srow, .quiet), [data-part=upcoming] .srow')`, `the page of team ${id}`, 30_000);
  const playerReady = (id) => until(`document.querySelector('.mp')?.dataset.player${id ? ` === '${id}'` : ''} && !!document.querySelector('[data-part=results] :is(.srow, .quiet), [data-part=upcoming] .srow')`, 'the player page', 30_000);
  const openStage = async (e, stage) => {
    // The blocks stand in the order played, groups by letter; found by its name, and by its number among stages of the same name.
    const nth = e.stages.filter((s) => s.name === stage.name).findIndex((s) => s.id === stage.id);
    await js(`[...document.querySelectorAll('.stg .gp')].filter((b) => b.querySelector('.g-t b').innerText.trim() === ${JSON.stringify(stage.name.trim())})[${nth}].click()`);
    await until(`document.querySelector('.stage')?.dataset.stage === '${stage.id}'`, `the stage ${stage.name}`, 30_000);
    await settle();
  };

  const liked = (e) => { const i = ['dota-2', 'cs-go'].indexOf(e.game.slug); return i < 0 ? 9 : i; };
  const allNow = (await api('/api/events')).events ?? [];
  const BIG = ['s', 'a', 'b'];
  const onNow = allNow.filter((e) => BIG.includes(e.tier)).sort((a, b) => liked(a) - liked(b));
  // In a quiet week no bigger event has its teams listed (Phase 11, 2026-12-17: none at the step 3 and 4 gates).
  // Then the smaller events on now are used, the biggest first, so these pages are still tried.
  const SMALL = ['c', 'd'];
  const smallRank = (e) => { const i = SMALL.indexOf(e.tier); return i < 0 ? SMALL.length : i; };
  const smallNow = allNow.filter((e) => !BIG.includes(e.tier)).sort((a, b) => smallRank(a) - smallRank(b) || liked(a) - liked(b));
  const tableOf = (e) => e.stages.find((s) => !s.hasBracket && s.lineups.length > 0);
  const bracketOf = (e) => [...e.stages].reverse().find((s) => s.hasBracket);
  const teamsOf = (e) => e.stages.find((s) => s.lineups.some((l) => l.players.length > 0));
  const whole = [];
  const chosen = [];
  const smallerUsed = new Set();
  const lookAt = async (list, small) => {
    const got = [];
    for (const e of list.slice(0, 6)) {
      const res = await fetch(`${SITE}/api/event/${e.id}`);
      if (res.ok) got.push((await res.json()).event);
    }
    whole.push(...got);
    // Events with both a table stage and a bracket stage first. One event per game.
    for (const e of [...got.filter((x) => tableOf(x) && bracketOf(x)), ...got]) {
      if (chosen.length < 2 && teamsOf(e) && !chosen.some((c) => c.game.slug === e.game.slug)) {
        chosen.push(e);
        if (small) smallerUsed.add(e.id);
      }
    }
  };
  await lookAt(onNow, false);
  if (chosen.length < 2) await lookAt(smallNow, true);
  console.log(`  bigger events on now: ${onNow.length} | smaller: ${smallNow.length} | looked at: ${whole.map((e) => `${e.name} (${e.game.name})`).join('; ') || 'none'}`);
  if (smallerUsed.size) console.log(`  too few bigger events have their teams listed, so ${smallerUsed.size} smaller one(s) are used`);
  const seen = { tables: 0, brackets: 0, teams: 0, players: 0 };
  let known = null; // one team and one of its results, for the link checks further down

  // How much the event page moves while it loads. Since 2026-12-11 the Teams card shows at once, above the stage's placeholder.
  const { identifier: shiftWatch } = await send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__shift = 0; new PerformanceObserver((l) => { for (const x of l.getEntries()) if (!x.hadRecentInput) window.__shift += x.value; }).observe({ type: 'layout-shift', buffered: true });" });
  for (const e of chosen) {
    const slug = e.game.slug;
    console.log(`  --- ${e.name} (${e.game.name})${smallerUsed.has(e.id) ? ", a smaller event" : ""} ---`);
    await send('Page.navigate', { url: `${SITE}/event/${e.id}` });
    await eventReady(e.id);
    await settle();
    const moved = await js('window.__shift ?? null');
    console.log(`    the event page moved while it loaded: layout shift ${moved === null ? "not measured" : moved.toFixed(3)} (good is 0.1 or less)`);
    if (moved > 0.25) throw new Error(`the event page of ${e.name} moves too much while it loads: ${moved.toFixed(3)}`);
    const head = await js(`({
      title: document.title, name: ${tidy}(document.querySelector('.phead h1')), facts: ${tidy}(document.querySelector('.ph-facts')),
      tabs: [...document.querySelectorAll('.stg .gp')].map((b) => b.innerText.replace(/\\s+/g, ' ').trim() + (b.getAttribute('aria-pressed') === 'true' ? ' (open)' : '')),
      follow: ${tidy}(document.querySelector('.ph-acts .chip[aria-pressed]')), liquipedia: document.querySelector('.ph-acts a.out')?.href ?? null,
    })`);
    console.log(`    event page: "${head.name}" | ${head.facts} | tab title: ${head.title}`);
    console.log(`    stages: ${head.tabs.join(' | ')} | Liquipedia link: ${head.liquipedia}`);
    if (head.name !== e.name || !head.title.startsWith(e.name)) throw new Error(`the event page does not name ${e.name}`);

    const table = tableOf(e);
    if (table) {
      await openStage(e, table);
      await until(`!!document.querySelector('[data-part=standings] :is(.stab, .quiet)') && !!document.querySelector('[data-part=matches]')`, `the standings of ${table.name}`, 30_000);
      const data = await api(`/api/event/${e.id}/stage/${table.id}`);
      const t = await js(`({
        rows: [...document.querySelectorAll('.stab tbody tr')].map((r) => ['.rk', '.nm', '.rc', '.gs'].map((c) => r.querySelector(c).innerText.replace(/\\s+/g, ' ').trim())),
        marks: [...document.querySelectorAll('.stab tbody .rd')].map((c) => c.querySelectorAll('i:not(.none)').length), columns: [...document.querySelectorAll('.stab th')].map((h) => h.innerText.trim()).filter(Boolean),
        matches: document.querySelectorAll('[data-part=matches] .mn').length, days: [...document.querySelectorAll('[data-part=matches] .mday')].map((d) => d.querySelector('h3').innerText.trim() + ' (' + d.querySelectorAll('.mn').length + ')'),
        teams: document.querySelectorAll('[data-part=teams] .trow').length, notes: ${notes}, facts: ${tidy}(document.querySelector('.ph-facts')), stageLine: [...document.querySelectorAll('.stg .sn')].map((n) => n.innerText.trim()).join(', '),
      })`);
      const want = (data.standings ?? []).map((r) => [String(r.rank), r.competitor.name, `${r.wins} – ${r.losses}`, `${r.gameWins} – ${r.gameLosses}`]);
      console.log(`    ${table.name}: standings table with ${t.rows.length} rows | the data has ${want.length} | same as the data: ${JSON.stringify(t.rows) === JSON.stringify(want) ? 'yes' : 'NO'}`);
      for (const [i, r] of t.rows.slice(0, 3).entries()) console.log(`      ${r.join(' | ')} | ${t.marks[i]} round marks`);
      if (t.rows.length) console.log(`      columns: ${t.columns.join(', ')}`);
      console.log(`    matches listed: ${t.matches}, by day: ${t.days.join(' | ') || 'none'} | the data has ${data.matches?.length ?? 'none'} | teams listed: ${t.teams}`);
      console.log(`    notes in the cards' top right: ${t.notes.join(' | ') || 'none'} | under the name: ${t.facts} | on the stage blocks: ${t.stageLine || 'nothing'}`);
      if (JSON.stringify(t.rows) !== JSON.stringify(want)) throw new Error(`the standings of ${e.name} do not match the data`);
      if (t.notes.length) throw new Error(`a card on the event page of ${e.name} has a note in its top right`);
      if (/\bteams?\b/.test(`${t.facts} ${t.stageLine}`)) throw new Error(`the event page of ${e.name} still gives its number of teams`);
      // What is on and next first, then what has been: the first 10, and more as the page scrolls (Collin, 2026-12-28). At its end every match shows.
      const total = data.matches?.length ?? 0;
      if (total && (!t.matches || !t.days.length)) throw new Error(`the Matches of ${e.name} are empty, for ${total} in the data`);
      const listed = await scrollToEnd(`document.querySelectorAll('[data-part=matches] .mn').length`);
      console.log(`    matches drawn as the page scrolls down: ${listed.join(' → ')}`);
      if (listed.at(-1) < total) throw new Error(`scrolled to its end, the Matches of ${e.name} show ${listed.at(-1)} of ${total}`);
      if (await js(`!!document.querySelector('[data-part=matches] button')`)) throw new Error(`the Matches of ${e.name} still have a button`);
      // The table names every team, so a list of teams stands beside it only when there is no table.
      if (t.teams !== (t.rows.length ? 0 : table.lineups.length)) throw new Error(`${table.name} lists ${t.teams} teams, with a table of ${t.rows.length}`);
      if (t.rows.length) seen.tables++;
      await noTier(`the event page of ${e.name}`);
      await shot(`event-${slug}-standings`);
      await shot(`event-${slug}-standings-full`, true);
      await onPhone(`the standings of ${e.name}`, `event-${slug}-standings`);
      // A name in the table opens that team. Back returns to the event.
      const top = data.standings?.[0]?.competitor;
      if (top?.kind === 'team') {
        await tap(`.stab tbody tr[data-team="${top.id}"] .tn a`);
        await teamReady(top.id);
        const opened = await text('.phead h1');
        console.log(`    a click on the first name in the table (${top.name}) opens the team page of: ${opened}`);
        if (opened !== top.name) throw new Error(`the first name in the standings of ${e.name} opened the wrong team`);
        await js('history.back()');
        await eventReady(e.id);
      }
    } else {
      console.log('    this event has no stage with a standings table');
    }

    const bracket = bracketOf(e);
    if (bracket) {
      await openStage(e, bracket);
      await until(`!!document.querySelector('.stage .bk, [data-part=bracket] .quiet')`, `the bracket of ${bracket.name}`, 30_000);
      await settle();
      const data = await api(`/api/event/${e.id}/stage/${bracket.id}`);
      const b = await js(`({
        boxes: document.querySelectorAll('.bk-m').length,
        halves: [...document.querySelectorAll('.bk-sec')].map((s) => (s.querySelector('h2, h3')?.innerText ?? s.closest('[data-part]')?.querySelector('h2')?.innerText ?? 'One bracket') + (s.hasAttribute('data-under') ? ' (on a line of its own, under the bracket)' : '') + ': ' + [...s.querySelectorAll('.bk-round')].map((r) => (r.querySelector('.bk-l')?.innerText.trim() || 'the final') + ' x' + r.querySelectorAll('.bk-col .bk-m').length + (r.querySelector('.bk-col').dataset.join ? ' (lines: ' + r.querySelector('.bk-col').dataset.join + ')' : '') + (r.querySelector('.bk-below') ? ' [under it: ' + (r.querySelector('.bk-below .bk-l')?.innerText.trim() || 'a match') + ' x' + r.querySelectorAll('.bk-below .bk-m').length + ']' : '')).join(', ')),
        named: [...document.querySelectorAll('.bk-s:not(.wait) .nm')].map((x) => x.innerText.trim()),
        waiting: [...new Set([...document.querySelectorAll('.bk-s.wait .nm')].map((x) => x.innerText.trim()))],
        sample: [...document.querySelectorAll('.bk-m')].slice(0, 2).map((x) => x.innerText.replace(/\\s+/g, ' ').trim()),
        fits: Math.max(0, ...[...document.querySelectorAll('.bk-m')].map((x) => x.getBoundingClientRect().right)) <= document.querySelector('.stage .bk').getBoundingClientRect().right + 1,
      })`);
      const sides = (data.bracket ?? []).flatMap((x) => x.match.sides.map((s) => s.competitor.name));
      console.log(`    ${bracket.name}: bracket with ${b.boxes} matches | the data has ${data.bracket?.length ?? 'none'} | teams placed: ${b.named.length}, the data has ${sides.length}`);
      for (const h of b.halves) console.log(`      ${h}`);
      console.log(`      empty slots read: ${b.waiting.slice(0, 5).join(' | ') || 'none are empty'}`);
      console.log(`      first matches: ${b.sample.join(' || ')}`);
      console.log(`      every match fits inside the card at 1440px: ${b.fits ? 'yes' : 'no, the rounds scroll sideways'}`);
      if (b.boxes !== (data.bracket?.length ?? 0) || [...b.named].sort().join() !== [...sides].sort().join()) throw new Error(`the bracket of ${e.name} does not match the data`);
      if (b.boxes) seen.brackets++;
      // Under the mouse a team's whole way through lights up, and only its own (Phase 12).
      const most = await js(`(() => {
        const all = [...document.querySelectorAll('.bk-s[data-bt]')];
        const times = {}; for (const x of all) times[x.dataset.bt] = (times[x.dataset.bt] ?? 0) + 1;
        const [team, n] = Object.entries(times).sort((x, y) => y[1] - x[1])[0] ?? [];
        if (!team) return null;
        const one = all.find((x) => x.dataset.bt === team);
        one.scrollIntoView({ block: 'center' });
        const r = one.getBoundingClientRect();
        return { team, n, name: one.innerText.trim(), x: r.right - 60, y: r.top + r.height / 2 };
      })()`);
      if (most) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: most.x, y: most.y });
      await wait(300);
      const lit = most && await js(`(() => { const hot = [...document.querySelectorAll('.bk-s.hot')]; return { name: ${JSON.stringify(most.name)}, n: ${most.n}, hot: hot.length, others: hot.filter((x) => x.dataset.bt !== ${JSON.stringify(most.team)}).length }; })()`);
      if (lit) {
        console.log(`      the mouse on ${lit.name.split('\n')[0]}: ${lit.hot} of its ${lit.n} places light up, and ${lit.others} of other teams`);
        if (lit.hot !== lit.n || lit.others) throw new Error(`the way of a team through the bracket of ${e.name} did not light up`);
      }
      await shot(`event-${slug}-bracket`);
      await shot(`event-${slug}-bracket-full`, true);
      await onPhone(`the bracket of ${e.name}`, `event-${slug}-bracket`);
      // A bracket match with a team in it opens its match page. Back returns to the event.
      const boxed = (data.bracket ?? []).find((x) => x.match.sides.length > 0);
      if (boxed) {
        await tap(`.bk-m[data-match="${boxed.match.id}"] .mlink`);
        await until(`document.querySelector('.mp')?.dataset.match === '${boxed.match.id}'`, 'the match page of a bracket match', 30_000);
        console.log(`    a click on a bracket match (${boxed.label || 'the first with a team'}) opens the match page of: ${await text('.mhead h1')}`);
        await js('history.back()');
        await eventReady(e.id);
      }
    } else {
      console.log('    this event has no bracket stage');
    }

    // Every team of the stage stands in its table, or in a list when there is no table (Phase 12). A tap on its row opens the
    // players it entered with; its name opens the team page (Collin, 2026-12-11).
    const stage = teamsOf(e);
    await openStage(e, stage);
    await until(`!!document.querySelector('.stage [data-grow][data-team]')`, 'the teams of the stage', 30_000);
    const lineup = stage.lineups.find((l) => l.players.length > 0) ?? stage.lineups[0];
    const sel = `.stage :is(.sr, .tm)[data-team="${lineup.team.id}"]`;
    const order = await js(`({ open: document.querySelectorAll('[data-lineup]').length, shown: [...document.querySelectorAll('.stage :is(.sr, .tm)[data-team]')].map((r) => Number(r.dataset.team)), table: !!document.querySelector('.stab') })`);
    const unnamed = stage.lineups.filter((l) => !order.shown.includes(l.team.id));
    console.log(`    ${stage.name}: its teams stand in ${order.table ? 'the table' : 'a list'}: ${order.shown.length} | entered but not there: ${unnamed.map((l) => l.team.name).join(', ') || 'none'} | players open before any tap: ${order.open}`);
    if (order.open) throw new Error('a team is open before any tap');
    if (unnamed.length) throw new Error(`${stage.name} does not show ${unnamed.length} of its ${stage.lineups.length} teams`);
    if (lineup.players.length) {
      // The arrow is not above the row's button, so a tap on it reaches the button. The middle of the row can be the name.
      // The players open in a small card over the page (Collin, 2026-12-17: "Pop-over card"): nothing on the page moves.
      const where = `[...document.querySelectorAll('.stage [data-part]')].map((c) => Math.round(c.getBoundingClientRect().top + scrollY)).join()`;
      const before = await js(where);
      await tap(`${sel} .tchev`);
      await until(`!!document.querySelector('[data-lineup="${lineup.team.id}"] .five li')`, 'the players of a team to open', 10_000);
      await wait(400);
      const inPop = `(() => { const p = document.querySelector('[data-lineup="${lineup.team.id}"]'), r = p.getBoundingClientRect(); return { expanded: document.querySelector('${sel} .mlink').getAttribute('aria-expanded'), handles: [...p.querySelectorAll('.five .pt b')].map((b) => b.innerText.trim()), links: [...p.querySelectorAll('.five a')].map((a) => a.getAttribute('href')), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, page: document.documentElement.scrollWidth <= innerWidth }; })()`;
      const wide = await js(inPop);
      const want = lineup.players.map((p) => p.handle);
      const pages = lineup.players.map((p) => `/player/${p.id}`);
      const moved = (await js(where)) !== before;
      console.log(`    a tap on ${lineup.team.name} opens its players: ${wide.handles.join(' · ')} | the data has ${want.join(' · ')} | each opens its player page: ${[...wide.links].sort().join() === [...pages].sort().join() ? 'yes' : 'NO'} | on screen at 1440px: ${wide.inside ? 'yes' : 'NO'} | the page moved: ${moved ? 'YES' : 'no'}`);
      if (wide.expanded !== 'true' || [...wide.handles].sort().join() !== [...want].sort().join() || [...wide.links].sort().join() !== [...pages].sort().join()) throw new Error(`the players of ${lineup.team.name} do not match the data`);
      if (moved) throw new Error(`the event page moved when the players of ${lineup.team.name} opened`);
      await shot(`event-${slug}-teams`);
      await size(360, 780, true);
      await settle();
      // The narrower page is longer: the row is brought back to where a finger would have pressed it.
      await js(`document.querySelector('${sel}').scrollIntoView({ block: 'center' })`);
      await wait(500);
      const narrow = await js(inPop);
      console.log(`    the same players at 360px: on screen: ${narrow.inside ? 'yes' : 'NO'} | the page scrolls sideways: ${narrow.page ? 'no' : 'YES'}`);
      await onPhone(`the teams with the players of ${lineup.team.name} open`, `event-${slug}-teams`);
      await size(1440, 900);
      await settle();
      if (!wide.inside || !narrow.inside) throw new Error(`the players of ${lineup.team.name} are not fully on screen`);
      // Esc closes it.
      for (const type of ['rawKeyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await until(`!document.querySelector('[data-lineup]')`, 'Esc to close the players', 5_000);
    }
    // The mouse rests on the row first: the row moves under it, and its name must stay above the button that covers the row.
    await js(`document.querySelector('${sel}').scrollIntoView({ block: 'center' })`);
    const spot = await js(`(() => { const r = document.querySelector('${sel} .tn a').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...spot });
    await wait(500);
    await tap(`${sel} .tn a`);
    await teamReady(lineup.team.id);
    await settle();
    const teamData = await api(`/api/team/${lineup.team.id}`);
    const tp = await js(`({
      title: document.title, name: ${tidy}(document.querySelector('.phead h1')), facts: ${tidy}(document.querySelector('.ph-facts')),
      form: document.querySelector('.form')?.getAttribute('aria-label') ?? null, next: ${tidy}(document.querySelector('.next')),
      after: document.querySelectorAll('[data-part=upcoming] .srow').length,
      results: [...document.querySelectorAll('[data-part=results] .srow')].map(${rowWords}), notes: ${notes},
      roster: [...document.querySelectorAll('[data-part=roster] .roster li')].map(${tidy}),
      events: [...document.querySelectorAll('[data-part=events] .erow b')].map((x) => x.innerText.trim()),
      liquipedia: document.querySelector('.ph-acts a.out')?.href ?? null,
    })`);
    console.log(`    team page, opened from the event: "${tp.name}" | ${tp.facts} | tab title: ${tp.title}`);
    console.log(`      ${tp.form ?? 'no results yet, so no form'}`);
    console.log(`      next: ${tp.next ?? 'no match scheduled'}${tp.after ? ` | ${tp.after} more after that` : ''}`);
    console.log(`      results shown: ${tp.results.length} | the data has ${teamData.results?.length ?? 'none'} | latest: ${tp.results[0] ?? 'none'} | notes in the cards' top right: ${tp.notes.join(' | ') || 'none'}`);
    console.log(`      roster (${tp.roster.length}): ${tp.roster.join(' | ')}`);
    console.log(`      events: ${tp.events.join(' | ') || 'none'} | Liquipedia link: ${tp.liquipedia}`);
    const active = teamData.team.players.filter((p) => p.active).length;
    if (tp.name !== teamData.team.name || tp.roster.length !== active) throw new Error(`the team page of ${teamData.team.name} does not match the data`);
    if (tp.notes.length) throw new Error(`a card on the team page of ${teamData.team.name} has a note in its top right`);
    // No "Show all": the results grow as the page scrolls (Collin, 2026-12-17). Scrolled to the end, every one is there.
    const grown = await scrollToEnd(`document.querySelectorAll('[data-part=results] .srow').length`);
    console.log(`      results drawn as the page scrolls down: ${grown.join(' → ')} | the data has ${teamData.results?.length ?? 'none'}`);
    if (grown[grown.length - 1] < (teamData.results?.length ?? 0)) throw new Error(`scrolled to its end, the team page of ${teamData.team.name} shows ${grown[grown.length - 1]} of ${teamData.results.length} results`);
    // Each player's country is a flag, named on hover, in place of its name; a player with no photo has the blank profile picture (Collin, 2026-12-28).
    const people = await js(`[...document.querySelectorAll('[data-part=roster] .roster li')].map((li) => ({ flag: li.querySelector('.flag')?.getAttribute('aria-label') ?? null, line: li.querySelector('.pt small')?.innerText ?? '', photo: !!li.querySelector('.face img'), blank: !!li.querySelector('.face svg') }))`);
    const flags = people.filter((p) => p.flag);
    const flagged = teamData.team.players.filter((p) => p.active && hasFlag(p.country)).length;
    console.log(`      flags: ${flags.length} of ${flagged} players whose country has one (${flags.map((p) => p.flag).join(', ') || 'none'}) | photos: ${people.filter((p) => p.photo).length} | blank pictures: ${people.filter((p) => p.blank).length}`);
    if (people.some((p) => !p.photo && !p.blank)) throw new Error('a player in the roster has neither a photo nor the blank picture');
    if (flags.some((p) => p.line.includes(p.flag))) throw new Error('a roster line shows its country both as a flag and in words');
    if (flags.length !== flagged) throw new Error(`the roster shows ${flags.length} flags where the data has ${flagged} countries with a flag`);
    const last = teamData.results?.[0];
    const i = last ? last.sides.findIndex((s) => s.competitor.kind === 'team' && s.competitor.id === lineup.team.id) : -1;
    if (last && i >= 0 && last.sides.length === 2) {
      const lead = `${last.winner === null ? '' : last.winner === i ? 'W | ' : 'L | '}${last.sides[1 - i].competitor.name} | ${last.sides[i].score} – ${last.sides[1 - i].score}`;
      console.log(`      latest result reads as the data says ("${lead}"): ${tp.results[0]?.startsWith(lead) ? 'yes' : 'NO'}`);
      if (!tp.results[0]?.startsWith(lead)) throw new Error(`the latest result on the team page of ${teamData.team.name} is wrong`);
      known ??= { team: lineup.team, match: last, event: e };
    }
    seen.teams++;
    await js('scrollTo(0, 0)');
    await shot(`team-${slug}`);
    await shot(`team-${slug}-full`, true);
    await onPhone(`the team page of ${tp.name}`, `team-${slug}`);
    // An event in the team's Events card opens that event. Back returns to the team.
    const listed = await js(`document.querySelector('[data-part=events] .erow')?.dataset.event ?? null`);
    if (listed) {
      await tap(`[data-part=events] .erow[data-event="${listed}"] .mlink`);
      await eventReady(listed);
      console.log(`      a click on the first event in its Events card (${tp.events[0]}) opens the event page of: ${await text('.phead h1')}`);
      if ((await text('.phead h1')) !== tp.events[0]) throw new Error(`the Events card of ${tp.name} opened the wrong event`);
      await js('history.back()');
      await teamReady(lineup.team.id);
    }

    // One of its players, opened with a click on the roster. Then back to the team through the player's team button.
    // The data can have no roster for a team made for one event. Then the player comes from the event's own line-up.
    if (tp.roster.length || lineup.players.length) {
      const where = tp.roster.length ? 'the roster' : 'its address (the data has no roster for this team, only the line-up of the event)';
      if (tp.roster.length) await tap('[data-part=roster] .roster li a');
      else await send('Page.navigate', { url: `${SITE}/player/${lineup.players[0].id}` });
      await playerReady(tp.roster.length ? undefined : lineup.players[0].id);
      await settle();
      const playerId = await js(`document.querySelector('.mp').dataset.player`);
      const playerData = await api(`/api/player/${playerId}`);
      const pp = await js(`({
        title: document.title, name: ${tidy}(document.querySelector('.phead h1')), facts: ${tidy}(document.querySelector('.ph-facts')),
        team: ${tidy}(document.querySelector('.pteam a')), form: document.querySelector('.form')?.getAttribute('aria-label') ?? null,
        next: ${tidy}(document.querySelector('.next')), results: document.querySelectorAll('[data-part=results] :is(.srow, .mini)').length,
        sided: document.querySelectorAll('[data-part=results] .srow:not(.both)').length, latest: ${tidy}(document.querySelector('[data-part=results] :is(.srow, .mini)')),
        teamCard: !!document.querySelector('[data-part=team]'), notes: ${notes},
      })`);
      console.log(`    player page, opened from ${where}: "${pp.name}" | ${pp.facts} | team: ${pp.team} | tab title: ${pp.title}`);
      console.log(`      ${pp.form ?? 'no form'} | next: ${pp.next ?? 'no match scheduled'}`);
      console.log(`      matches shown: ${pp.results} (${pp.sided} for the current team, with a win or loss) | the data has ${playerData.results?.length ?? 'none'} | latest: ${pp.latest ?? 'none'}`);
      console.log(`      a Team card: ${pp.teamCard ? 'YES' : 'none'} | notes in the cards' top right: ${pp.notes.join(' | ') || 'none'}`);
      if (pp.name !== playerData.player.handle) throw new Error(`the player page of ${playerData.player.handle} does not match the data`);
      // No Team card, and no position or game under the name: the team is the button there (Collin, 2026-12-17).
      if (pp.teamCard || pp.notes.length || /\bPosition\b/.test(pp.facts ?? '')) throw new Error(`the player page of ${pp.name} has a Team card, a note in a card's top right, or a position under the name`);
      const played = await scrollToEnd(`document.querySelectorAll('[data-part=results] :is(.srow, .mini)').length`);
      console.log(`      matches drawn as the page scrolls down: ${played.join(' → ')} | the data has ${playerData.results?.length ?? 'none'}`);
      if (played[played.length - 1] < (playerData.results?.length ?? 0)) throw new Error(`scrolled to its end, the player page of ${pp.name} shows ${played[played.length - 1]} of ${playerData.results.length} matches`);
      const pf = await js(`({ flag: document.querySelector('.ph-facts .flag')?.getAttribute('aria-label') ?? null, photo: !!document.querySelector('.phead .em img'), blank: !!document.querySelector('.phead .em.tile svg') })`);
      console.log(`      country: ${pf.flag ? `the flag of ${pf.flag}` : `no flag (the data says ${playerData.player.country ?? 'nothing'})`} | picture: ${pf.photo ? 'a photo' : pf.blank ? 'the blank picture' : 'NONE'}`);
      if (!pf.photo && !pf.blank) throw new Error('the player page has neither a photo nor the blank picture');
      if (hasFlag(playerData.player.country) !== !!pf.flag) throw new Error(`the player page ${pf.flag ? 'shows a flag the data does not give' : 'shows no flag for a country that has one'}`);
      if (pf.flag && pp.facts.includes(pf.flag)) throw new Error('the player page shows the country both as a flag and in words');
      seen.players++;
      await js('scrollTo(0, 0)');
      await shot(`player-${slug}`);
      await shot(`player-${slug}-full`, true);
      await onPhone(`the player page of ${pp.name}`, `player-${slug}`);
      const club = playerData.player.team;
      if (tp.roster.length && club?.id !== lineup.team.id) throw new Error(`${pp.name} is in the roster of ${tp.name}, but the player page names another team`);
      if (club) {
        await tap('.pteam a');
        await teamReady(club.id);
        console.log(`      the team button on the player page leads to: ${await text('.phead h1')}`);
      } else console.log('      the data has no team for this player, so there is no team button to press');
    }
  }

  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: shiftWatch });

  if (chosen.length < 2) {
    console.log(`  NOT TESTED in two games: ${chosen.length} event(s) with teams, in different games, could be found right now.`);
  } else {
    console.log(`  in two games (${chosen.map((e) => e.game.name).join(' and ')}): event pages 2, team pages ${seen.teams}, player pages ${seen.players} | standings tables shown: ${seen.tables} | brackets shown: ${seen.brackets}`);
    if (seen.teams < 2 || seen.players < 2) throw new Error('the team and player pages were not both shown for two games');
    // A smaller event often has no standings table or no bracket. Then that part is a gap, not a failure.
    if (smallerUsed.size) {
      if (!seen.tables) console.log('  NOT TESTED: no standings table was shown (only smaller events had their teams listed)');
      if (!seen.brackets) console.log('  NOT TESTED: no bracket was shown (only smaller events had their teams listed)');
    } else if (!seen.tables || !seen.brackets) throw new Error('the event pages showed no standings table or no bracket');
  }

  await guard('step 17');
  console.log(`=== 18. Following from a team page${YOUR_TEAMS ? ', and the way to it from Your teams' : ''} ===`);
  if (!FOLLOWING) {
    console.log('  off: following is switched off (Phase 11), so there is no Follow button to press');
  } else if (!known) {
    console.log('  NOT TESTED: no team page was opened in step 17.');
  } else {
    await send('Page.navigate', { url: `${SITE}/team/${known.team.id}` });
    await teamReady(known.team.id);
    await tap('.ph-acts .chip[aria-pressed]');
    await until(`document.querySelector('.ph-acts .chip[aria-pressed]').getAttribute('aria-pressed') === 'true'`, 'the Follow button to turn on');
    const saved = await js(`JSON.parse(localStorage.getItem('following')).teams.map((t) => t.id + ' ' + t.name + ' ' + t.game)`);
    console.log(`  pressed Follow on ${known.team.name}: the button reads "${await text('.ph-acts .chip[aria-pressed]')}" | saved list: ${JSON.stringify(saved)}`);
    if (YOUR_TEAMS) {
      await tap('.back');
      await until(`!!document.querySelector('.s-teams [data-follow="team-${known.team.id}"]')`, 'the team in Your teams on the home page', 30_000);
      console.log(`  back on the scores, Your teams shows: ${await text(`.s-teams [data-follow="team-${known.team.id}"]`)}`);
      await tap(`.s-teams [data-follow="team-${known.team.id}"] .nlink`);
      await teamReady(known.team.id);
      console.log(`  a click on its name in Your teams opens: ${await text('.phead h1')} | still following: ${await js(`document.querySelector('.ph-acts .chip[aria-pressed]').getAttribute('aria-pressed')`)}`);
    } else {
      // The press is kept: the page opened again says Following.
      await send('Page.reload');
      await teamReady(known.team.id);
      const still = await js(`document.querySelector('.ph-acts .chip[aria-pressed]').getAttribute('aria-pressed')`);
      console.log(`  the team page opened again: still following: ${still}`);
      if (still !== 'true') throw new Error('the follow pressed on a team page was not kept');
    }
    await tap('.ph-acts .chip[aria-pressed]');
    await until(`document.querySelector('.ph-acts .chip[aria-pressed]').getAttribute('aria-pressed') === 'false'`, 'the Follow button to turn off');
    console.log(`  pressed again: "${await text('.ph-acts .chip[aria-pressed]')}" | saved teams: ${await js(`JSON.parse(localStorage.getItem('following')).teams.length`)}`);
  }

  await guard('step 18');
  console.log('=== 19. The ways into the new pages: a match page, Events, the schedule, and search ===');
  if (!known) {
    console.log('  NOT TESTED: no team page was opened in step 17.');
  } else {
    // From a result on the team page to its match page, and from there to the event and back to a team.
    // Step 18 used to leave the browser on this team's page; with following off (Phase 11) it opens nothing, so open it here.
    await send('Page.navigate', { url: `${SITE}/team/${known.team.id}` });
    await teamReady(known.team.id);
    await tap(`[data-part=results] [data-match="${known.match.id}"] .mlink`);
    await until(`document.querySelector('.mp')?.dataset.match === '${known.match.id}'`, 'the match page of the latest result', 30_000);
    console.log(`  a result row on the team page opens its match: ${await text('.mhead h1')}`);
    await tap('.mhead .ev a');
    await eventReady(known.match.event.id);
    console.log(`  the event name on the match page opens: ${await text('.phead h1')}`);
    await js('history.back()');
    await until(`document.querySelector('.mp')?.dataset.match === '${known.match.id}' && !!document.querySelector('.lu li a, [data-part=lineups] .quiet')`, 'the match page again, with its lineups', 30_000);
    const names = await js(`[...document.querySelectorAll('.mhead .who h2 a')].map((a) => a.innerText.trim() + ' -> ' + a.getAttribute('href'))`);
    console.log(`  team names in the match header are links: ${names.join(' | ')}`);
    if (await js(`!!document.querySelector('.lu li a')`)) {
      const who = await text('.lu li a b');
      await tap('.lu li a');
      await playerReady();
      console.log(`  a player in the lineups (${who}) opens the player page of: ${await text('.phead h1')}`);
      await js('history.back()');
      await until(`document.querySelector('.mp')?.dataset.match === '${known.match.id}'`, 'the match page again');
    } else {
      console.log('  this match lists no lineups, so a lineup link was not tested');
    }
    await tap('.mhead .who h2 a');
    await until(`!!document.querySelector('.mp')?.dataset.team`, 'a team page from the match header', 30_000);
    console.log(`  the first team name in the match header opens the team page of: ${await text('.phead h1')}`);

    // From the home page.
    await send('Page.navigate', { url: SITE });
    await until(`!!document.querySelector('.s-events .erow, .s-events .quiet') && !!document.querySelector('.sched .grp:not(.skel), .sched .empty')`, 'the home page');
    await settle();
    if (await js(`!!document.querySelector('.s-events .erow')`)) {
      const row = await js(`({ id: document.querySelector('.s-events .erow').dataset.event, name: document.querySelector('.s-events .erow b').innerText.trim() })`);
      await tap('.s-events .erow .mlink');
      await eventReady(row.id);
      console.log(`  a row in Events (${row.name}) opens the event page of: ${await text('.phead h1')}`);
      await js('history.back()');
      await until(`!!document.querySelector('.sched .grp:not(.skel), .sched .empty')`, 'the home page again');
      await settle();
    } else {
      console.log('  Events is empty right now, so its link was not tested');
    }
    if (await js(`!!document.querySelector('.sched .grp-h .nlink')`)) {
      const row = await js(`({ id: document.querySelector('.sched .grp').dataset.event, name: document.querySelector('.sched .grp-h .nlink').innerText.trim() })`);
      await tap('.sched .grp-h .nlink');
      await eventReady(row.id);
      console.log(`  an event name in the schedule (${row.name}) opens the event page of: ${await text('.phead h1')}`);
    } else {
      console.log('  the schedule is empty right now, so its link was not tested');
    }
    // Search: type the team's name, click the result.
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await js(`(() => { const i = document.querySelector('.search input'); i.focus(); i.select(); })()`);
    await send('Input.insertText', { text: known.team.name.toLowerCase().slice(0, 40) });
    await wait(500);
    await until(`document.querySelector('.results')?.getAttribute('aria-busy') === 'false'`, `search results for "${known.team.name}"`, 25_000);
    if (await js(`!!document.querySelector('.results [data-team="${known.team.id}"]')`)) {
      await tap(`.results [data-team="${known.team.id}"] .tinfo`);
      await teamReady(known.team.id);
      console.log(`  a click on the search result for "${known.team.name}" opens the team page of: ${await text('.phead h1')} | results closed: ${await js(`!document.querySelector('.results')`)}`);
      if (await js(`!!document.querySelector('.results')`)) throw new Error('the search results stayed open over the page they led to');
    } else {
      console.log(`  search did not list ${known.team.name} under that exact name, so the result link was not tested: ${await text('.results')}`);
    }
  }

  await guard('step 19');
  console.log('=== 20. A player with no team (a one-on-one game) ===');
  // SHIN, StarCraft II. A fixed number, because the home page rarely has a one-on-one match to find one through.
  // StarCraft has been left out of the lists since Phase 9b, but its pages still open by address, and this is the only
  // test of a one-on-one player's page, which fighting games will need.
  await send('Page.navigate', { url: `${SITE}/player/43052` });
  await playerReady(43052);
  await settle();
  const solo = await js(`({
    name: ${tidy}(document.querySelector('.phead h1')), facts: ${tidy}(document.querySelector('.ph-facts')), team: !!document.querySelector('.pteam a'), rail: !!document.querySelector('.mrail'),
    form: document.querySelector('.form')?.getAttribute('aria-label') ?? null, rows: [...document.querySelectorAll('[data-part=results] .srow')].slice(0, 2).map(${rowWords}),
    count: document.querySelectorAll('[data-part=results] .srow').length,
  })`);
  console.log(`  "${solo.name}" | ${solo.facts} | team button: ${solo.team ? 'yes' : 'none'} | side column: ${solo.rail ? 'yes' : 'none'}`);
  console.log(`  ${solo.form ?? 'no form'} | ${solo.count} of their own results, each with a win or loss | ${solo.rows.join(' || ')}`);
  if (!solo.name || solo.team || !solo.count) throw new Error('the page of a player with no team is wrong');
  await shot('player-solo');

  await guard('step 20');
  console.log('=== 21. Addresses of the new pages that lead nowhere ===');
  const someEvent = chosen[0]?.id ?? 1;
  const before21 = pandaCalls();
  for (const [what, url, want] of [
    ['a team number that is not a number', '/api/team/abc', 400], ['player number 0', '/api/player/0', 400], ['a ten-digit event number', '/api/event/1234567890', 400],
    ['a stage that is not a number', `/api/event/${someEvent}/stage/x`, 400], ['a team page for a bad number', '/team/abc', 404], ['an event page for a bad number', '/event/1.5', 404],
  ]) {
    const res = await fetch(SITE + url);
    console.log(`  ${what}: HTTP ${res.status}`);
    if (res.status !== want) throw new Error(`${url} answered ${res.status}, not ${want}`);
  }
  console.log(`  PandaScore calls caused by those: ${counted(pandaCalls() - before21)}`);
  for (const [what, url, want] of [['a team that does not exist', '/api/team/999999999', 404], ['a player that does not exist', '/api/player/999999999', 404], ['an event that does not exist', '/api/event/999999999', 404], ['a stage of another event', `/api/event/${someEvent}/stage/1`, 404]]) {
    const res = await fetch(SITE + url);
    console.log(`  ${what}: HTTP ${res.status} | ${(await res.json()).error}`);
    if (res.status !== want) throw new Error(`${url} answered ${res.status}, not ${want}`);
  }
  expecting = /999999999/;
  for (const kind of ['team', 'player', 'event']) {
    await send('Page.navigate', { url: `${SITE}/${kind}/999999999` });
    await until(`!!document.querySelector('.mp .empty')`, `the ${kind} page for a number that does not exist`);
    const says = await text('.mp .empty');
    console.log(`  the ${kind} page for a number that does not exist says: ${JSON.stringify(says)}`);
    // The same box also carries "unavailable right now". Only "there is no such thing" is the right answer here.
    if (!says.startsWith(`There is no ${kind} with that number`)) throw new Error(`the ${kind} page for a number that does not exist says something else`);
  }
  await wait(1500);
  expecting = null;

  await guard('step 21');
  console.log('=== 22. Hide scores: no score, winner, standings, or game result on any page ===');
  if (!HIDE_SCORES) console.log('  off: Hide scores is switched off in the site for now (Phase 9b), so there is nothing to try');
  else {
    // What a score looks like in text: "2 – 1". A date range ("Dec 2 – 13") is not one.
    const SCORE = String.raw`/(?<!(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) )\b\d{1,3} ?– ?\d{1,3}\b/`;
    // Everything on the page that gives a result away. It is run with the switch off first, to prove it can see scores.
    const leaks = () => js(`(() => {
      const flat = (s) => (s ?? '').replace(/\\s+/g, ' ').trim();
      const found = [];
      // 1. Text that reads like a score, or says which game a series is in, in any card, row, or header.
      for (const e of document.querySelectorAll('main :is(.hero:not(.up), .lc, .mn, .row, .trow, .srow, .mhead, .next, .bk-m, .card-h, .stab tr, .gp, .gms)')) {
        const t = flat(e.innerText);
        if (${SCORE}.test(t)) found.push('a score: ' + t.slice(0, 70));
        else if (/\\bGame \\d/.test(t)) found.push('a game number: ' + t.slice(0, 70));
      }
      // 2. Marks that give a result away without a number: a dimmed loser, a W or L, the form squares, a standings or games table.
      for (const e of document.querySelectorAll('main :is(.lose, .srow.lost, .smark.wl, .form, .stab, .gp, .mhead[data-lost], .gms, .gd)')) found.push('a result mark (' + e.className + '): ' + flat(e.innerText).slice(0, 50));
      // 3. Words read out by a screen reader.
      for (const e of document.querySelectorAll('main [aria-label]')) if (${SCORE}.test(e.getAttribute('aria-label'))) found.push('a spoken score: ' + e.getAttribute('aria-label').slice(0, 70));
      return [...new Set(found)];
    })()`);
    const clean = async (what, counted = '') => {
      const found = await leaks();
      console.log(`  ${what}${counted ? ` (${counted})` : ''}: ${found.length ? `${found.length} LEAKS` : 'nothing gives a result away'}`);
      for (const f of found.slice(0, 5)) console.log(`    ${f}`);
      if (found.length) throw new Error(`with Hide scores on, ${what} still shows a result`);
    };
    const isOn = () => js(`document.documentElement.hasAttribute('data-noscores')`);
    const flip = async (on) => {
      if ((await isOn()) !== on) await tap('.top .sw');
      await until(`document.documentElement.hasAttribute('data-noscores') === ${on} && document.querySelector('.top .sw').getAttribute('aria-checked') === '${on}'`, `the Hide scores switch to turn ${on ? 'on' : 'off'}`);
    };
    const matchOpen = (id) => until(`document.querySelector('.mp')?.dataset.match === '${id}' && !!document.querySelector('.mhead .big')`, `the page of match ${id}`, 30_000);
    const homeReady = () => until(`!document.querySelector('.s-live .skel, .sched .skel') && !!document.querySelector('.sched .grp, .sched .empty') && !!document.querySelector('.s-events .erow, .s-events .quiet')`, 'the home page', 30_000);
    const dayOf = async (offset) => { const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() + offset); const to = new Date(from); to.setDate(to.getDate() + 1); return (await api(`/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`)).matches ?? []; };
    const played = (m) => m.status === 'finished' && !m.forfeit && m.sides.length === 2 && m.winner !== null && m.games.some((g) => g.status === 'finished' && g.winner !== null);

    // A finished match, by its address. First with scores showing: the search for leaks must find them.
    const done = [...(await dayOf(0)), ...(await dayOf(-1))].filter(played).sort((a, b) => 'sabcd'.indexOf(a.tier ?? 'd') - 'sabcd'.indexOf(b.tier ?? 'd'))[0];
    if (!done) {
      console.log('  NOT TESTED: no finished match with game results today or yesterday, so Hide scores was not tried on one.');
    } else {
      await send('Page.navigate', { url: `${SITE}/match/${done.id}` });
      await matchOpen(done.id);
      await until(`!!document.querySelector('[data-part=games] .strip, [data-part=games] .quiet')`, 'the Games card');
      await flip(false);
      const before = await leaks();
      console.log(`  ${done.sides.map((s) => s.competitor.name).join(' vs ')}, finished, switch off: the search finds ${before.length} things that give the result away, such as "${before[0] ?? ''}"`);
      if (before.length < 2) throw new Error('the search for leaks does not see the scores of a finished match, so it proves nothing');
      await flip(true);
      console.log(`  one click on the switch: on | saved in the browser: ${await js(`localStorage.getItem('noscores')`)} | header reads: ${await text('.mhead .h-end')} | Games card: ${await text('[data-part=games] .quiet')}`);
      await until(`!!document.querySelector('[data-part=stage] .mn, [data-part=stage] .quiet, [data-part=meetings] .mn, [data-part=meetings] .quiet') || !document.querySelector('[aria-busy=true]')`, 'the side column', 30_000);
      await settle();
      await clean('the finished match page', `${await js(`document.querySelectorAll('.mrail .mn').length`)} other matches listed beside it`);
      await js('scrollTo(0, 0)');
      await shot('hide-match-finished');

      // Opened again by its address. A recorder is put in the page before anything loads, and notes any score that is ever drawn.
      const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__drawn = []; new MutationObserver(() => { const t = (document.querySelector('main')?.innerText ?? '').replace(/\\s+/g, ' '); const m = t.match(${SCORE}); if (m) window.__drawn.push(m[0]); }).observe(document, { childList: true, subtree: true, characterData: true });` });
      await send('Page.reload');
      await matchOpen(done.id);
      await until(`!!document.querySelector('[data-part=games] .quiet')`, 'the Games card after a reload');
      await wait(2500);
      const drawn = await js('window.__drawn');
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
      console.log(`  after a reload the switch is still on: ${await isOn()} | scores drawn at any moment while the page loaded: ${drawn.length ? drawn.slice(0, 3).join(', ') : 'none'}`);
      if (!(await isOn()) || drawn.length) throw new Error('Hide scores did not survive a reload, or a score was drawn while the page loaded');
      await clean('the finished match page after a reload');
    }
    await flip(true);

    // A live match.
    let liveOne = ((await api('/api/live')).matches ?? []).filter((m) => m.status === 'live' && m.sides.length === 2).sort((a, b) => 'sabcd'.indexOf(a.tier ?? 'd') - 'sabcd'.indexOf(b.tier ?? 'd'))[0];
    if (!liveOne) {
      // None is on. Finished matches are handed to this test browser as live, so the live cards and a live match page are still looked at.
      // Only the answers this browser receives are changed. The site and its data are not touched.
      const pool = [...(await dayOf(0)), ...(await dayOf(-1))].filter(played);
      const big = pool.filter((m) => 'sab'.includes(m.tier ?? '-')).slice(0, 3);
      const lower = pool.find((m) => !'sab'.includes(m.tier ?? '-'));
      const made = [...big, ...(lower ? [lower] : [])].map((m) => ({ ...m, status: 'live', endedAt: null, winner: null }));
      if (!made.length) {
        console.log('  NOT TESTED: no match is live right now and none was played today or yesterday, so Hide scores was not tried on a live match.');
      } else {
        standIn = (address) => (address.endsWith('/api/live') ? JSON.stringify({ matches: made }) : address.endsWith(`/api/match/${made[0].id}`) ? JSON.stringify({ match: made[0] }) : null);
        await send('Fetch.enable', { patterns: [{ urlPattern: `${SITE}/api/live*` }, { urlPattern: `${SITE}/api/match/${made[0].id}` }] });
        [liveOne] = made;
        console.log(`  STAND-IN: no match is live right now. ${made.length} finished matches are shown to this test browser as live (${made.map((m) => m.sides.map((s) => s.competitor.name).join(' vs ')).join(' ; ')}). A real live match is still to be checked.`);
      }
    }
    if (liveOne) {
      await send('Page.navigate', { url: `${SITE}/match/${liveOne.id}` });
      await matchOpen(liveOne.id);
      await settle();
      if ((await js(`document.querySelector('.mp').dataset.status`)) === 'live') {
        // The same page with the switch off, to prove the search sees a live score when one is shown.
        await flip(false);
        await until(`${SCORE}.test(document.querySelector('.mhead .big')?.innerText.replace(/\\s+/g, ' ') ?? '')`, 'the live score to show with the switch off');
        const shown = await leaks();
        await flip(true);
        console.log(`  a live match page (${liveOne.sides.map((s) => s.competitor.name).join(' vs ')}): with the switch off the search finds ${shown.length} things, such as "${(shown[0] ?? '').slice(0, 80)}" | with it on the header reads: ${await text('.mhead .h-end')}`);
        if (!shown.length) throw new Error('the search for results found nothing on a live match page with scores showing');
        await clean('the live match page');
        await js('scrollTo(0, 0)');
        await shot('hide-match-live');
      } else {
        console.log('  NOT TESTED: the live match ended while the check was running.');
      }
    }

    // A team and one of its players. The team is followed here, so it has a row in Your teams further down.
    if (!known) {
      console.log('  NOT TESTED: no team page was opened in step 17, so Hide scores was not tried on a team or a player page.');
    } else {
      await send('Page.navigate', { url: `${SITE}/team/${known.team.id}` });
      await teamReady(known.team.id);
      await settle();
      const rows = await js(`[...document.querySelectorAll('[data-part=results] .srow')].map(${rowWords})`);
      console.log(`  team page of ${known.team.name}: ${rows.length} results, the first reads "${rows[0] ?? ''}" | "Last 5" squares: ${(await js(`!!document.querySelector('.form')`)) ? 'SHOWN' : 'gone'}`);
      await clean('the team page', `${rows.length} results`);
      await js('scrollTo(0, 0)');
      await shot('hide-team');
      if (FOLLOWING) {
        await tap('.ph-acts .chip[aria-pressed]');
        await until(`document.querySelector('.ph-acts .chip[aria-pressed]').getAttribute('aria-pressed') === 'true'`, 'the Follow button to turn on');
      }
      if (await js(`!!document.querySelector('[data-part=roster] .roster li a')`)) {
        await tap('[data-part=roster] .roster li a');
        await playerReady();
        await settle();
        await clean(`the player page of ${await text('.phead h1')}`, `${await js(`document.querySelectorAll('[data-part=results] :is(.srow, .mini)').length`)} matches`);
      }
    }

    // An event: a stage with a table, and a bracket that has matches played in it.
    const tabled = whole.find((e) => tableOf(e));
    if (!tabled) {
      console.log('  NOT TESTED: no event with a standings table is on, so Hide scores was not tried on one.');
    } else {
      await send('Page.navigate', { url: `${SITE}/event/${tabled.id}` });
      await eventReady(tabled.id);
      await openStage(tabled, tableOf(tabled));
      await until(`!!document.querySelector('[data-part=standings] :is(.stab, .quiet)') && !!document.querySelector('[data-part=matches]')`, 'the standings card', 30_000);
      console.log(`  ${tabled.name}, ${tableOf(tabled).name}: the standings card reads: ${await text('[data-part=standings] .quiet')}`);
      await clean('the standings stage of an event', `${await js(`document.querySelectorAll('[data-part=matches] .mn').length`)} matches listed beside it`);
      await shot('hide-event-standings');
    }
    let bracketed = null;
    for (const e of whole) {
      for (const s of e.stages.filter((x) => x.hasBracket)) {
        const data = bracketed ? null : await api(`/api/event/${e.id}/stage/${s.id}`);
        const count = (data?.bracket ?? []).filter((b) => ['live', 'finished'].includes(b.match.status) && b.match.sides.length === 2).length;
        if (count) bracketed = { e, s, count };
      }
    }
    if (!bracketed) {
      console.log('  NOT TESTED: no bracket with a played match is on, so Hide scores was not tried on one.');
    } else {
      await send('Page.navigate', { url: `${SITE}/event/${bracketed.e.id}` });
      await eventReady(bracketed.e.id);
      await openStage(bracketed.e, bracketed.s);
      await until(`!!document.querySelector('.stage .bk-m')`, 'the bracket', 30_000);
      await settle();
      console.log(`  ${bracketed.e.name}, ${bracketed.s.name}: a bracket with ${bracketed.count} played matches. One of them reads: ${await text('.bk-m:is([data-status=finished], [data-status=live])')}`);
      await clean('the bracket of an event', `${bracketed.count} played matches`);
      await shot('hide-event-bracket');
    }

    // The home page: today, then yesterday, where most rows are finished.
    await send('Page.navigate', { url: SITE });
    await homeReady();
    await settle();
    const mine = known && YOUR_TEAMS ? await text(`.s-teams [data-follow="team-${known.team.id}"] .tstat`) : null;
    console.log(`  home, today: ${await js(`document.querySelectorAll('.hero:not(.up), .lc, .s-live .low').length`)} live matches shown, ${await js(`document.querySelectorAll('.sched .row').length`)} schedule rows${known && YOUR_TEAMS ? ` | Your teams, ${known.team.name}: ${mine ?? 'no match to show'}` : ''}`);
    const featured = await js(`(document.querySelector('.s-live .hero:not(.up)')?.innerText ?? '').replace(/\\s+/g, ' ').trim().slice(0, 110)`);
    if (featured) console.log(`    the featured live card reads: ${featured}`);
    await clean('the home page, today');
    await js('scrollTo(0, 0)');
    await shot('hide-home');
    await js(`(() => { const days = [...document.querySelectorAll('.days .day')]; days[days.findIndex((d) => d.getAttribute('aria-pressed') === 'true') - 1].click(); })()`);
    await wait(600);
    await homeReady();
    await settle();
    const finals = await js(`document.querySelectorAll('.sched .row.fin').length`);
    console.log(`  home, yesterday: ${finals} finished rows, the first reads "${await text('.sched .row.fin')}"`);
    await clean('the home page, yesterday', `${finals} finished rows`);
    await shot('hide-home-yesterday', true);

    // On a phone the switch must fit in the header.
    await size(360, 780, true);
    await settle();
    const phone = await js(`({ page: document.documentElement.scrollWidth, screen: innerWidth, sw: document.querySelector('.top .sw').getBoundingClientRect().width, label: getComputedStyle(document.querySelector('.top .sw b')).display })`);
    console.log(`  at 360px: page width ${phone.page}px on a ${phone.screen}px screen | the switch is ${Math.round(phone.sw)}px wide, its label is ${phone.label === 'none' ? 'hidden (still read out)' : 'shown'}`);
    await shot('hide-home-phone-360');
    await size(1440, 900);
    await settle();
    if (phone.page > phone.screen) throw new Error('with the Hide scores switch, the header scrolls sideways on a phone');

    // Off again: the scores come back, and the choice is forgotten.
    await flip(false);
    const back = await leaks();
    console.log(`  switch off: ${back.length} things give a result away again | saved in the browser: ${await js(`localStorage.getItem('noscores')`)}`);
    if (finals && !back.length) throw new Error('the scores did not come back when Hide scores was switched off');

    // Another tab switches it on. This tab hears of it the way a real second tab would tell it: the browser's "storage" event.
    const fromOtherTab = (value) => js(`(() => { ${value ? `localStorage.setItem('noscores', '1')` : `localStorage.removeItem('noscores')`}; window.dispatchEvent(new StorageEvent('storage', { key: 'noscores' })); })()`);
    await fromOtherTab(true);
    await until(`document.documentElement.hasAttribute('data-noscores') && document.querySelector('.top .sw').getAttribute('aria-checked') === 'true'`, 'this tab to follow Hide scores being switched on in another tab');
    await clean('this tab, after another tab switched Hide scores on');
    // The mark on the page is lost, as it is when the page is rebuilt after an error screen. The next thing drawn puts it back.
    await js(`document.documentElement.removeAttribute('data-noscores')`);
    await js(`document.querySelector('.days .day[aria-pressed=false]').click()`);
    await until(`document.documentElement.hasAttribute('data-noscores')`, 'the mark for Hide scores to be put back after it was lost');
    await homeReady();
    await clean('the home page, after the mark was lost and put back');
    await fromOtherTab(false);
    await until(`!document.documentElement.hasAttribute('data-noscores') && document.querySelector('.top .sw').getAttribute('aria-checked') === 'false'`, 'this tab to follow Hide scores being switched off in another tab');
    console.log('  another tab switched it on, then off: this tab followed both times, with no reload | the mark on the page was removed by hand and came back by itself');
    if (known && FOLLOWING) {
      await send('Page.navigate', { url: `${SITE}/team/${known.team.id}` });
      await teamReady(known.team.id);
      await tap('.ph-acts .chip[aria-pressed]');
      await until(`document.querySelector('.ph-acts .chip[aria-pressed]').getAttribute('aria-pressed') === 'false'`, 'the Follow button to turn off');
    }
    // The stand-in for live matches ends here. From now on the browser gets the site's own answers again.
    if (standIn) { standIn = null; await send('Fetch.disable'); }
  }

  await guard('step 22');
  console.log('=== 23. What each page shows while loading, when nothing is on, and when the data cannot be had ===');
  {
    const words = (selector) => js(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((e) => e.innerText.replace(/\\s+/g, ' ').trim())`);
    const homeReady = () => until(`!document.querySelector('.s-live .skel, .sched .skel') && !!document.querySelector('.sched .grp, .sched .empty') && !!document.querySelector('.s-events .erow, .s-events .quiet')`, 'the home page', 30_000);
    // Loading: requests to our own data routes are held back, so a page stays as it is before any data has arrived.
    const hold = async () => { held.length = 0; await send('Fetch.enable', { patterns: [{ urlPattern: `${SITE}/api/*` }] }); };
    const release = async () => {
      for (const requestId of held.splice(0)) await send('Fetch.continueRequest', { requestId }).catch(() => {});
      await send('Fetch.disable');
      for (const requestId of held.splice(0)) await send('Fetch.continueRequest', { requestId }).catch(() => {});
    };
    const block = (...urls) => send('Network.setBlockedURLs', { urls });
    const aMatch = known?.match.id ?? ((await api('/api/live')).matches ?? [])[0]?.id;
    const aTeam = known?.team.id;

    await hold();
    for (const [what, url, name] of [['the home page', '/', 'home'], ['a match page', aMatch ? `/match/${aMatch}` : null, 'match'], ['a team page', aTeam ? `/team/${aTeam}` : null, 'team']]) {
      if (!url) { console.log(`  NOT TESTED: no ${name} was at hand to look at while loading.`); continue; }
      await send('Page.navigate', { url: SITE + url });
      await until(`!!document.querySelector('main .skel')`, `${what} to show its loading state`);
      await wait(800);
      const s = await js(`({ skeletons: document.querySelectorAll('main .skel').length, busy: document.querySelectorAll('main [aria-busy=true]').length, said: [...document.querySelectorAll('main .empty b')].map((e) => e.innerText) })`);
      console.log(`  ${what}, before its data arrives: ${s.skeletons} placeholder blocks, ${s.busy} parts marked as loading for screen readers, error messages: ${s.said.join(' | ') || 'none'}`);
      if (!s.busy || s.said.length) throw new Error(`${what} does not show a plain loading state`);
      await shot(`state-${name}-loading`);
    }
    await release();
    if (aTeam) { await teamReady(aTeam); console.log(`  the held requests were let go, and the team page filled in: ${await text('.phead h1')}`); }

    // Nothing on: a game with no bigger match today.
    await send('Page.navigate', { url: SITE });
    await homeReady();
    // Each game tab is tried in turn, until one shows nothing live and nothing in today's schedule. A tab filters what is already loaded.
    const quiet = await js(`(async () => {
      const pause = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const t of [...document.querySelectorAll('.tabs .tab:not(.tab-more)')].slice(1)) {
        if (t.querySelector('.n')) continue;
        t.click();
        await pause(700);
        // With nothing live, the page looks for the next match of that game, today and then tomorrow. Until it knows, the placeholder shows.
        for (let i = 0; i < 20 && document.querySelector('.s-live .skel'); i++) await pause(300);
        if (document.querySelector('.s-live .empty') && document.querySelector('.sched .empty')) return t.firstChild.textContent;
      }
      document.querySelector('.tabs .tab').click();
      return null;
    })()`);
    if (!quiet) {
      console.log('  NOT TESTED: every game in the tabs has a match today, so the "nothing on" state was not seen.');
    } else {
      console.log(`  a game with nothing on today (${quiet}): Live now says "${(await words('.s-live .empty'))[0]}" | the schedule says "${(await words('.sched .empty'))[0]}" | Events says "${(await words('.s-events .quiet'))[0] ?? 'it has events'}"`);
      await shot('state-home-nothing-on');
    }

    // The data cannot be had: every request to our own data routes fails, as when the server is down or the connection drops.
    expecting = /ERR_BLOCKED_BY_CLIENT|ERR_FAILED|Failed to fetch|\/api\//;
    await block('*/api/*');
    await send('Page.navigate', { url: SITE });
    await until(`/unavailable/.test(document.querySelector('.s-live .empty')?.innerText ?? '') && /unavailable/.test(document.querySelector('.sched .empty')?.innerText ?? '') && /unavailable/i.test(document.querySelector('.s-events .quiet')?.innerText ?? '')`, 'the home page to say the data is unavailable', 30_000);
    console.log(`  home with the data routes failing: "${(await words('.s-live .empty'))[0]}" | "${(await words('.sched .empty'))[0]}" | "${(await words('.s-events .quiet'))[0]}"`);
    await shot('state-home-unavailable');
    const t0 = Date.now();
    await block();
    await until(`(() => { const e = document.querySelector('.s-live .empty'); return !!document.querySelector('.hero, .lc') || (!!e && !/unavailable/.test(e.innerText)); })()`, 'Live now to come back on its own', 50_000);
    console.log(`  the routes work again: Live now came back by itself after ${((Date.now() - t0) / 1000).toFixed(0)} s, with no reload`);

    // A refresh fails while scores are on screen: they stay, and the page says they are no longer being updated.
    await send('Page.navigate', { url: SITE });
    await homeReady();
    const shownBefore = await js(`document.querySelectorAll('.hero:not(.up), .lc, .s-live .low').length`);
    await block('*/api/live*');
    await until(`!!document.querySelector('.s-live .note.stale')`, 'the note that scores are no longer updating', 60_000);
    const shownAfter = await js(`document.querySelectorAll('.hero:not(.up), .lc, .s-live .low').length`);
    console.log(`  the live route fails while ${shownBefore} live matches are on screen: ${shownAfter} still shown | the note reads "${(await words('.s-live .note'))[0]}"`);
    if (shownAfter !== shownBefore) throw new Error('live matches left the screen when a refresh failed');
    await shot('state-home-stale');
    await block();
    await until(`!document.querySelector('.s-live .note.stale')`, 'the note to clear once the route works again', 50_000);
    console.log(`  the route works again: the note is ${(await words('.s-live .note'))[0] ?? 'gone'}`);
    // The device goes offline. No request fails, because none is sent, so the note must not wait for a failure.
    const offline = (off) => send('Network.emulateNetworkConditions', { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await offline(true);
    await until(`!!document.querySelector('.s-live .note.stale')`, 'the note that scores are no longer updating, with the device offline', 100_000);
    console.log(`  the device goes offline: the note reads "${(await words('.s-live .note'))[0]}"`);
    await offline(false);
    await until(`!document.querySelector('.s-live .note.stale')`, 'the note to clear once the device is back online', 50_000);
    console.log(`  back online: the note is ${(await words('.s-live .note'))[0] ?? 'gone'}`);

    // The same for the other pages, each with only its own route failing.
    for (const [what, pattern, url, selector, want] of [
      ['a match page', '*/api/match/*', aMatch ? `/match/${aMatch}` : null, '.mp .empty', 'This match is unavailable right now'],
      ['a team page', '*/api/team/*', aTeam ? `/team/${aTeam}` : null, '.mp .empty', 'This team is unavailable right now'],
      ['an event page, one stage failing', '*/api/event/*/stage/*', known ? `/event/${known.event.id}` : null, '.mp .empty', 'This stage is unavailable right now'],
    ]) {
      if (!url) { console.log(`  NOT TESTED: nothing was at hand to open ${what} with its route failing.`); continue; }
      await block(pattern);
      await send('Page.navigate', { url: SITE + url });
      await until(`!!document.querySelector(${JSON.stringify(selector)})`, `${what} to say its data is unavailable`, 30_000);
      const said = (await words(selector))[0];
      console.log(`  ${what} with its route failing: "${said}"${what.startsWith('an event') ? ` | the event's own header still shows: ${await text('.phead h1')}` : ''}`);
      if (!said.startsWith(want)) throw new Error(`${what} says something else when its data cannot be had`);
      await shot(`state-${what.split(' ')[1]}-unavailable`);
    }
    await block('*/api/search*');
    await send('Page.navigate', { url: SITE });
    await homeReady();
    await js(`(() => { const i = document.querySelector('.search input'); i.focus(); i.select(); })()`);
    await send('Input.insertText', { text: 'liquid' });
    await until(`/unavailable/.test(document.querySelector('.results .quiet')?.innerText ?? '')`, 'search to say it is unavailable', 20_000);
    console.log(`  search with its route failing: "${(await words('.results .quiet'))[0]}"`);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await block();
    await wait(1500);

    // The "N live" line of an event was checked here until Phase 11 (Collin, 2026-12-16: "Remove the # live under the event").
    // Step 2 checks Ongoing never shows it.
    expecting = null;
  }

  await guard('step 23');
  } // the end of steps 17 to 23
  if (!HOME_ONLY && !MATCH_ONLY && !DETAILS_ONLY && !AROUND_ONLY && !CS2_ONLY) {
  console.log('=== 24. The home page as it loads: how much moves, when the biggest thing is drawn, and what it weighs ===');
  {
    // Measured by the browser itself, on this machine, with nothing slowed down. Lighthouse slows things down and scores them; this does not.
    // A recorder goes into the page before anything loads.
    const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.__perf = { shift: 0, shifts: [], biggest: null, blocked: 0, intro: false };
      // Before every frame for the first eight seconds: is the "Your teams" first-visit text on the screen?
      (function look() { const p = document.querySelector('.s-teams > .quiet'); if (p && p.getClientRects().length) window.__perf.intro = true; const c = document.querySelector('.s-teams.early'); if (c && window.__perf.early === undefined) window.__perf.early = Math.round(c.getBoundingClientRect().height); const ev = document.querySelector('.s-events'); if (ev && ev.querySelector('.eskel') && ev.getBoundingClientRect().height) window.__perf.eventsEarly = Math.round(ev.getBoundingClientRect().height); if (performance.now() < 8000) requestAnimationFrame(look); })();
      new PerformanceObserver((list) => { for (const e of list.getEntries()) if (!e.hadRecentInput) { window.__perf.shift += e.value; window.__perf.shifts.push({ value: e.value, at: Math.round(e.startTime), what: (e.sources ?? []).slice(0, 4).map((s) => { const by = Math.round(s.currentRect.y - s.previousRect.y); return ((s.node && (s.node.className || s.node.nodeName)) || '?') + (!s.currentRect.height ? ' pushed off the screen' : !s.previousRect.height ? ' came onto the screen' : by ? ' ' + Math.abs(by) + 'px ' + (by > 0 ? 'down' : 'up') : ' sideways or resized'); }) }); } }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((list) => { for (const x of list.getEntries()) (window.__perf.tried ??= []).push(Math.round(x.startTime) + ' ms: ' + ((x.element && (x.element.className || x.element.tagName)) || '?') + ', ' + Math.round(x.size) + ' px2' + (x.element ? ' (' + (x.element.parentElement?.className ?? '') + ' > ' + x.element.tagName + ', ' + Math.round(x.element.getBoundingClientRect().width) + 'x' + Math.round(x.element.getBoundingClientRect().height) + (x.element.naturalWidth ? ', picture ' + x.element.naturalWidth + 'x' + x.element.naturalHeight : '') + ')' : '')); const e = list.getEntries().at(-1); window.__perf.biggest = { at: Math.round(e.startTime), what: (e.element && (e.element.className || e.element.tagName)) || '?', text: ((e.element && e.element.innerText) || '').slice(0, 40) }; }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__perf.blocked += Math.max(0, e.duration - 50); }).observe({ type: 'longtask', buffered: true });
    ` });
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    if (BUSY) console.log(`  A SAVED BUSY HOUR: ${await busyLive(true)} live matches are given to this test browser in place of what is live now (fixtures/live-busy.json).`);
    const loaded = () => until(`!document.querySelector('.s-live .skel, .sched .skel') && !!document.querySelector('.sched .grp, .sched .empty') && !!document.querySelector('.s-events .erow, .s-events .quiet')`, 'the home page', 30_000);
    // The phone pass is slowed the way Lighthouse slows a phone: every request waits 150 ms, 1.6 Mbit/s down, and the processor runs four times slower.
    // On a fast connection the data can arrive before the page is first drawn, and then nothing is seen to move.
    // The third pass is a returning visitor: two teams from today's matches are saved as followed first.
    for (const [what, width, height, mobile, follow] of [['a desktop, 1440 wide', 1440, 900, false, false], ['a phone, 360 wide, on a slow connection', 360, 780, true, false], ['a desktop, with two teams followed', 1440, 900, false, true]]) {
      await size(width, height, mobile);
      // The browser leaves out movement in the half second after the window changes size. The page is loaded only after that.
      await wait(1200);
      // The first two passes are a first visit: whatever the steps before this one followed is cleared.
      await send('Page.navigate', { url: SITE });
      await loaded();
      await js(`localStorage.removeItem('following')`);
      if (follow) {
        const names = await js(`(async () => {
          const from = new Date(); from.setHours(0, 0, 0, 0); const to = new Date(from); to.setDate(to.getDate() + 1);
          const day = (await (await fetch('/api/matches?from=' + from.toISOString() + '&to=' + to.toISOString())).json()).matches ?? [];
          const teams = new Map();
          for (const m of day) for (const s of m.sides) if (s.competitor?.kind === 'team' && s.competitor.id) teams.set(s.competitor.id, { id: s.competitor.id, name: s.competitor.name, logo: s.competitor.logo ?? null, game: m.game.name });
          const two = [...teams.values()].slice(0, 2);
          if (two.length === 2) localStorage.setItem('following', JSON.stringify({ teams: two, players: [], events: [], games: [] }));
          return two.map((t) => t.name);
        })()`);
        if (names.length < 2) { console.log('  NOT TESTED: today has no match with two teams to follow, so the load of a returning visitor was not measured.'); continue; }
      }
      if (mobile) {
        await send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
        await send('Emulation.setCPUThrottlingRate', { rate: 4 });
      }
      weight = {};
      await send('Page.navigate', { url: SITE });
      await loaded();
      await wait(4000);
      if (mobile) {
        await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        await send('Emulation.setCPUThrottlingRate', { rate: 1 });
      }
      const p = await js('window.__perf');
      const sizes = await js(`(() => { const h = (s) => Math.round(document.querySelector(s)?.getBoundingClientRect().height ?? 0); return { card: h('.s-teams'), row: document.querySelector('.s-teams > .trow')?.getBoundingClientRect().height ?? 0, picks: document.querySelectorAll('.s-teams [data-suggest]').length, picksRoom: (() => { const a = document.querySelector('.s-teams .chips'), b = document.querySelector('.s-teams .quiet.hint'); return a && b ? Math.round((b.getBoundingClientRect().top - a.getBoundingClientRect().bottom) * 10) / 10 : 0; })(), introH: document.querySelector('.s-teams > .quiet')?.getBoundingClientRect().height ?? 0, teams: h('.s-teams') - h('.s-teams .card-h'), rows: document.querySelectorAll('.s-teams > .trow').length, head: h('.sched .sec-h'), live: h('.s-live') - h('.s-live .sec-h'), events: h('.s-events'), eventRows: document.querySelectorAll('.s-events .erow').length }; })()`);
      const kb = (n) => `${Math.round((n ?? 0) / 1024)} KB`;
      const total = Object.values(weight).reduce((a, b) => a + b, 0);
      console.log(`  on ${what}: layout shift ${p.shift.toFixed(3)} (good is 0.1 or less) | biggest thing drawn at ${p.biggest?.at ?? '?'} ms (${p.biggest?.what ?? '?'}: "${p.biggest?.text ?? ''}") | time the page was too busy to respond: ${Math.round(p.blocked)} ms`);
      console.log(`    weight as sent: ${kb(total)} in all | scripts ${kb(weight.Script)} | styles ${kb(weight.Stylesheet)} | fonts ${kb(weight.Font)} | images ${kb(weight.Image)} | data ${kb((weight.Fetch ?? 0) + (weight.XHR ?? 0))} | page ${kb(weight.Document)}`);
      console.log(`    heights once loaded: ${YOUR_TEAMS ? `Your teams ${sizes.teams}px under its title (${sizes.rows} teams) | ` : ''}the schedule's header ${sizes.head}px | Live now ${sizes.live}px under its title`);
      // The Your teams card is drawn before the page runs, as an empty card of the size it will have. Both sizes are printed side by side.
      if (YOUR_TEAMS) console.log(`    the Your teams card: ${sizes.card}px once loaded (${sizes.picks} teams suggested, taking ${sizes.picksRoom}px; a row is ${sizes.row}px; the first-visit text ${sizes.introH}px) | held before the page ran: ${p.early ?? '?'}px`);
      // The Events card sits alone in the side column, or last on a phone, so nothing under it moves when it grows. Its size is printed for a person to read.
      else console.log(`    the Events card: ${sizes.events}px once loaded (${sizes.eventRows} events, ongoing and upcoming) | while its lists loaded: ${p.eventsEarly ?? '?'}px`);
      // Each thing that was, for a moment, the biggest drawn. The last one is what the score is measured on.
      console.log(`    in turn the biggest thing drawn: ${(p.tried ?? []).join(' | ') || 'nothing recorded'}`);
      // The big slot of Live now holds a live match, the next match, or a few words. Its placeholder must be as tall as what replaces it.
      const slot = await js(`(() => { const e = document.querySelector('.s-live > :is(.hero, .empty)'); return e ? { height: Math.round(e.getBoundingClientRect().height), holds: e.matches('.hero.up') ? 'the next match' : e.matches('.hero') ? 'a live match' : 'words only' } : null; })()`);
      const held = Number.parseFloat(await js(`(() => { const s = document.createElement('div'); s.className = 'skel'; const l = document.querySelector('.s-live'); l.append(s); const h = getComputedStyle(s).height; s.remove(); return h; })()`));
      console.log(`    the big slot of Live now: ${slot ? `${slot.height}px, holding ${slot.holds}` : 'not drawn'} | its placeholder holds ${held}px`);
      if (slot && slot.holds !== 'words only' && Math.abs(slot.height - held) > 1) throw new Error(`on ${what}, the big card of Live now is ${slot.height}px and its placeholder ${held}px, so the page jumps when it arrives`);
      for (const s of p.shifts.filter((x) => x.value >= 0.005).slice(0, 6)) console.log(`    moved ${s.value.toFixed(3)} at ${s.at} ms: ${s.what.join(', ')}`);
      weight = null;
      // The first-visit text is in the page from the first paint. A new visitor must see it; someone who follows a team must never see it, not for one frame.
      if (YOUR_TEAMS) {
        const marked = await js(`document.documentElement.hasAttribute('data-mine')`);
        console.log(`    the first-visit text in Your teams: ${p.intro ? 'drawn' : 'never drawn'} | <html> marked as following a team: ${marked ? 'yes' : 'no'}`);
        if (p.intro === follow || marked !== follow) throw new Error(`the Your teams first-visit text was ${p.intro ? 'drawn' : 'not drawn'} and <html> was ${marked ? '' : 'not '}marked, on ${what}`);
      }
      // The browser makers' own scale: up to 0.1 is good, over 0.25 is poor. Poor fails the check. In between is said out loud and left to a person.
      if (p.shift > 0.25) throw new Error(`the home page moves too much while it loads on ${what}: layout shift ${p.shift.toFixed(3)}`);
      if (p.shift > 0.1) console.log(`    MORE THAN GOOD: ${p.shift.toFixed(3)} is over the 0.1 that counts as good, and under the 0.25 that counts as poor.`);
    }

    // The Your teams card's own checks, from here to the end of this step, wait for it to come back (YOUR_TEAMS).
    if (YOUR_TEAMS) {
    // The first-visit text can only be drawn before the page is running if the server's own page holds it.
    const sent = await js(`fetch('/', { cache: 'no-store' }).then((r) => r.text()).then((t) => t.includes('Follow a team and its next match is pinned here'))`);
    console.log(`  the page as the server sends it holds the Your teams first-visit text: ${sent ? 'yes' : 'NO (bad)'}`);
    if (!sent) throw new Error('the Your teams first-visit text is not in the page the server sends');

    // The marks on <html> are set before the first paint. After that, the page itself has to keep them true (lib/use-following.ts).
    // The last pass left two teams followed. The list is emptied and put back the way another tab would do it, with no reload.
    const saved = await js(`localStorage.getItem('following')`);
    if (!saved) console.log('  NOT TESTED: no followed teams to change the list with, so the marks on <html> after a change, and coming back to the home page, were not checked.');
    else {
      const marks = () => js(`(() => { const r = document.documentElement; return { mine: r.hasAttribute('data-mine'), room: r.style.getPropertyValue('--tph'), intro: !!document.querySelector('.s-teams > .quiet')?.getClientRects().length }; })()`);
      const tell = (list) => js(`(() => { ${list === null ? `localStorage.removeItem('following')` : `localStorage.setItem('following', ${JSON.stringify(list)})`}; window.dispatchEvent(new StorageEvent('storage', { key: 'following' })); })()`);
      await tell(null);
      await until(`!document.querySelector('.s-teams > .trow')`, 'the followed teams to leave the card');
      const off = await marks();
      await tell(saved);
      await until(`document.querySelectorAll('.s-teams > .trow').length === 2`, 'the followed teams to come back to the card');
      const on = await marks();
      console.log(`  with no reload, the list emptied: <html> marked ${off.mine ? 'yes' : 'no'}, room held "${off.room}", first-visit text ${off.intro ? 'shown' : 'hidden'} | put back: marked ${on.mine ? 'yes' : 'no'}, room held "${on.room}", first-visit text ${on.intro ? 'shown' : 'hidden'}`);
      if (off.mine || off.room || !off.intro || !on.mine || on.room !== '138px' || on.intro) throw new Error('the marks on <html> did not follow a change of the follow list made with no reload');

      // To a match and back by links, with no reload. The card starts again in its waiting state. Watched before every frame:
      // the first-visit text must never be on screen, and the room held for the rows must be the rows' own height.
      await js(`(() => { window.__back = { intro: false, wrong: false, frames: 0 }; (function look() { const b = window.__back; if (!b) return; const p = document.querySelector('.s-teams > .quiet'); if (p && p.getClientRects().length) b.intro = true; const t = document.querySelector('.s-teams .tph'); if (t) { b.frames++; if (Math.round(t.getBoundingClientRect().height) !== 138) b.wrong = true; } requestAnimationFrame(look); })(); })()`);
      if (!(await js(`!!document.querySelector('main a[href^="/match/"]')`))) console.log('  NOT TESTED: the home page has no match to open, so coming back to it was not checked.');
      else {
        await js(`document.querySelector('main a[href^="/match/"]').click()`);
        await until(`location.pathname.startsWith('/match/') && !!document.querySelector('.mp')`, 'a match page');
        await js(`document.querySelector('.brand').click()`);
        await until(`location.pathname === '/'`, 'the home page again');
        await loaded();
        await wait(500);
        const back = await js('window.__back ?? null');
        await js('window.__back = null');
        if (!back) throw new Error('going to a match and back reloaded the page: the links are meant to change the page in place');
        console.log(`  to a match and back with no reload: the first-visit text was ${back.intro ? 'DRAWN (bad)' : 'never drawn'} | the waiting card was on screen for ${back.frames} frame(s)${back.frames ? `, holding ${back.wrong ? 'THE WRONG ROOM (bad)' : 'the room of the two rows'}` : ''}`);
        if (back.intro || back.wrong) throw new Error('coming back to the home page showed the Your teams card in the wrong state for a moment');
      }
    }
    } // the end of the Your teams card's own checks
    await send('Network.setCacheDisabled', { cacheDisabled: false });
    if (BUSY) await busyLive(false);
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    await js(`localStorage.removeItem('following')`);
    await size(1440, 900);
  }

  await guard('step 24');
  } // the end of step 24

  if (!HOME_ONLY && !MATCH_ONLY && !LOAD_ONLY && !BUSY && !AROUND_ONLY && !CS2_ONLY) {
  console.log('=== 26. The draft, heroes, and kills of a finished Dota 2 game (Phase 7b) ===');
  await size(1440, 900); // alone, these steps would start in whatever window the browser opens
  {
    const dayOf = async (offset) => { const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() + offset); const to = new Date(from); to.setDate(to.getDate() + 1); return (await api(`/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`)).matches ?? []; };
    const rank = (m) => ['s', 'a', 'b', 'c', 'd'].indexOf(m.tier ?? 'd');
    const dota = (m) => m.game.slug === 'dota-2' && m.status === 'finished' && m.sides.length === 2 && m.games.filter((g) => g.status === 'finished').length >= 2;
    // The biggest finished Dota 2 match of the last three days that OpenDota has details for, asked through the site's own route.
    let pick = null;
    let details = null;
    for (const offset of [0, -1, -2]) {
      for (const m of (await dayOf(offset)).filter(dota).sort((a, b) => rank(a) - rank(b)).slice(0, 3)) {
        const d = await api(`/api/match/${m.id}/details`);
        if (d.games?.length) { pick = m; details = d; break; }
      }
      if (pick) break;
    }
    if (!pick) {
      console.log('  NOT TESTED: no finished Dota 2 match of the last three days has details on OpenDota.');
    } else {
      const names = pick.sides.map((s) => s.competitor.name);
      console.log(`  ${names.join(' vs ')} (${pick.event.name}, ${pick.tier}-tier, match ${pick.id}): ${details.games.length} of ${pick.games.filter((g) => g.status === 'finished').length} finished games have details`);

      // 1. The site's answer against OpenDota's own, game by game. Asked of OpenDota directly, not through the site.
      const plain = (s) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const loose = (a, b) => !!plain(a) && !!plain(b) && (plain(a).includes(plain(b)) || plain(b).includes(plain(a)));
      for (const g of details.games) {
        const od = await fetch(`https://api.opendota.com/api/matches/${g.sourceId}`, { signal: AbortSignal.timeout(20_000) }).then((r) => r.json());
        const dire = 1 - g.radiant;
        const kills = []; kills[g.radiant] = od.radiant_score; kills[dire] = od.dire_score;
        const of = (side) => od.players.filter((p) => p.isRadiant === (side === g.radiant));
        const sorted = (list) => [...list].sort().join();
        const radiantName = od.radiant_team?.name ?? od.radiant_name;
        const checks = {
          'kills': kills.join() === g.kills.join(),
          'winner': (od.radiant_win ? g.radiant : dire) === pick.games.find((x) => x.number === g.number)?.winner,
          'Radiant side': loose(radiantName, names[g.radiant]) || loose(radiantName, pick.sides[g.radiant].competitor.short),
          'heroes': [0, 1].every((s) => sorted(of(s).map((p) => p.hero_id)) === sorted(g.players[s].map((p) => p.hero.id))),
          // Names compared the way the site shows them, trimmed (OpenDota had " 86" with a leading space, 2026-12-08).
          'players': [0, 1].every((s) => sorted(of(s).map((p) => (p.name ?? '').trim())) === sorted(g.players[s].map((p) => (p.name ?? '').trim()))),
          'draft': (od.picks_bans ?? []).length === g.draft.length,
          // Each player's six slots in order and the neutral item, found by the player's hero (2026-12-09).
          'items': [0, 1].every((s) => g.players[s].every((p) => {
            const o = of(s).find((x) => x.hero_id === p.hero.id);
            return !!o && [0, 1, 2, 3, 4, 5].map((k) => o[`item_${k}`] || 0).join() === p.items.map((i) => i?.id ?? 0).join() && (o.item_neutral || 0) === (p.neutral?.id ?? 0);
          })),
        };
        const off = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
        console.log(`    game ${g.number} = OpenDota ${g.sourceId}: ${names[g.radiant]} played Radiant ("${radiantName}" on OpenDota) | kills ${g.kills.join('-')} | draft ${g.draft.length} | ${off.length ? `DIFFERS FROM OPENDOTA: ${off.join(', ')}` : 'the same as OpenDota says'}`);
        if (off.length) throw new Error(`game ${g.number}'s details differ from OpenDota: ${off.join(', ')}`);
      }

      // The Games card on its own, the whole of it, wherever it is on the page. The page is scrolled to the top first,
      // so the pinned game tabs are not drawn over it.
      const shotCard = async (name) => {
        await js('scrollTo(0, 0)');
        await wait(300);
        const box = await js(`(() => { const r = document.querySelector('[data-part=games]').getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; })()`);
        const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...box, scale: 1 } });
        await writeFile(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
        console.log(`  saved ${name}.png`);
      };
      // Whether everything in the panel is inside the page's column (Phase 12: the panel is as wide as the header), and no row of items spills or wraps.
      const fits = () => js(`(() => { const c = document.querySelector('[data-part=games]'); const b = c.getBoundingClientRect(); return { panel: Math.round(c.querySelector('.gd').scrollWidth), card: Math.round(b.width), cut: [...c.querySelectorAll('.gd-kda, .gd-k, .gd-n, .gd-src, .gd-bans li, .gd-it li')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > b.right + 1 || r.left < b.left - 1); }).length, itemsOut: [...c.querySelectorAll('.gd-it')].filter((u) => { const r = u.getBoundingClientRect(), k = u.closest('li').querySelector('.gd-kda').getBoundingClientRect(); return new Set([...u.children].map((li) => Math.round(li.getBoundingClientRect().top))).size > 1 || (r.top < k.bottom && r.bottom > k.top && r.left < k.right && r.right > k.left && u.lastElementChild.getBoundingClientRect().right > k.left && u.firstElementChild.getBoundingClientRect().left < k.right); }).length, banLines: Math.max(...[...c.querySelectorAll('.gd-bans ul')].map((u) => new Set([...u.children].map((li) => Math.round(li.getBoundingClientRect().top))).size)) }; })()`);

      // 2. On the page. The details are held back at first, to see that the Games table does not move when they arrive.
      held.length = 0;
      await send('Fetch.enable', { patterns: [{ urlPattern: `${SITE}/api/match/${pick.id}/details*` }] });
      await send('Page.navigate', { url: `${SITE}/match/${pick.id}` });
      await until(`document.querySelector('.mp')?.dataset.match === '${pick.id}' && !!document.querySelector('.strip')`, 'the games', 30_000);
      for (let i = 0; i < 50 && !held.length; i++) await wait(200);
      const where = () => js(`(() => { const s = document.querySelector('.strip'); return { height: Math.round(s.getBoundingClientRect().height), cells: [...s.querySelectorAll('.gp')].map((c) => Math.round(c.getBoundingClientRect().left)).join(), open: s.querySelectorAll('button.gp').length, below: getComputedStyle(document.querySelector('.mgrid')).visibility, maps: [...s.querySelectorAll('small em')].map((e) => e.textContent.replace(/^, /, '')).join(), rounds: [...s.querySelectorAll('.rounds')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()).join() }; })()`);
      const before = await where();
      const wasHeld = held.length > 0;
      for (const requestId of held.splice(0)) await send('Fetch.continueRequest', { requestId }).catch(() => {});
      await send('Fetch.disable');
      await until(`document.querySelectorAll('.strip button.gp').length === ${details.games.length}`, 'a button on each game with details');
      const after = await where();
      const moved = before.cells !== after.cells || before.height !== after.height;
      if (!wasHeld || before.open) console.log('  NOT TESTED: the details were not held back, so the games could not be seen before they arrived.');
      else console.log(`  the games before the details arrived: ${before.open} buttons, what is below them ${before.below} | after: ${after.open} buttons, what is below ${after.below} | the games moved: ${moved ? `YES (${before.cells} / ${before.height}px, then ${after.cells} / ${after.height}px)` : 'no'}`);
      if (wasHeld && moved) throw new Error('the games moved when the details arrived');
      if (wasHeld && (before.below !== 'hidden' || after.below !== 'visible')) throw new Error('what is below the games did not wait for the details, or never showed');

      // 3. A finished match opens with its first game's details (Phase 12). Closed and opened again with real clicks, as a visitor would.
      const first = details.games[0];
      await until(`!!document.querySelector('.gd')`, 'the details of the first game' + ', open from the start');
      await wait(1200); // the games have slid into place
      await tap('.strip button.gp');
      await until(`!document.querySelector('.gd')`, 'a second press to close it');
      await tap('.strip button.gp');
      await until(`!!document.querySelector('.gd')`, 'the details of the first game');
      await js(`document.querySelector('.strip').scrollIntoView({ block: 'start' }); scrollBy(0, -90)`);
      await until(`[...document.querySelectorAll('.gd img')].every((i) => i.complete && i.naturalWidth > 0)`, 'the hero pictures', 20_000);
      const panel = await js(`(() => {
        const flat = (s) => s.replace(/\\s+/g, ' ').trim();
        const gd = document.querySelector('.gd');
        const kills = gd.querySelectorAll('.gd-k .fig > span:not(.dash), .gd-k .fig > b');
        const sides = [...gd.querySelectorAll('.gd-side')].map((s, i) => ({ head: flat(gd.querySelectorAll('.gd-n')[i].innerText) + ', ' + flat(kills[i]?.innerText ?? '?') + ' kills', players: [...s.querySelectorAll('.gd-pl > li')].map((li) => flat(li.querySelector('.gd-who b').innerText + ' ' + li.querySelector('.gd-who span').innerText + ' ' + [...li.querySelectorAll('.gd-kda span')].map((x) => x.innerText.trim()).join('/'))), bans: s.querySelectorAll('.gd-bans li').length }));
        // Hero pictures only: the two team logos in the panel's headings are loaded as they are, like every logo on the site.
        const imgs = [...gd.querySelectorAll('img.hp')];
        const items = [...gd.querySelectorAll('img.it')];
        const sent = performance.getEntriesByType('resource').filter((r) => r.name.includes('/_next/image'));
        const resized = (list) => list.filter((i) => (i.currentSrc || i.src).includes('/_next/image')).length;
        return { sides, expanded: document.querySelector('.strip button.gp').getAttribute('aria-expanded'), pictures: imgs.length, resized: resized(imgs), widest: Math.max(...imgs.map((i) => i.naturalWidth)), items: items.length, itemsResized: resized(items), itemWidest: Math.max(0, ...items.map((i) => i.naturalWidth)), slots: gd.querySelectorAll('.gd-it li').length, kb: Math.round(sent.reduce((s, r) => s + (r.encodedBodySize || r.transferSize || 0), 0) / 1024), files: sent.length };
      })()`);
      for (const s of panel.sides) console.log(`    ${s.head} | ${s.players.join(' · ')} | ${s.bans} bans`);
      console.log(`  ${panel.pictures} hero pictures, ${panel.resized} resized by our server, the widest ${panel.widest}px | ${panel.items} item pictures in ${panel.slots} slots, ${panel.itemsResized} resized, the widest ${panel.itemWidest}px | ${panel.files} picture files, ${panel.kb} KB | the open button says expanded: ${panel.expanded}`);
      const wantItems = [0, 1].flatMap((s) => first.players[s].flatMap((p) => [...p.items, p.neutral])).filter((i) => i?.picture).length;
      if (panel.items !== wantItems || panel.itemsResized !== panel.items || !panel.items) throw new Error(`the panel shows ${panel.items} item pictures (${panel.itemsResized} resized); the site's answer has ${wantItems}`);
      const want = [0, 1].map((s) => first.players[s].map((p) => `${p.name ?? 'Player not named'} ${p.hero.name} ${p.kills}/${p.deaths}/${p.assists}`).join(' · '));
      if (want.join(' | ') !== panel.sides.map((s) => s.players.join(' · ')).join(' | ')) throw new Error(`the panel does not show the site's answer: expected ${want.join(' | ')}`);
      if (!panel.sides.every((s, i) => s.head.endsWith(`, ${first.kills[i]} kills`) && s.head.includes(first.radiant === i ? 'Radiant' : 'Dire'))) throw new Error('the panel shows the wrong kills or the wrong side');
      if (panel.resized !== panel.pictures || panel.expanded !== 'true') throw new Error('a hero picture was not resized by our server, or the open button does not say it is open');
      const desk = await fits();
      console.log(`  at 1440px: the panel is ${desk.panel}px in a column ${desk.card}px wide | things cut off: ${desk.cut} | lines of bans: ${desk.banLines} | item rows that spill or wrap: ${desk.itemsOut}`);
      if (desk.panel > desk.card + 1 || desk.cut || desk.itemsOut) throw new Error('with a game opened, the panel is wider than its column, or a row of items spills past its side or wraps');
      await wait(400);
      await shot('details-desktop-page', true);
      await shotCard('details-desktop');

      // 4. A phone, 360 wide.
      await size(360, 800, true);
      await send('Page.reload');
      await until(`document.querySelector('.mp')?.dataset.match === '${pick.id}' && document.querySelectorAll('.strip button.gp').length === ${details.games.length}`, 'the match page on a phone', 30_000);
      await until(`!!document.querySelector('.gd')`, 'the details on a phone');
      await js(`document.querySelector('.strip').scrollIntoView({ block: 'start' }); scrollBy(0, -70)`);
      await until(`[...document.querySelectorAll('.gd img')].filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => i.complete && i.naturalWidth > 0)`, 'the hero pictures on a phone', 20_000);
      const phone = await js(`({ page: document.documentElement.scrollWidth, cut: [...document.querySelectorAll('.gd-who b, .gd-who span, .gd-n')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.innerText) })`);
      const narrow = await fits();
      console.log(`  at 360px: page width ${phone.page}px | the panel is ${narrow.panel}px in a column ${narrow.card}px wide | things cut off: ${narrow.cut} | lines of bans: ${narrow.banLines} | item rows that spill or wrap: ${narrow.itemsOut} | names cut short with "…": ${phone.cut.length ? phone.cut.join(', ') : 'none'}`);
      if (phone.page > 360) throw new Error('the match page scrolls sideways at 360px with a game opened');
      if (narrow.panel > narrow.card + 1 || narrow.cut || narrow.itemsOut) throw new Error('at 360px, with a game opened, the panel is wider than its column, or a row of items spills past its side or wraps');
      await wait(400);
      await shotCard('details-phone-360');
      await size(1440, 900);

      // 5. Hide scores on: no details on the page, and none asked for. (Off while Hide scores is switched off.)
      if (HIDE_SCORES) {
      if (!(await js(`document.documentElement.hasAttribute('data-noscores')`))) await tap('.top .sw');
      await until(`document.documentElement.hasAttribute('data-noscores')`, 'Hide scores to turn on');
      const from = apiCalls.length;
      await send('Page.reload');
      await until(`document.querySelector('.mp')?.dataset.match === '${pick.id}' && !document.querySelector('.mp [aria-busy=true]')`, 'the match page with Hide scores on', 30_000);
      await wait(2000);
      const hidden = await js(`({ shown: document.querySelectorAll('.gd, button.gp').length, games: (document.querySelector('[data-part=games]')?.innerText ?? '').replace(/\\s+/g, ' ').trim() })`);
      const asked = apiCalls.slice(from).filter((c) => c.url.endsWith('/details')).length;
      console.log(`  with Hide scores on: details on the page ${hidden.shown} | details asked for ${asked} times | the Games card reads "${hidden.games}"`);
      if (hidden.shown || asked) throw new Error('with Hide scores on, game details are shown or asked for');
      await tap('.top .sw');
      await until(`!document.documentElement.hasAttribute('data-noscores')`, 'Hide scores to turn off');
      }
    }
  }
  await guard('step 26');
  }

  if (!HOME_ONLY && !MATCH_ONLY && !LOAD_ONLY && !DETAILS_ONLY && !AROUND_ONLY && !CS2_ONLY) {
  console.log('=== 27. Live now at a busy hour: a fixed room, and one line for the rest (Phase 7c) ===');
  {
    // Run at any hour: the saved busy hour is given to this test browser in place of what is live now, and nothing else joins it.
    const total = await busyLive(true, true);
    const saved = JSON.parse(await readFile('fixtures/live-busy.json', 'utf8')).matches;
    console.log(`  A SAVED BUSY HOUR: ${total} live matches are given to this test browser in place of what is live now (fixtures/live-busy.json).`);
    const SCORE = String.raw`/\b\d{1,3} ?– ?\d{1,3}\b/`;
    // A key as a person presses it: the typed character is sent too, which is what makes a button act on Enter.
    const press = async (name, code, vk, text) => {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code, windowsVirtualKeyCode: vk, text });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code, windowsVirtualKeyCode: vk });
    };
    const look = () => js(`(() => {
      const s = document.querySelector('.s-live'), rest = document.getElementById('live-rest'), b = s.querySelector('.livemore');
      const count = (sel) => s.querySelectorAll(sel).length - (rest ? rest.querySelectorAll(sel).length : 0);
      const r = b?.getBoundingClientRect(), g = b?.querySelector('.lm-g');
      const ids = [...s.querySelectorAll(':is(.hero:not(.up), .lc, .low)[data-match]')].map((e) => Number(e.dataset.match));
      return {
        featured: count('.hero:not(.up)'), cards: count('.lc'), rows: count('.low'), shown: new Set(ids).size, ids, twice: ids.length - new Set(ids).size,
        gameNumbers: /\\bgame \\d/i.test(s.innerText) || !!s.querySelector('.gms'),
        line: b ? { text: b.innerText.replace(/\\s+/g, ' ').trim(), label: b.getAttribute('aria-label'), expanded: b.getAttribute('aria-expanded'), height: Math.round(r.height), top: Math.round(r.top + scrollY), right: Math.round(r.right), cut: !!g && g.scrollWidth > g.clientWidth } : null,
        rest: !!rest, pageWidth: document.documentElement.scrollWidth, screen: innerWidth,
        scores: [...s.querySelectorAll('.big b, .row .pl')].map((e) => e.innerText.trim()).filter((t) => /\\d/.test(t)).length,
        scoreText: ${SCORE}.test(s.innerText.replace(/\\s+/g, ' ')),
      };
    })()`);
    const home = async () => {
      await send('Page.navigate', { url: SITE });
      await until(`!!document.querySelector('.s-live .hero, .s-live .empty') && !document.querySelector('.s-live .skel')`, 'the home page with the busy hour');
      await settle();
    };
    for (const [what, width, height, mobile, room, name] of [['a desktop, 1440 wide', 1440, 900, false, { cards: 4, rows: 0 }, 'busy-desktop'], ['a phone, 360 wide', 360, 780, true, { cards: 4, rows: 0 }, 'busy-phone-360']]) {
      await size(width, height, mobile);
      await wait(600);
      await home();
      const closed = await look();
      const said = Number(closed.line?.text.match(/^(\d+)/)?.[1]);
      console.log(`  on ${what}: the featured card, ${closed.cards} row(s) of bigger matches, ${closed.rows} of smaller | the line reads "${closed.line?.text}", ${closed.line?.height}px tall${closed.line?.cut ? ', its game counts cut short to fit' : ''} | a screen reader hears "${closed.line?.label}", ${closed.line?.expanded === 'false' ? 'collapsed' : closed.line?.expanded}`);
      // The saved hour has 7 bigger matches and 12 lower-tier ones: the bigger ones take all four rows (LIVE_ROOM, Phase 12).
      if (!closed.line || closed.featured !== 1 || closed.cards !== room.cards || closed.rows !== room.rows) throw new Error(`on ${what}, Live now shows ${closed.cards} bigger and ${closed.rows} smaller rows, not ${room.cards} and ${room.rows}, or has no line`);
      if (closed.line.height !== 48) throw new Error(`on ${what}, the line is ${closed.line.height}px tall, not 48`);
      if (said !== total - closed.shown || closed.twice) throw new Error(`on ${what}, the line says ${said} more, but ${total - closed.shown} are not shown${closed.twice ? `, and ${closed.twice} shown twice` : ''}`);
      // The counts by game are those of the matches not shown, most first.
      const hiddenByGame = {};
      for (const m of saved.filter((x) => !closed.ids.includes(x.id))) hiddenByGame[m.game.name] = (hiddenByGame[m.game.name] ?? 0) + 1;
      const expect = Object.values(hiddenByGame).sort((a, b) => b - a).join(' ');
      // "13 more live matches: CS2 9, Dota 2 3, Valorant 1. Show": each count is the number before a comma or the full stop.
      const heard = (closed.line.label.split(':')[1] ?? '').match(/\d+(?=[,.])/g)?.join(' ') ?? '';
      console.log(`    the counts by game it gives: ${heard} | of the matches not shown: ${expect}`);
      if (heard !== expect) throw new Error(`on ${what}, the line's counts by game (${heard}) are not those of the matches behind it (${expect})`);
      if (closed.rest || closed.line.expanded !== 'false') throw new Error(`on ${what}, the line starts open`);
      if (closed.pageWidth > closed.screen || closed.line.right > closed.screen) throw new Error(`on ${what}, the line is wider than the screen`);
      await shot(name);

      // A real tap opens the rest under the line. The line stays where it was.
      await tap('.livemore');
      await until(`document.querySelector('.livemore')?.getAttribute('aria-expanded') === 'true'`, 'the line to open');
      await settle();
      const opened = await look();
      console.log(`    tapped: ${opened.shown} of ${total} live matches shown | the line moved ${opened.line.top - closed.line.top}px | it reads "${opened.line.text}" | sideways scrolling: ${opened.pageWidth > opened.screen ? 'YES (bad)' : 'none'}`);
      if (opened.shown !== total || opened.twice || !saved.every((m) => opened.ids.includes(m.id)) || !opened.rest) throw new Error(`on ${what}, opening the line did not show every live match once`);
      if (opened.line.top !== closed.line.top) throw new Error(`on ${what}, the line moved when it opened`);
      if (opened.pageWidth > opened.screen) throw new Error(`on ${what}, the opened matches are wider than the screen`);
      await noTier(`Live now at a busy hour, opened, on ${what}`);
      await shot(`${name}-open`, true);

      // The keyboard: Enter closes it, Space opens it again, and the focus stays on the line.
      await js(`document.querySelector('.livemore').focus()`);
      await press('Enter', 'Enter', 13, '\r');
      await until(`document.querySelector('.livemore').getAttribute('aria-expanded') === 'false' && !document.getElementById('live-rest')`, 'Enter to close the line');
      await press(' ', 'Space', 32, ' ');
      await until(`document.querySelector('.livemore').getAttribute('aria-expanded') === 'true' && !!document.getElementById('live-rest')`, 'Space to open the line');
      const focused = await js(`document.activeElement?.classList.contains('livemore')`);
      console.log(`    by keyboard: Enter closed it, Space opened it | focus stayed on the line: ${focused ? 'yes' : 'NO'}`);
      if (!focused) throw new Error(`on ${what}, the focus left the line when it was used by keyboard`);

      // Hide scores on, with everything open: the line gives counts only, and no score shows anywhere in Live now.
      // (Off while Hide scores is switched off.)
      if (HIDE_SCORES) {
      const before = await look();
      if (!before.scores) throw new Error(`on ${what}, no score was found with Hide scores off, so the search below proves nothing`);
      await tap('.top .sw');
      await until(`document.documentElement.hasAttribute('data-noscores')`, 'Hide scores to turn on');
      await settle();
      const hidden = await look();
      console.log(`    Hide scores on: scores in Live now ${hidden.scores} (${before.scores} with it off) | score-like text: ${hidden.scoreText ? 'YES (bad)' : 'none'} | game numbers or game pills: ${hidden.gameNumbers ? 'YES (bad)' : 'none'} (${before.gameNumbers ? 'found' : 'NOT found'} with it off) | the line reads "${hidden.line.text}"`);
      if (!before.gameNumbers) throw new Error(`on ${what}, no game number was found with Hide scores off, so the search below proves nothing`);
      if (hidden.scores || hidden.scoreText || hidden.gameNumbers || hidden.line.text !== before.line.text) throw new Error(`on ${what}, Live now shows a score or a game number with Hide scores on`);
      await tap('.top .sw');
      await until(`!document.documentElement.hasAttribute('data-noscores')`, 'Hide scores to turn off');
      }

      // Left open, the line goes when nothing is behind it (a game with nothing live), and comes back closed.
      // Open, it would push the page down with no tap.
      const lol = await js(`(() => { const t = [...document.querySelectorAll('.tab')].find((b) => b.firstChild?.textContent.trim() === 'LoL'); if (t) t.click(); return !!t; })()`);
      if (!lol) console.log('    NOT TESTED: no LoL tab, so the line coming back closed was not tried');
      else {
        await until(`!document.querySelector('.livemore')`, 'the line to go in a game with nothing live');
        await js(`document.querySelector('.tab').click()`);
        await until(`!!document.querySelector('.livemore')`, 'the line to come back under All games');
        const back = await js(`({ expanded: document.querySelector('.livemore').getAttribute('aria-expanded'), rest: !!document.getElementById('live-rest') })`);
        console.log(`    left open, then a game with nothing live, then All games again: the line comes back ${back.expanded === 'false' && !back.rest ? 'closed' : 'OPEN (bad)'}`);
        if (back.expanded !== 'false' || back.rest) throw new Error(`on ${what}, the line came back open with no tap`);
      }
    }

    // A screenshot in the light theme was taken here until the site became dark only (2026-12-16).
    await size(1440, 900);
    await busyLive(false);
  }
  await guard('step 27');
  }

  if (!PAGES_ONLY && !MATCH_ONLY) {
  console.log('=== 28. A little motion (Phase 9d) ===');
  // How the animations look is judged by eye. This checks that each starts when it should, never on the first load,
  // and not at all for someone who asks for less motion. (The score pop is checked in step 6, where a score changes.)
  await size(1440, 1000);
  await send('Page.navigate', { url: SITE });
  await until(`!!document.querySelector('.sched .grp:not(.skel), .sched .empty') && !!document.querySelector('.days .day')`, 'the home page');
  await settle();
  // A full load opens from the centre line (Phase 12): the featured card's halves and its rows part, once, and then all is still.
  // Only the ring round a live circle may go on.
  const running = () => js(`document.getAnimations().filter((x) => x.playState === 'running' && x.effect?.getTiming().iterations !== Infinity).length`);
  const first = await js(`({ card: !!document.querySelector('.s-live .hero'), opened: !!document.querySelector('.s-live .hero.open'), rows: document.querySelectorAll('.s-live .row.part').length, liveRows: document.querySelectorAll('.s-live .row').length, rolled: document.querySelectorAll('.pop[data-was]').length, page: document.querySelectorAll('main.in-fwd, main.in-back').length, tabs: !!document.querySelector('.tabs.glided .glide'), days: !!document.querySelector('.days.glided .glide') })`);
  await wait(1500);
  const after1 = await running();
  console.log(`  first load: the featured card opened from its middle ${first.card ? (first.opened ? 'yes' : 'NO') : '(none on)'}, with ${first.rows} of ${first.liveRows} rows under it | still moving afterwards: ${after1} | scores rolling: ${first.rolled} | sliding highlights placed: tabs ${first.tabs ? 'yes' : 'NO'}, days ${first.days ? 'yes' : 'NO'}`);
  if (first.card && !first.opened) throw new Error('the featured card did not open on a full load');
  if (first.rows !== first.liveRows) throw new Error('not every row of Live now opened on a full load');
  if (after1 || first.rolled || first.page) throw new Error('something else moved on the first load, or did not stop');
  if (!first.tabs || !first.days) throw new Error('a sliding highlight was not placed');
  // How far a highlight is from the button it should sit under, in pixels.
  const off = (row) => js(`(() => { const g = document.querySelector('${row} .glide')?.getBoundingClientRect(), b = document.querySelector('${row} > [aria-pressed=true]')?.getBoundingClientRect(); return g && b ? Math.round(Math.abs(g.left - b.left) + Math.abs(g.width - b.width)) : null; })()`);
  const glideAt = () => js(`Math.round(document.querySelector('.days .glide').getBoundingClientRect().left)`);
  // Tomorrow: the day highlight glides over, and the new day's events fade up one after another.
  const d0 = await glideAt();
  await js(`document.querySelectorAll('.days .day')[2].click()`);
  await wait(110);
  const dMid = await glideAt();
  await until(`!!document.querySelector('.sched .grp.enter, .sched .empty')`, "tomorrow's events");
  await wait(1000);
  const dOff = await off('.days');
  const cards = await js(`({ enter: document.querySelectorAll('.sched .grp.enter').length, all: document.querySelectorAll('.sched .grp').length })`);
  console.log(`  tomorrow: the day highlight was moving at 110 ms (${d0} -> ${dMid}), and ended ${dOff}px off the new day | event cards fading in: ${cards.enter} of ${cards.all}`);
  if (!(dMid > d0) || dOff > 1) throw new Error('the day highlight did not glide to the new day');
  if (cards.enter !== cards.all) throw new Error('not every event card of the new day faded in');
  // A game tab: its highlight follows. Then back to All games.
  await js(`document.querySelectorAll('.tabs .tab')[1].click()`);
  await wait(900);
  const tOff = await off('.tabs');
  console.log(`  a game tab: the tab highlight ended ${tOff}px off it`);
  if (tOff > 1) throw new Error('the tab highlight did not reach the chosen tab');
  await js(`document.querySelector('.tabs .tab').click()`);
  await wait(600);
  // The tap that follows an event makes its star bounce; the tap that stops does not.
  const ev = FOLLOWING ? await js(`document.querySelector('.s-events .starbtn[aria-pressed=false]')?.closest('[data-event]')?.dataset.event ?? null`) : null;
  if (ev) {
    await js(`document.querySelector('.s-events [data-event="${ev}"] .starbtn').click()`);
    await wait(80);
    const star = await js(`({ burst: !!document.querySelector('.s-events [data-event="${ev}"] .sic.burst'), ring: !!document.querySelector('.s-events [data-event="${ev}"] .star-ring') })`);
    await wait(800);
    await js(`document.querySelector('.s-events [data-event="${ev}"] .starbtn').click()`);
    await wait(400);
    const stopped = await js(`document.querySelector('.s-events [data-event="${ev}"] .starbtn').getAttribute('aria-pressed')`);
    console.log(`  following an event: the star bounced ${star.burst ? 'yes' : 'NO'}, with its ring ${star.ring ? 'yes' : 'NO'} | followed again after the second tap: ${stopped}`);
    if (!star.burst || !star.ring) throw new Error('the star did not bounce on the tap that follows');
    if (stopped !== 'false') throw new Error('the second tap did not stop following');
  } else console.log(FOLLOWING ? '  NOT TESTED: no Big event to follow' : '  off: following is switched off (Phase 11), so there is no star to bounce');
  // A page change (Phase 12): the pressed row grows into the match page's header, and "All matches" shrinks the header back into it,
  // to the place the scores were scrolled to. The browser's own Back moves nothing. Every script-made animation is noted.
  await js(`(() => { const a = Element.prototype.animate; window.__grown = []; Element.prototype.animate = function (...x) { window.__grown.push(this.className || this.tagName); return a.apply(this, x); }; const r = [...document.querySelectorAll('.sched .row, .s-live .row')].at(-1) ?? document.querySelector('.s-live [data-match]'); r.scrollIntoView({ block: 'center' }); })()`);
  await wait(400);
  const from = await js(`(() => { const r = [...document.querySelectorAll('.sched .row, .s-live .row')].at(-1) ?? document.querySelector('.s-live [data-match]'); const y = Math.round(scrollY); r.querySelector('.mlink').click(); return { y, id: r.dataset.match }; })()`);
  await until(`location.pathname === '/match/${from.id}' && !!document.querySelector('.mhead')`, 'a match page');
  await wait(800);
  const forward = await js(`({ grown: window.__grown.splice(0), drift: document.querySelector('main').className, y: Math.round(scrollY), left: document.querySelector('.mhead').style.transform + document.querySelector('.mhead').style.clipPath, still: document.querySelector('.mhead').getAnimations().length })`);
  await js(`document.querySelector('.back').click()`);
  await until(`location.pathname === '/' && !!document.querySelector('main .s-live')`, 'the home page');
  await wait(900);
  const backward = await js(`({ grown: window.__grown.splice(0), drift: document.querySelector('main').className, y: Math.round(scrollY), copies: document.querySelectorAll('.ghost').length, unseen: [...document.querySelectorAll('[data-match]')].filter((e) => (e.style.visibility === 'hidden' || e.style.opacity === '0')).length })`);
  console.log(`  a pressed row: its page's header grew out of it: ${forward.grown.length ? `yes, ${forward.grown.length} parts` : 'NO'} | the page starts at its top: ${forward.y === 0 ? 'yes' : 'NO'} | "All matches" shrank it back: ${backward.grown.length ? `yes, ${backward.grown.length} parts` : 'NO'} | the scores were at ${from.y}px, and are at ${backward.y}px | copies left behind: ${backward.copies}, rows left unseen: ${backward.unseen}`);
  if (!forward.grown.length || !backward.grown.length) throw new Error('a match page did not grow out of its row, or did not shrink back into it');
  if (forward.drift || backward.drift) throw new Error('the page drifted sideways as well as growing');
  if (forward.y || forward.left || forward.still || Math.abs(backward.y - from.y) > 2 || backward.copies || backward.unseen) throw new Error('the move between the pages left something out of place');
  await js(`document.querySelector('.sched .row .mlink, .s-live .mlink').click()`);
  await until(`location.pathname.startsWith('/match/') && !!document.querySelector('.mhead')`, 'a match page');
  await wait(800);
  await js(`window.__grown.length = 0; history.back()`);
  await until(`location.pathname === '/' && !!document.querySelector('main .s-live')`, 'the home page');
  await wait(300);
  const instant = await js(`window.__grown.length`);
  console.log(`  the browser's own Back: ${instant ? `${instant} things moved (bad)` : 'at once, nothing moved'}`);
  if (instant) throw new Error("the browser's own Back button played the page move");
  // The same for an event (Phase 12, step 5): its row in Events grows into its page, and shrinks back.
  if (await js(`!!document.querySelector('.s-events .erow .mlink')`)) {
    const row = await js(`(() => { window.__grown.length = 0; const r = document.querySelector('.s-events .erow'); r.scrollIntoView({ block: 'center' }); const y = Math.round(scrollY); r.querySelector('.mlink').click(); return { y, id: r.dataset.event, name: r.querySelector('b').innerText.trim() }; })()`);
    await until(`location.pathname === '/event/${row.id}' && !!document.querySelector('.phead')`, 'an event page');
    const atOnce = await js(`document.querySelector('.phead h1').innerText.replace(/\\s+/g, ' ').trim()`);
    await wait(900);
    const went = await js(`({ grown: window.__grown.splice(0), y: Math.round(scrollY), left: document.querySelector('.phead').style.transform + document.querySelector('.phead').style.clipPath })`);
    await until(`!!document.querySelector('.stage[data-stage]')`, 'the stage of the event', 30_000);
    await js(`document.querySelector('.back').click()`);
    await until(`location.pathname === '/' && !!document.querySelector('main .s-live')`, 'the home page');
    await wait(1100);
    const came = await js(`({ grown: window.__grown.splice(0), y: Math.round(scrollY), copies: document.querySelectorAll('.ghost').length, unseen: [...document.querySelectorAll('[data-event]')].filter((e) => (e.style.visibility === 'hidden' || e.style.opacity === '0')).length })`);
    console.log(`  a pressed event: its header was drawn at once as "${atOnce}" | it grew out of its row: ${went.grown.length ? `yes, ${went.grown.length} parts` : 'NO'} | "All matches" shrank it back: ${came.grown.length ? `yes, ${came.grown.length} parts` : 'NO'} | the scores were at ${row.y}px, and are at ${came.y}px | copies left behind: ${came.copies}, rows left unseen: ${came.unseen}`);
    if (atOnce !== row.name || !went.grown.length || !came.grown.length) throw new Error('an event page did not grow out of its row, or did not shrink back into it');
    if (went.y || went.left || Math.abs(came.y - row.y) > 2 || came.copies || came.unseen) throw new Error('the move to an event and back left something out of place');
  } else console.log('  NOT TESTED: Events is empty right now, so no event was pressed.');
  // With reduce motion on, nothing moves: the new day's cards do not animate, and the highlight jumps.
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await until(`!!document.querySelector('.days .glide')`, 'the day buttons');
  await js(`document.querySelectorAll('.days .day')[1].click()`);
  await until(`!!document.querySelector('.sched .grp.enter, .sched .empty')`, "today's events");
  await wait(300);
  const calm = await js(`({ moving: [...document.querySelectorAll('.sched .grp.enter, .sched .grp.enter *')].filter((c) => getComputedStyle(c).animationName !== 'none').length, glide: getComputedStyle(document.querySelector('.days .glide')).transitionDuration })`);
  console.log(`  with reduce motion on: event cards animating ${calm.moving} | the highlight's glide ${calm.glide}`);
  if (calm.moving || calm.glide !== '0s') throw new Error('something still moved with reduce motion on');
  await js(`window.__grown.length = 0; document.querySelector('.sched .row .mlink, .s-live .mlink').click()`);
  await until(`location.pathname.startsWith('/match/') && !!document.querySelector('.mhead')`, 'a match page');
  await wait(300);
  const quiet = await js(`window.__grown.length`);
  console.log(`  with reduce motion on, a pressed row: ${quiet ? 'grew (bad)' : 'its page simply opens'}`);
  if (quiet) throw new Error('a match page still grew out of its row with reduce motion on');
  await js(`history.back()`);
  await until(`location.pathname === '/' && !!document.querySelector('main .s-live')`, 'the home page');
  await send('Emulation.setEmulatedMedia', { features: [] });
  await shot('motion-home');
  await guard('step 28');
  }

  if (!HOME_ONLY && !MATCH_ONLY && !LOAD_ONLY && !DETAILS_ONLY && !BUSY && !CS2_ONLY) {
  console.log('=== 29. The stream before and after a match: on 15 minutes before the start, and 10 minutes after the end (2026-12-09) ===');
  {
    // Run at any hour: five of today's real matches, with made-up times and streams, are given to this test browser
    // in place of what is live and of today's list. One live, one pre-show (8 minutes to go), one post-show (ended 3 minutes ago),
    // one held back (5 minutes to go, but its stream is showing the live one), and one ended 12 minutes ago (too long).
    const from = new Date(); from.setHours(0, 0, 0, 0); const to = new Date(from); to.setDate(to.getDate() + 1);
    const real = ((await api(`/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`)).matches ?? []).filter((m) => m.sides.length === 2);
    if (real.length < 5) throw new Error(`today has only ${real.length} matches with two teams; the step needs five`);
    const at = (minutes) => new Date(Date.now() + minutes * 60_000).toISOString();
    const stream = (name) => [{ host: 'twitch.tv', language: 'en', url: `https://www.twitch.tv/${name}`, embedUrl: `https://player.twitch.tv/?channel=${name}`, official: true }];
    // Game start times are left out, so no Dota 2 details are asked of OpenDota for made-up games.
    const played = (winners) => winners.map((w, i) => ({ number: i + 1, status: w === null ? 'live' : 'finished', winner: w, minutes: w === null ? null : 34, startedAt: null }));
    const make = (m, status, tier, more) => ({ ...m, status, tier, endedAt: null, winner: null, forfeit: false, games: [], sides: m.sides.map((s) => ({ ...s, score: 0 })), ...more });
    const score = (m, a, b) => m.sides.map((s, i) => ({ ...s, score: i ? b : a }));
    const live = make(real[0], 'live', 'b', { startsAt: at(-50), games: played([1, null]), sides: score(real[0], 0, 1), streams: stream('scrimcheck_live') });
    const pre = make(real[1], 'upcoming', 's', { startsAt: at(8), streams: stream('scrimcheck_pre') });
    const post = make(real[2], 'finished', 'a', { startsAt: at(-150), endedAt: at(-3), winner: 0, games: played([0, 0]), sides: score(real[2], 2, 0), streams: stream('scrimcheck_post') });
    const held = make(real[3], 'upcoming', 's', { startsAt: at(5), streams: stream('scrimcheck_live') });
    const gone = make(real[4], 'finished', 's', { startsAt: at(-150), endedAt: at(-12), winner: 1, games: played([1, 1]), sides: score(real[4], 0, 2), streams: stream('scrimcheck_gone') });
    const list = [live, pre, post, held, gone];
    standIn = (address) => {
      if (address.endsWith('/api/live')) return JSON.stringify({ source: 'PandaScore', generatedAt: new Date().toISOString(), count: 1, matches: [live] });
      if (address.endsWith('/api/matches')) return JSON.stringify({ matches: list });
      const one = list.find((m) => address.endsWith(`/api/match/${m.id}`));
      return one ? JSON.stringify({ match: one }) : null;
    };
    await send('Fetch.enable', { patterns: [{ urlPattern: `${SITE}/api/*` }] });
    console.log(`  MADE-UP TIMES on real matches: live ${live.id}, pre-show ${pre.id}, post-show ${post.id}, held back ${held.id}, ended too long ago ${gone.id}`);

    const look = () => js(`(() => {
      const s = document.querySelector('.s-live');
      const about = (id) => {
        const e = s.querySelector('[data-match="' + id + '"]');
        return e ? { on: e.dataset.on ?? null, featured: e.classList.contains('hero'), tag: e.querySelector('.livetag')?.textContent.trim() ?? null, dot: !!e.querySelector('.lv-dot'), scores: [...e.querySelectorAll(':is(.big b, .pl)')].map((b) => b.textContent.trim()).join('-'), text: e.innerText.replace(/\\s+/g, ' ').trim(), watch: e.querySelector('a[data-watch]')?.getAttribute('href') ?? null } : null;
      };
      return {
        heading: s.querySelector('h2').innerText.trim(), note: s.querySelector('.note')?.innerText.trim() ?? null, line: s.querySelector('.livemore')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
        live: about(${live.id}), pre: about(${pre.id}), post: about(${post.id}), held: !!s.querySelector('[data-match="${held.id}"]'), gone: !!s.querySelector('[data-match="${gone.id}"]'),
        tabCounts: [...document.querySelectorAll('.tab .n')].map((n) => Number(n.innerText.trim())),
        sideways: document.documentElement.scrollWidth > innerWidth,
      };
    })()`);
    const home = async () => {
      await send('Page.navigate', { url: SITE });
      await until(`!!document.querySelector('.s-live [data-match="${pre.id}"]')`, 'the pre-show in Live now');
      await settle();
      return look();
    };

    await size(1440, 900);
    const wide = await home();
    console.log(`  1440 wide: heading "${wide.heading}" | note: ${wide.note === null ? 'none' : `"${wide.note}"`}`);
    for (const k of ['pre', 'live', 'post']) console.log(`    ${k}: ${JSON.stringify(wide[k])}`);
    console.log(`    held back shown: ${wide.held ? 'YES' : 'no'} | ended 12 minutes ago shown: ${wide.gone ? 'YES' : 'no'} | live counts on the game tabs: ${JSON.stringify(wide.tabCounts)}`);
    if (!wide.pre?.featured || wide.pre.on !== 'pre' || wide.pre.tag !== 'Pre-show' || !/Starts in [78]m/.test(wide.pre.text) || wide.pre.watch !== `/match/${pre.id}`) throw new Error('the pre-show is not the featured card, with its tag, its start, and a tap that starts the stream on our match page');
    if (!wide.live || wide.live.featured || wide.live.on !== null || wide.live.tag !== null || !wide.live.dot) throw new Error('the live match is not a row of its own, marked with the live circle');
    if (!wide.post || wide.post.on !== 'post' || wide.post.tag !== 'Post-show' || wide.post.dot || wide.post.scores !== '2-0') throw new Error('the post-show row does not show its tag and its final score, or is marked as live');
    if (wide.held || wide.gone) throw new Error('a match shows that should not: one whose stream is showing another match, or one that ended over 10 minutes ago');
    // The note that counted the matches being played went (Collin, 2026-12-16: too wordy). The game tabs still count only those.
    if (wide.note !== null) throw new Error(`Live now has a note while its scores are fresh: "${wide.note}"`);
    if (wide.tabCounts.reduce((a, b) => a + b, 0) !== 1) throw new Error('the game tabs count more than the one match being played');
    await noTier('Live now with a pre-show and a post-show');
    await shot('around-desktop');

    await size(360, 780, true);
    const narrow = await home();
    console.log(`  360 wide: featured ${narrow.pre?.featured ? 'the pre-show' : 'NOT the pre-show'} | note: ${narrow.note === null ? 'none' : `"${narrow.note}"`} | the line reads "${narrow.line}" | sideways scrolling: ${narrow.sideways ? 'YES' : 'no'}`);
    if (!narrow.pre?.featured || !narrow.live || !narrow.post || narrow.line !== null || narrow.sideways || narrow.note !== null) throw new Error('on a phone, the pre-show is not featured with the other two in rows under it, Live now has a note, or the page scrolls sideways');
    await shot('around-phone-360');
    await size(1440, 900);

    // The match pages: the player offers the stream around the match. Opened by a tap on the featured card, it starts at once.
    const player = async (m) => {
      await send('Page.navigate', { url: `${SITE}/match/${m.id}` });
      await until(`!!document.querySelector('.player .playbtn, .player b')`, `match page ${m.id}`);
      await settle();
      return js(`(() => { const p = document.querySelector('.player'); return { text: p.innerText.replace(/\\s+/g, ' ').trim(), button: !!p.querySelector('.playbtn'), idle: p.classList.contains('idle'), chips: [...document.querySelectorAll('.pl-bar .chan')].map((c) => c.tagName + ' ' + c.innerText.trim()) }; })()`);
    };
    const before = await player(pre);
    console.log(`  pre-show match page: "${before.text}" | play button: ${before.button ? 'yes' : 'NO'} | stream buttons: ${JSON.stringify(before.chips)}`);
    if (!before.button || !/^Watch the pre-show/i.test(before.text) || before.idle) throw new Error('the pre-show match page does not offer the stream');
    await shot('around-match-pre');
    const after = await player(post);
    console.log(`  post-show match page: "${after.text}" | play button: ${after.button ? 'yes' : 'NO'} | stream buttons: ${JSON.stringify(after.chips)}`);
    if (!after.button || !/^Watch the post-show/i.test(after.text) || after.chips.some((c) => c.includes('Channel'))) throw new Error('the post-show match page does not offer the stream');
    await shot('around-match-post');
    await home();
    await tap(`.s-live .hero a[data-watch]`);
    await until(`location.pathname === '/match/${pre.id}' && !!document.querySelector('.player iframe')`, 'a tap on the featured card to open the match page and start the stream');
    const src = await js(`document.querySelector('.player iframe').src`);
    console.log(`  a tap on the pre-show card: the match page opened and started ${src.split('&')[0]}`);
    if (!src.startsWith('https://player.twitch.tv/?channel=scrimcheck_pre&')) throw new Error('a tap on the pre-show card did not start its stream');
    await send('Page.navigate', { url: 'about:blank' });
    standIn = null;
    await send('Fetch.disable');
  }
  await guard('step 29');
  }

  if (!HOME_ONLY && !MATCH_ONLY && !LOAD_ONLY && !DETAILS_ONLY && !BUSY && !AROUND_ONLY) {
  console.log('=== 30. The maps of a big finished CS2 match, from Cito (2026-12-11) ===');
  await size(1440, 900); // alone, these steps would start in whatever window the browser opens
  {
    const dayOf = async (offset) => { const from = new Date(); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() + offset); const to = new Date(from); to.setDate(to.getDate() + 1); return (await api(`/api/matches?from=${from.toISOString()}&to=${to.toISOString()}`)).matches ?? []; };
    const big = (m) => m.game.slug === 'cs-go' && m.tier === 's' && m.status === 'finished' && !m.forfeit && m.sides.length === 2;
    // The latest big finished CS2 match of the last three days that the site has maps for, asked through the site's own route.
    let pick = null;
    let details = null;
    for (const offset of [0, -1, -2]) {
      for (const m of (await dayOf(offset)).filter(big).reverse().slice(0, 4)) {
        const d = await api(`/api/match/${m.id}/details`);
        if (d.maps?.length) { pick = m; details = d; break; }
      }
      if (pick) break;
    }
    if (!pick) {
      console.log('  NOT TESTED: no finished top-tier CS2 match of the last three days has maps from Cito.');
    } else {
      const names = pick.sides.map((s) => s.competitor.name);
      const done = pick.games.filter((g) => g.status === 'finished');
      console.log(`  ${names.join(' vs ')} (${pick.event.name}, match ${pick.id}, ${pick.sides.map((s) => s.score).join('-')}): ${details.maps.length} of ${done.length} finished games have their map | source: ${details.source}`);

      // 1. The site's answer against PandaScore's: each map's winner is the winner of that game, and the maps give the series score.
      const wins = [0, 0];
      for (const x of details.maps) {
        const won = x.rounds[0] > x.rounds[1] ? 0 : 1;
        wins[won] += 1;
        const agrees = pick.games.find((g) => g.number === x.number)?.winner === won;
        console.log(`    game ${x.number}: ${x.name} ${x.rounds.join('-')} | halves ${JSON.stringify(x.halves)} | players ${x.players[0].length}+${x.players[1].length} | picked by ${x.pick === null ? 'neither' : names[x.pick]} | ${agrees ? 'the same winner as PandaScore' : 'ANOTHER WINNER THAN PANDASCORE'}`);
        if (!agrees) throw new Error(`game ${x.number}: Cito's map has another winner than PandaScore's game`);
      }
      if (details.maps.length === done.length && wins.join() !== pick.sides.map((s) => s.score).join()) throw new Error(`the maps give ${wins.join('-')}, PandaScore's series score is ${pick.sides.map((s) => s.score).join('-')}`);
      console.log(`  veto: ${details.veto.map((v) => `${v.side === null ? '' : pick.sides[v.side].competitor.short ?? names[v.side]} ${v.action} ${v.map}`.trim()).join(' · ') || 'none'}`);

      // The Games card on its own, the whole of it. The page is scrolled to the top first, so the pinned game tabs are not drawn over it.
      const shotCard = async (name) => {
        await js('scrollTo(0, 0)');
        await wait(300);
        const box = await js(`(() => { const r = document.querySelector('[data-part=games]').getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; })()`);
        const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...box, scale: 1 } });
        await writeFile(path.join(OUT, `${name}.png`), Buffer.from(data, 'base64'));
        console.log(`  saved ${name}.png`);
      };
      // Whether everything in the panel is inside the page's column (Phase 12: the panel is as wide as the header).
      const fits = () => js(`(() => { const c = document.querySelector('[data-part=games]'); const b = c.getBoundingClientRect(); return { panel: Math.round(c.querySelector('.gd').scrollWidth), card: Math.round(b.width), cut: [...c.querySelectorAll('.gd-k, .gd-n, .gd-src, .md-veto, .md-pl td')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > b.right + 1 || r.left < b.left - 1); }).length }; })()`);

      // 2. On the page. The maps are held back at first, to see that the Games table does not move when they arrive.
      held.length = 0;
      await send('Fetch.enable', { patterns: [{ urlPattern: `${SITE}/api/match/${pick.id}/details*` }] });
      await send('Page.navigate', { url: `${SITE}/match/${pick.id}` });
      await until(`document.querySelector('.mp')?.dataset.match === '${pick.id}' && !!document.querySelector('.strip')`, 'the games', 30_000);
      for (let i = 0; i < 50 && !held.length; i++) await wait(200);
      const where = () => js(`(() => { const s = document.querySelector('.strip'); return { height: Math.round(s.getBoundingClientRect().height), cells: [...s.querySelectorAll('.gp')].map((c) => Math.round(c.getBoundingClientRect().left)).join(), open: s.querySelectorAll('button.gp').length, below: getComputedStyle(document.querySelector('.mgrid')).visibility, maps: [...s.querySelectorAll('small em')].map((e) => e.textContent.replace(/^, /, '')).join(), rounds: [...s.querySelectorAll('.rounds')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()).join() }; })()`);
      const before = await where();
      const wasHeld = held.length > 0;
      for (const requestId of held.splice(0)) await send('Fetch.continueRequest', { requestId }).catch(() => {});
      await send('Fetch.disable');
      await until(`document.querySelectorAll('.strip button.gp').length === ${details.maps.length}`, 'a button on each map');
      const after = await where();
      const moved = before.cells !== after.cells || before.height !== after.height;
      if (!wasHeld || before.open) console.log('  NOT TESTED: the maps were not held back, so the games could not be seen before they arrived.');
      else console.log(`  the games before the maps arrived: ${before.open} buttons, what is below them ${before.below} | after: ${after.open} buttons, maps "${after.maps}", rounds "${after.rounds}", what is below ${after.below} | the games moved: ${moved ? `YES (${before.cells} / ${before.height}px, then ${after.cells} / ${after.height}px)` : 'no'}`);
      if (wasHeld && moved) throw new Error('the games moved when the maps arrived');
      if (wasHeld && (before.below !== 'hidden' || after.below !== 'visible')) throw new Error('what is below the games did not wait for the maps, or never showed');
      const wantMaps = details.maps.map((x) => x.name).join();
      const wantRounds = details.maps.map((x) => { const w = x.rounds[0] > x.rounds[1] ? 0 : 1; return `${x.rounds[w]} ${x.rounds[1 - w]}`; }).join();
      if (after.maps !== wantMaps || after.rounds !== wantRounds) throw new Error(`the rows show "${after.maps}" and "${after.rounds}"; the site's answer has "${wantMaps}" and "${wantRounds}"`);

      // 3. A finished match opens with its first map's details (Phase 12). Closed and opened again with real clicks, as a visitor would.
      const first = details.maps[0];
      await until(`!!document.querySelector('.gd')`, 'the first map opened' + ', open from the start');
      await wait(1200); // the games have slid into place
      await tap('.strip button.gp');
      await until(`!document.querySelector('.gd')`, 'a second press to close it');
      await tap('.strip button.gp');
      await until(`!!document.querySelector('.gd')`, 'the first map opened');
      await js(`document.querySelector('.strip').scrollIntoView({ block: 'start' }); scrollBy(0, -90)`);
      const panel = await js(`(() => {
        const flat = (s) => (s ?? '').replace(/\\s+/g, ' ').trim();
        const gd = document.querySelector('.gd');
        const cell = (td) => flat((td.querySelector('[aria-hidden=true]') ?? td).innerText);
        return {
          sides: [...gd.querySelectorAll('.gd-side')].map((s, i) => ({ head: flat(gd.querySelectorAll('.gd-n')[i].innerText) + ', ' + flat(gd.querySelectorAll('.gd-k .fig > span:not(.dash), .gd-k .fig > b')[i]?.innerText ?? '?') + ' rounds', players: [...s.querySelectorAll('.md-pl tbody tr')].map((tr) => flat([...tr.children].map(cell).join(' '))) })),
          veto: flat(gd.querySelector('.md-veto')?.innerText),
          src: flat(gd.querySelector('.gd-src')?.innerText),
          expanded: document.querySelector('.strip button.gp').getAttribute('aria-expanded'),
        };
      })()`);
      for (const s of panel.sides) console.log(`    ${s.head} | ${s.players.join(' · ')}`);
      console.log(`    ${panel.veto} | ${panel.src} | the open button says expanded: ${panel.expanded}`);
      const flat = (s) => s.replace(/\s+/g, ' ').trim();
      const want = [0, 1].map((s) => first.players[s].map((p) => flat(`${p.name} ${p.kills} ${p.deaths} ${p.adr === null ? '' : Math.round(p.adr)} ${p.rating === null ? '' : p.rating.toFixed(2)}`)).join(' · '));
      if (want.join(' | ') !== panel.sides.map((s) => s.players.join(' · ')).join(' | ')) throw new Error(`the panel does not show the site's answer: expected ${want.join(' | ')}`);
      if (!panel.sides.every((s, i) => s.head.endsWith(`, ${first.rounds[i]} rounds`))) throw new Error('the panel shows the wrong rounds');
      if (details.veto.length && !(panel.veto.startsWith('Veto') && details.veto.every((v) => panel.veto.includes(v.map)))) throw new Error('the panel does not show the veto');
      if (!panel.src.includes('Cito') || panel.expanded !== 'true') throw new Error('the panel does not name Cito, or the open button does not say it is open');
      const desk = await fits();
      console.log(`  at 1440px: the panel is ${desk.panel}px in a column ${desk.card}px wide | things cut off: ${desk.cut}`);
      if (desk.panel > desk.card + 1 || desk.cut) throw new Error('with a map opened, the panel is wider than its column, or something in it sticks out');
      await wait(400);
      await shot('cs2-maps-desktop-page', true);
      await shotCard('cs2-maps-desktop');

      // 4. A phone, 360 wide.
      await size(360, 800, true);
      await send('Page.reload');
      await until(`document.querySelector('.mp')?.dataset.match === '${pick.id}' && document.querySelectorAll('.strip button.gp').length === ${details.maps.length}`, 'the match page on a phone', 30_000);
      await until(`!!document.querySelector('.gd')`, 'the first map opened on a phone');
      await js(`document.querySelector('.strip').scrollIntoView({ block: 'start' }); scrollBy(0, -70)`);
      const phone = await js(`({ page: document.documentElement.scrollWidth, cut: [...document.querySelectorAll('.md-pl tbody th, .gd-n')].filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.innerText) })`);
      const narrow = await fits();
      console.log(`  at 360px: page width ${phone.page}px | the panel is ${narrow.panel}px in a column ${narrow.card}px wide | things cut off: ${narrow.cut} | names cut short with "…": ${phone.cut.length ? phone.cut.join(', ') : 'none'}`);
      if (phone.page > 360) throw new Error('the match page scrolls sideways at 360px with a map opened');
      if (narrow.panel > narrow.card + 1 || narrow.cut) throw new Error('at 360px, with a map opened, the panel is wider than its column, or something in it sticks out');
      await wait(400);
      await shotCard('cs2-maps-phone-360');
      await size(1440, 900);

      // 5. Hide scores on: no maps on the page, and none asked for. (Off while Hide scores is switched off.)
      if (HIDE_SCORES) {
      if (!(await js(`document.documentElement.hasAttribute('data-noscores')`))) await tap('.top .sw');
      await until(`document.documentElement.hasAttribute('data-noscores')`, 'Hide scores to turn on');
      const from = apiCalls.length;
      await send('Page.reload');
      await until(`document.querySelector('.mp')?.dataset.match === '${pick.id}' && !document.querySelector('.mp [aria-busy=true]')`, 'the match page with Hide scores on', 30_000);
      await wait(2000);
      const hidden = await js(`document.querySelectorAll('.gd, button.gp, .gp em').length`);
      const asked = apiCalls.slice(from).filter((c) => c.url.endsWith('/details')).length;
      console.log(`  with Hide scores on: maps on the page ${hidden} | details asked for ${asked} times`);
      if (hidden || asked) throw new Error('with Hide scores on, CS2 maps are shown or asked for');
      await tap('.top .sw');
      await until(`!document.documentElement.hasAttribute('data-noscores')`, 'Hide scores to turn off');
      }
    }
  }
  await guard('step 30');
  }

  console.log('=== 25. Requests the page made to our own server ===');
  const tally = {};
  for (const c of apiCalls) tally[c.url] = (tally[c.url] ?? 0) + 1;
  console.log(`  ${JSON.stringify(tally)} over ${apiCalls.length ? ((apiCalls.at(-1).t - apiCalls[0].t) / 1000).toFixed(0) : 0} s`);
  over = true;
  await send('Browser.close').catch(() => {});
} catch (e) {
  failed = true;
  console.log(`CHECK FAILED: ${e.message}`);
} finally {
  over = true;
  killTree(edge.pid);
  server?.kill();
  await wait(600);
  // Proof the throwaway browser stayed private: nothing from the Windows user's Edge was synced into it.
  const synced = await readdir(path.join(profile, 'Default', 'Extensions')).catch(() => []);
  console.log(`=== Test browser ===\n  extensions synced into the throwaway profile: ${synced.length}`);
  if (synced.length) failed = true;
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }).catch(() => {});
}

console.log('=== Browser console ===');
console.log(problems.length ? problems.map((p) => `  ${p}`).join('\n') : '  clean: no errors, no warnings, no failed requests');
if (playerNoise.length) console.log(`  while a stream player was on the page (reported, not counted as ours):\n${[...new Set(playerNoise)].map((p) => `    ${p}`).join('\n')}`);
if (expected.length) console.log(`  caused on purpose by asking for things that do not exist:\n${[...new Set(expected)].map((p) => `    ${p}`).join('\n')}`);
console.log('=== PandaScore calls made by the server ===');
const calls = serverLog.filter((l) => l.includes('[pandascore] GET'));
console.log(REMOTE ? `  ${counted(0)}` : `  ${calls.length} calls | ${calls.at(-1)?.split('|')[1]?.trim() ?? ''}`);
console.log('=== Cito calls made by the server ===');
const citoCalls = serverLog.filter((l) => l.includes('[cito] GET'));
console.log(REMOTE ? '  not seen: the site is remote' : `  ${citoCalls.length} calls${citoCalls.length ? ` | ${citoCalls.at(-1).split('|')[1]?.trim() ?? ''}` : ''}`);
for (const l of serverLog.filter((x) => /error|warn/i.test(x) && !x.includes('[pandascore] GET') && !x.includes('[cito] GET'))) console.log(`  server: ${l}`);
const bad = failed || problems.length > 0;
console.log(`=== Result ===\n  ${bad ? 'FAILED' : gaps ? `passed what it could try, but ${gaps} part(s) could not be tried: see the lines marked "NOT TESTED"` : 'passed, and every part was tried'}`);
process.exit(bad ? 1 : gaps ? 2 : 0);
