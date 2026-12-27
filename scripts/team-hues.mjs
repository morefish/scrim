// Reads the colour of every team logo we can find, and writes lib/team-hues.json: team number -> hue (0 to 359), or null for
// a logo with no colour. The server adds it to each team, so the site paints the right colours at once (lib/team-color.ts).
// Run from the project root, about once a season, or when new teams show grey for a moment:
//   node --env-file-if-exists=.env.local scripts/team-hues.mjs [output-folder]
// It asks PandaScore for about 16 pages of matches, downloads each logo's small copy, and measures it in the hidden browser
// (EDGE_PATH, as in scripts/browser-check.mjs) with the site's own sums (`measure` in lib/logo-tone.ts).
// Teams already on the list are kept, with their colour measured again if they were found.
// With an output folder it also draws a sheet of 40 teams as match rows would paint them.

import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const OUT = process.argv[2] ? path.resolve(process.argv[2]) : null;
const FILE = 'lib/team-hues.json';
const EDGE = process.env.EDGE_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const TOKEN = process.env.PANDASCORE_TOKEN;
if (!TOKEN) { console.log('PANDASCORE_TOKEN is not set.'); process.exit(1); }
// The nine games, by PandaScore's address names (GAMES in lib/home.ts).
const GAMES = ['csgo', 'dota2', 'valorant', 'lol', 'codmw', 'ow', 'rl', 'r6siege', 'pubg'];

const teams = new Map();
const add = (t) => { if (t?.id && t.image_url) teams.set(t.id, { id: t.id, name: t.name, url: t.image_url }); };
const ask = async (p) => {
  const res = await fetch(`https://api.pandascore.co${p}`, { headers: { Authorization: `Bearer ${TOKEN}` } });
  if (!res.ok) { console.log(`  ${p.split('?')[0]}: HTTP ${res.status}`); return []; }
  return res.json();
};
const read = (list) => { for (const m of list) for (const o of m.opponents ?? []) if (o.type === 'Team') add(o.opponent); };
await Promise.all([
  ask('/matches/running?per_page=100').then(read), ...[1, 2, 3].map((n) => ask(`/matches/upcoming?per_page=100&page=${n}`).then(read)),
  ...GAMES.map((g) => ask(`/${g}/matches/past?per_page=100`).then(read)), ...[1, 2, 3].map((n) => ask(`/matches/past?per_page=100&page=${n}`).then(read)),
]);
console.log(`teams with a logo: ${teams.size}`);

// The small copies, eight at a time.
const thumb = (u) => { const i = u.lastIndexOf('/'); return u.slice(i + 1).startsWith('thumb_') ? u : `${u.slice(0, i + 1)}thumb_${u.slice(i + 1)}`; };
const queue = [...teams.values()];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let t; (t = queue.pop());) {
    for (const u of [thumb(t.url), t.url]) {
      const res = await fetch(u, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
      if (!res?.ok) continue;
      const type = res.headers.get('content-type')?.split(';')[0] || 'image/png';
      if (!type.startsWith('image/')) continue;
      t.data = `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
      break;
    }
  }
}));

// The site's own measuring, run in the browser: the two files with their types taken off by Node's own remover.
const { stripTypeScriptTypes } = await import('node:module');
const own = async (f) => stripTypeScriptTypes(await readFile(f, 'utf8'));
const tone = await own('lib/logo-tone.ts');
const measure = tone.slice(tone.indexOf('function measure('), tone.indexOf('/** Measures one logo.'));
const colour = (await own('lib/team-color.ts')).replace(/^export /gm, '');

const profile = await mkdtemp(path.join(tmpdir(), 'scrim-hues-'));
const flags = ['--headless=new', '--remote-debugging-port=9334', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions', '--disable-sync', '--hide-scrollbars', 'about:blank'];
const edge = spawn(EDGE, flags, { stdio: 'ignore' });
try {
  let tab;
  for (let i = 0; i < 60 && !tab; i++) {
    await new Promise((r) => setTimeout(r, 250));
    tab = await fetch('http://127.0.0.1:9334/json/list').then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
  }
  if (!tab) throw new Error('the browser did not start');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let seq = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); w(m); } };
  const send = (method, params = {}) => new Promise((ok) => { const id = ++seq; waiting.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await js(`var FLAT = { color: null, lum: .5, vivid: 0, flat: false }; ${measure}; ${colour}; window.hue = async (src) => {
    const im = new Image(); im.src = src; await im.decode(); const c = measure(im).color; return c ? hueOf(...c.match(/\\d+/g).map(Number)) : null; }; 0`);
  const old = JSON.parse(await readFile(FILE, 'utf8').catch(() => '{}'));
  let read = 0, failed = 0;
  for (const t of teams.values()) {
    if (!t.data) { failed++; continue; }
    try { t.hue = await js(`hue(${JSON.stringify(t.data)})`); old[t.id] = t.hue; read++; } catch { failed++; }
  }
  await writeFile(FILE, `${JSON.stringify(Object.fromEntries(Object.entries(old).sort((a, b) => a[0] - b[0]))).replace(/,/g, ',\n')}\n`);
  console.log(`measured ${read}, could not read ${failed}, on the list ${Object.keys(old).length}, with no colour ${Object.values(old).filter((h) => h === null).length}`);

  if (OUT) {
    await mkdir(OUT, { recursive: true });
    const some = [...teams.values()].filter((t) => t.hue !== undefined);
    const step = Math.max(1, Math.floor(some.length / 40));
    const picks = some.filter((_, i) => i % step === 0).slice(0, 40);
    await send('Emulation.setDeviceMetricsOverride', { width: 1240, height: 1010, deviceScaleFactor: 1, mobile: false });
    await js(`document.body.style.cssText = 'margin:0;padding:20px;background:#0a0a0a;color:#fff;font:700 17px Arial;display:grid;grid-template-columns:1fr 1fr;gap:8px';
      const P = ${JSON.stringify(picks.map((t) => ({ n: t.name, h: t.hue, d: t.data })))};
      for (let i = 0; i < P.length; i += 2) { const a = P[i], b = P[i + 1]; if (!b) break; const c = pair(a.h, b.h).map(css);
        const half = (t, k) => '<div style="flex:1;display:flex;align-items:center;gap:14px;padding:0 18px;flex-direction:' + (k ? 'row-reverse' : 'row') + ';background:' + c[k] + '"><img src="' + t.d + '" style="width:60px;height:60px;object-fit:contain">' + t.n.replace(/</g, '') + '</div>';
        document.body.insertAdjacentHTML('beforeend', '<div style="display:flex;height:89px;border-radius:12px;overflow:hidden">' + half(a, 0) + half(b, 1) + '</div>'); }
      Promise.all([...document.images].map((i) => i.decode())).then(() => 0)`);
    const { result } = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile(path.join(OUT, 'team-colours.png'), Buffer.from(result.data, 'base64'));
    console.log(`sheet: ${path.join(OUT, 'team-colours.png')}`);
  }
  ws.close();
} finally {
  edge.kill();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
