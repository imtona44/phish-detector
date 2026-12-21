// Last step of the lists workflow: fails the run if any source has stopped updating, so the
// maintainer gets GitHub's failure email. The list itself is already published by then.
// Usage: node build/check-sources.js site/lists/manifest.json
import { readFile } from 'node:fs/promises';
import { STALE_AFTER_MS } from './lists-lib.js';

const { sources } = JSON.parse(await readFile(process.argv[2], 'utf8'));
const stale = sources.filter((s) => Date.now() - Date.parse(s.updated) > STALE_AFTER_MS);
for (const s of stale) console.error(`::error::${s.name} has not changed since ${s.updated}: ${s.url}`);
if (stale.length) process.exitCode = 1;
else console.log('All sources are fresh.');
