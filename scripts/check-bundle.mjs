// Checks that the PandaScore key, and Cito's key when it is set (since 2026-12-11), cannot reach the browser.
// Run from the project root, after "npm run build":
//   node --env-file-if-exists=.env.local scripts/check-bundle.mjs
// It searches the build output for each key's value and for its name. The keys themselves are never printed.

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const TOKEN = process.env.PANDASCORE_TOKEN;
const CITO = process.env.CITO_API_KEY;
if (!TOKEN) {
  console.error('No PANDASCORE_TOKEN found, so there is nothing to search for. Put it in .env.local and rerun.');
  process.exit(1);
}

async function files(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await files(p)));
    else out.push(p);
  }
  return out;
}

async function count(dir, needles) {
  const hits = Object.fromEntries(needles.map(([label]) => [label, 0]));
  const list = await files(dir);
  for (const f of list) {
    const text = await readFile(f, 'latin1');
    for (const [label, needle] of needles) if (text.includes(needle)) hits[label]++;
  }
  return { files: list.length, hits };
}

// What the browser downloads.
const citoNeedles = CITO ? [['Cito key value', CITO], ['Cito key name', 'CITO_API_KEY'], ['Cito address', 'api.citoapi.com']] : [];
const client = await count('.next/static', [['key value', TOKEN], ['key name', 'PANDASCORE_TOKEN'], ['API address', 'api.pandascore.co'], ...citoNeedles]);
// Everything the build wrote, including server code and caches.
const whole = await count('.next', [['key value', TOKEN], ...(CITO ? [['Cito key value', CITO]] : [])]);

console.log(`Browser files (.next/static): ${client.files} files searched`);
for (const [label, n] of Object.entries(client.hits)) console.log(`  files containing the ${label}: ${n}`);
console.log(`Whole build (.next): ${whole.files} files searched`);
for (const [label, n] of Object.entries(whole.hits)) console.log(`  files containing the ${label}: ${n}`);
if (!CITO) console.log('  (no CITO_API_KEY set, so Cito\'s key was not searched for)');

const ok = client.files > 0 && Object.values(client.hits).every((n) => n === 0) && Object.values(whole.hits).every((n) => n === 0);
console.log(ok ? `PASS: ${CITO ? 'neither key is' : 'the key is not'} in the build output.` : 'FAIL: see the counts above.');
process.exit(ok ? 0 : 1);
