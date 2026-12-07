// Checks that the PandaScore key cannot reach the browser.
// Run from the project root, after "npm run build":
//   node --env-file-if-exists=.env.local scripts/check-bundle.mjs
// It searches the build output for the key's value and for its name. The key itself is never printed.

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const TOKEN = process.env.PANDASCORE_TOKEN;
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
const client = await count('.next/static', [['key value', TOKEN], ['key name', 'PANDASCORE_TOKEN'], ['API address', 'api.pandascore.co']]);
// Everything the build wrote, including server code and caches.
const whole = await count('.next', [['key value', TOKEN]]);

console.log(`Browser files (.next/static): ${client.files} files searched`);
for (const [label, n] of Object.entries(client.hits)) console.log(`  files containing the ${label}: ${n}`);
console.log(`Whole build (.next): ${whole.files} files searched`);
console.log(`  files containing the key value: ${whole.hits['key value']}`);

const ok = client.files > 0 && Object.values(client.hits).every((n) => n === 0) && whole.hits['key value'] === 0;
console.log(ok ? 'PASS: the key is not in the build output.' : 'FAIL: see the counts above.');
process.exit(ok ? 0 : 1);
