// Regenerates extension/data/popular.bin: the top-100k safeguard bundled for first runs,
// before the first list download. Run before each release: npm run update:popular
import { mkdir, writeFile } from 'node:fs/promises';
import { fetchTrancoTop } from './sources.js';
import { registrableDomain } from '../extension/engine/domain.js';
import { fingerprintAll, toBuffer } from '../extension/engine/fingerprint.js';

const regs = [...new Set((await fetchTrancoTop(100_000)).map(registrableDomain).filter(Boolean))];
const values = await fingerprintAll(regs);
await mkdir(new URL('../extension/data/', import.meta.url), { recursive: true });
await writeFile(new URL('../extension/data/popular.bin', import.meta.url), new Uint8Array(toBuffer(values)));
console.log(`Wrote ${values.length} popular domains.`);
