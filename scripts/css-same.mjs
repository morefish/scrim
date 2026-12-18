// Proves a stylesheet change leaves the pages looking the same (Phase 11, 2026-12-17: the set-up of Tailwind and shadcn/ui,
// and later the removal of the old styles). Live data changes between two runs, so it does not compare two screenshots of the
// live site. It saves each page's drawn HTML once, then draws that same HTML with each build's CSS and compares the pixels.
//
//   node --env-file-if-exists=.env.local scripts/css-same.mjs snap <dir>
//       Starts the current build on port 3210 (run `npm run build` first), opens the home, match, event, team and player pages
//       at 1440px and 360px, and saves into <dir>: each page's HTML without its scripts, the stylesheets it loads, and a copy
//       of the build's CSS and fonts. The pages are found from the home page, or taken from <dir>/pages.json if it is there.
//   node scripts/css-same.mjs compare <dirA> <dirB> <outDir>
//       Draws the HTML saved in <dirA> twice, once with <dirA>'s stylesheets and once with <dirB>'s, and compares them pixel
//       by pixel. Exit 0 when every page is the same, 1 when one is not (its two pictures are saved in <outDir>).
//
// Edge is started locked down, as the browser check does, with reduced motion so pulsing dots hold still. Each page gets a
// fresh browser, so nothing one page leaves behind can reach the next. (Written while a player page froze on 2026-12-17:
// that was the site's own bug, fixed in lib/use-title.ts, not the browser's.)
// From Git Bash, a page path given on the command line ("/player/1") is turned into a Windows path: pages are found
// from the home page or read from pages.json instead.

import { spawn, execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [mode, ...args] = process.argv.slice(2);
if (!['snap', 'compare'].includes(mode)) { console.log('usage: css-same.mjs snap <dir> | compare <dirA> <dirB> <outDir>'); process.exit(1); }
const WIDTHS = [{ name: 'desktop', width: 1440, height: 900, mobile: false }, { name: 'phone', width: 360, height: 780, mobile: true }];
const DEBUG_PORT = 9334;
const EDGE = process.env.EDGE_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const killTree = (pid) => { try { execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ } };
const within = (ms, what, work) => Promise.race([work, new Promise((_, no) => setTimeout(() => no(new Error(`${what} took longer than ${ms / 1000} s`)), ms))]);

let edgePid = null;
let server = null;
const stopAll = () => { if (edgePid) killTree(edgePid); if (server) killTree(server.pid); };
setTimeout(() => { console.log('FAILED: ran longer than 15 minutes'); stopAll(); process.exit(1); }, 900_000).unref();

// ---- a fresh, locked-down browser (the flags are scripts/browser-check.mjs's), at one screen size ----
async function browser(w) {
  const profile = await mkdtemp(path.join(tmpdir(), 'scrim-css-'));
  const edge = spawn(EDGE, [
    '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
    '--inprivate', '--disable-sync', '--disable-extensions', '--disable-features=msImplicitSignin,msEdgeSyncFre',
    '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', 'about:blank',
  ], { stdio: 'ignore' });
  edgePid = edge.pid;
  let tab;
  for (let i = 0; i < 60 && !tab; i++) {
    tab = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
    if (!tab) await wait(250);
  }
  if (!tab) throw new Error('the browser did not start');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('could not connect to the browser')); });
  let seq = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (!m.id) return; const x = waiting.get(m.id); waiting.delete(m.id); if (m.error) x?.no(new Error(m.error.message)); else x?.ok(m.result); };
  const send = (method, params = {}) => new Promise((ok, no) => {
    const id = ++seq;
    const timer = setTimeout(() => { waiting.delete(id); no(new Error(`no answer to ${method} within 30 s`)); }, 30_000);
    waiting.set(id, { ok: (v) => { clearTimeout(timer); ok(v); }, no: (e) => { clearTimeout(timer); no(e); } });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Page.enable');
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: w.width, height: w.height, deviceScaleFactor: 1, mobile: w.mobile });
  const go = (url) => within(45_000, `loading ${url}`, (async () => {
    await send('Page.navigate', { url });
    for (const end = Date.now() + 30_000; Date.now() < end && (await js('document.readyState').catch(() => '')) !== 'complete';) await wait(200);
    await js('document.fonts.ready.then(() => true)');
  })());
  // Every picture loaded (or failed), after scrolling through the page: lower logos load as they come into view.
  const settle = () => within(45_000, 'waiting for the pictures', js(`(async () => {
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let y = 0; y < document.body.scrollHeight; y += innerHeight) { scrollTo(0, y); await pause(120); }
    scrollTo(0, 0);
    for (let i = 0; i < 25 && [...document.images].some((im) => !im.complete); i++) await pause(200);
    await pause(500);
    return true;
  })()`));
  const close = () => { try { ws.close(); } catch { /* gone */ } killTree(edge.pid); edgePid = null; };
  return { send, js, go, settle, close };
}

try {
  if (mode === 'snap') {
    const [dir] = args;
    if (!dir) throw new Error('snap needs a folder');
    await mkdir(dir, { recursive: true });
    const log = [];
    server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3210'], { stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [server.stdout, server.stderr]) s.on('data', (b) => log.push(String(b)));
    for (let i = 0; i < 80 && !log.join('').includes('Ready'); i++) await wait(250);
    if (log.join('').includes('EADDRINUSE')) throw new Error('port 3210 is in use: another copy of the site is running');
    const SITE = 'http://127.0.0.1:3210';

    // The pages: given (to draw the same ones again), or found from the home page.
    const given = path.join(dir, 'pages.json');
    let pages = existsSync(given) ? JSON.parse(await readFile(given, 'utf8')) : null;
    if (!pages) {
      const first = (b, prefix) => b.js(`document.querySelector('a[href^="${prefix}"]')?.getAttribute('href') ?? null`);
      const look = async (url, wanted) => { const b = await browser(WIDTHS[0]); try { await b.go(SITE + url); await wait(5000); const r = {}; for (const [k, p] of Object.entries(wanted)) r[k] = await first(b, p); return r; } finally { b.close(); } };
      pages = { home: '/', ...(await look('/', { match: '/match/', event: '/event/' })) };
      Object.assign(pages, await look(pages.match, { team: '/team/', player: '/player/' }));
      if (!pages.player && pages.team) Object.assign(pages, await look(pages.team, { player: '/player/' }));
      for (const [k, v] of Object.entries(pages)) if (!v) throw new Error(`found no ${k} page to draw`);
      await writeFile(given, JSON.stringify(pages, null, 2));
    }
    console.log('pages:', JSON.stringify(pages));

    for (const w of WIDTHS) {
      for (const [name, url] of Object.entries(pages)) {
        const b = await browser(w);
        try {
          await b.go(SITE + url);
          await wait(4000);
          await b.settle();
          const saved = await within(30_000, `saving ${name}`, b.js(`(() => {
            const sheets = [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.getAttribute('href'));
            const c = document.documentElement.cloneNode(true);
            c.querySelectorAll('script, link[rel="preload"], link[rel="modulepreload"], link[rel="stylesheet"], next-route-announcer').forEach((e) => e.remove());
            return { sheets, html: '<!DOCTYPE html>' + c.outerHTML };
          })()`));
          await writeFile(path.join(dir, `${name}-${w.name}.html`), saved.html);
          await writeFile(path.join(dir, `${name}-${w.name}.json`), JSON.stringify(saved.sheets));
          console.log(`  saved ${name} at ${w.width}px (${saved.sheets.length} stylesheet(s), ${Math.round(saved.html.length / 1024)} KB of HTML)`);
        } finally { b.close(); }
      }
    }
    // The build's CSS and fonts, so the pages can be drawn later without this build.
    await cp('.next/static', path.join(dir, '_next/static'), { recursive: true, filter: (src) => !/\.(js|map)$/.test(src) });
    console.log(`copied the build's CSS and fonts to ${dir}`);
  } else {
    const [dirA, dirB, out] = args;
    if (!dirA || !dirB || !out) throw new Error('compare needs <dirA> <dirB> <outDir>');
    await mkdir(out, { recursive: true });
    // A small server: the page being drawn at /page, the chosen build's CSS and fonts at /_next/static, the site's own files.
    let root = dirA;
    let page = '';
    const types = { '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp' };
    const files = createServer(async (req, res) => {
      const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (p === '/page') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(page); return; }
      const file = p.startsWith('/_next/static/') ? path.join(root, p) : path.join('public', p);
      try { const body = await readFile(file); res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); res.end(body); }
      catch { res.writeHead(404); res.end(); }
    });
    await new Promise((ok) => files.listen(3298, '127.0.0.1', ok));
    const draw = async (html, sheets, w) => {
      page = html.replace('</head>', sheets.map((h) => `<link rel="stylesheet" href="${h}">`).join('') + '</head>');
      const b = await browser(w);
      try {
        await b.go('http://127.0.0.1:3298/page');
        await b.settle();
        const { cssContentSize: c } = await b.send('Page.getLayoutMetrics');
        const clip = { x: 0, y: 0, width: Math.ceil(c.width), height: Math.min(Math.ceil(c.height), 8000), scale: 1 };
        return { png: (await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip })).data, clip, b };
      } catch (e) { b.close(); throw e; }
    };
    let bad = 0;
    for (const file of (await readdir(dirA)).filter((f) => f.endsWith('.html')).sort()) {
      const html = await readFile(path.join(dirA, file), 'utf8');
      const w = WIDTHS.find((x) => file.endsWith(`-${x.name}.html`));
      const json = file.replace(/\.html$/, '.json');
      root = dirA; const a = await draw(html, JSON.parse(await readFile(path.join(dirA, json), 'utf8')), w); a.b.close();
      root = dirB; const b = await draw(html, JSON.parse(await readFile(path.join(dirB, json), 'utf8')), w);
      let verdict;
      try {
        if (a.clip.height !== b.clip.height || a.clip.width !== b.clip.width) verdict = `DIFFERENT SIZE: ${a.clip.width}x${a.clip.height} and ${b.clip.width}x${b.clip.height}`;
        else if (a.png === b.png) verdict = 'same, pixel for pixel';
        else {
          // Not the same file: count the pixels that differ, in the browser.
          const d = await b.b.js(`(async () => {
            const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/png;base64,' + s; });
            const [x, y] = await Promise.all([load(${JSON.stringify(a.png)}), load(${JSON.stringify(b.png)})]);
            const px = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, im.width, im.height).data; };
            const p = px(x), q = px(y); let n = 0, top = Infinity, bottom = -1;
            for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) { n++; const row = Math.floor(i / 4 / x.width); top = Math.min(top, row); bottom = row; }
            return { n, top, bottom };
          })()`);
          verdict = d.n === 0 ? 'same (the files differ, no pixel does)' : `DIFFERENT: ${d.n} pixels, rows ${d.top} to ${d.bottom}`;
        }
      } finally { b.b.close(); }
      if (!verdict.startsWith('same')) {
        bad++;
        const base = file.replace(/\.html$/, '');
        await writeFile(path.join(out, `${base}-A.png`), Buffer.from(a.png, 'base64'));
        await writeFile(path.join(out, `${base}-B.png`), Buffer.from(b.png, 'base64'));
      }
      console.log(`  ${file.replace(/\.html$/, '').padEnd(16)} ${a.clip.width}x${a.clip.height}  ${verdict}`);
    }
    files.close();
    console.log(bad ? `${bad} page(s) differ: their pictures are in ${out}` : 'every page is the same');
    process.exitCode = bad ? 1 : 0;
  }
} finally {
  stopAll();
}
