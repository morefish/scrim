// Runs Lighthouse on the built home page. Phase 7's done-when: performance 90 or more.
// Run from the project root, after "npm run build":
//   node --env-file-if-exists=.env.local scripts/lighthouse.mjs [output-folder]
// It starts the site on port 3210, runs Lighthouse twice (a slowed phone, which is Lighthouse's own default, and a
// desktop), prints the scores, saves both reports as HTML, and stops the site. It exits 1 if either score is under 90,
// or if the page was scored without its data.
// Lighthouse is not installed in the project: "npx" fetches the one version named below into npm's own cache. It drives
// the Chrome installed on this machine, in a throwaway profile with extensions and sync off, and it is told not to send
// error reports anywhere. It is started without the PandaScore token: only the site needs that.
// Not handled: if Lighthouse hangs past five minutes, the wait ends but its browser may stay open. Close it by hand.

import { spawn, spawnSync } from 'node:child_process';
import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';

const VERSION = '13.7.0';
const OUT = path.resolve(process.argv[2] ?? 'docs/evidence');
const SITE = 'http://127.0.0.1:3210/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// The folder name goes into a command line. Characters a shell would act on are refused rather than escaped.
if (/["'%$`&|^<>;!]/.test(OUT)) {
  console.log(`LIGHTHOUSE FAILED: the output folder has a character a command line would trip on: ${OUT}`);
  process.exit(1);
}

await mkdir(OUT, { recursive: true });
const serverLog = [];
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', '3210'], { stdio: ['ignore', 'pipe', 'pipe'] });
for (const s of [server.stdout, server.stderr]) s.on('data', (b) => serverLog.push(...String(b).split(/\r?\n/).filter(Boolean)));
// What Lighthouse is started with: everything this script has, minus anything named like a secret.
const noSecrets = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/token|secret|password|api_?key/i.test(name)));

let bad = false;
try {
  for (let i = 0; i < 60 && !serverLog.some((l) => l.includes('Ready')); i++) await wait(250);
  if (serverLog.some((l) => l.includes('EADDRINUSE'))) throw new Error('port 3210 is in use: another copy of the site is running');
  if (!serverLog.some((l) => l.includes('Ready'))) throw new Error('the site did not start. Run "npm run build" first.');

  for (const [name, what, preset] of [['mobile', 'a slowed phone (Lighthouse\'s default)', ''], ['desktop', 'a desktop', ' --preset=desktop']]) {
    const base = path.join(OUT, `lighthouse-${name}`);
    // An old report must not be mistaken for this run's.
    await rm(`${base}.report.json`, { force: true });
    await rm(`${base}.report.html`, { force: true });
    const command = `npx --yes lighthouse@${VERSION} ${SITE} --only-categories=performance --output=json --output=html "--output-path=${base}" "--chrome-flags=--headless=new" --no-enable-error-reporting --quiet${preset}`;
    const run = spawnSync(command, { shell: true, encoding: 'utf8', timeout: 300_000, env: noSecrets });
    // On Windows Lighthouse can fail to delete its throwaway browser profile after the report is written. The report decides.
    const report = await readFile(`${base}.report.json`, 'utf8').catch(() => null);
    if (!report) throw new Error(`Lighthouse wrote no report for ${name} (exit ${run.status}): ${(run.stderr || run.stdout || String(run.error ?? '')).trim().split(/\r?\n/).slice(-6).join(' | ')}`);
    const r = JSON.parse(report);
    await rm(`${base}.report.json`);
    const score = Math.round((r.categories.performance.score ?? 0) * 100);
    const shown = (id) => r.audits[id]?.displayValue ?? '?';
    console.log(`=== Lighthouse ${r.lighthouseVersion}, ${what} ===`);
    console.log(`  performance: ${score} of 100 (the bar is 90)`);
    console.log(`  first thing drawn ${shown('first-contentful-paint')} | biggest thing drawn ${shown('largest-contentful-paint')} | time too busy to respond ${shown('total-blocking-time')} | movement while loading ${shown('cumulative-layout-shift')} | speed index ${shown('speed-index')}`);
    for (const w of r.runWarnings ?? []) console.log(`  Lighthouse warns: ${w}`);
    console.log(`  report: ${path.relative(process.cwd(), `${base}.report.html`)}`);
    if (score < 90) bad = true;
  }
} catch (e) {
  bad = true;
  console.log(`LIGHTHOUSE FAILED: ${e.message}`);
} finally {
  server.kill();
  await wait(600);
}

// A page that could not get its data is short and quick, and would score well for the wrong reason.
const calls = serverLog.filter((l) => l.includes('[pandascore] GET'));
const failed = calls.filter((l) => !l.includes('-> 200'));
console.log(`=== PandaScore calls made by the server ===\n  ${calls.length} calls, ${failed.length} failed | ${calls.at(-1)?.split('|')[1]?.trim() ?? ''}`);
if (!calls.length || failed.length) {
  bad = true;
  console.log('  THE PAGE WAS SCORED WITHOUT ALL ITS DATA: the scores above do not count.');
}
console.log(`=== Result ===\n  ${bad ? 'FAILED' : 'passed: 90 or more on both'}`);
process.exit(bad ? 1 : 0);
