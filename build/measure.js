// Release gate (spec section 5). Exit code 1 means: don't release.
//  1. Tranco top 100k: must produce 0 blocks.
//  2. Tranco ranks 100k–1M: blocks must stay at or below 0.05%; each one is listed for review.
//  3. Rules-only catch rate on listed phishing links (stand-in for "not yet listed"), reported only.
import { fetchTrancoTop, fetchText, SOURCES } from './sources.js';
import { parseUrlList } from './lists-lib.js';
import { registrableDomain } from '../extension/engine/domain.js';
import { urlEvidence } from '../extension/engine/evidence.js';
import { decide } from '../extension/engine/verdict.js';

export const MAX_FALSE_BLOCK_RATE = 0.0005;
const pct = (n, total) => `${((100 * n) / total).toFixed(2)}%`;

const top = await fetchTrancoTop(1_000_000);
const popular = new Set(top.slice(0, 100_000).map(registrableDomain).filter(Boolean));

function verdictFor(href, moment) {
  const reg = registrableDomain(new URL(href).hostname);
  const isPopular = popular.has(reg);
  return decide({ evidence: urlEvidence(href, { popular: isPopular }), popular: isPopular, moment });
}

const blocked = (domains) => domains.filter((d) => verdictFor(`https://${d}/`, 1).action === 'block');
const topBlocks = blocked(top.slice(0, 100_000));
const tail = top.slice(100_000);
const tailBlocks = blocked(tail);
const rate = tailBlocks.length / tail.length;

console.log(`Top 100k: ${topBlocks.length} blocks (must be 0)`);
console.log(`Ranks 100k–1M: ${tailBlocks.length} of ${tail.length} blocked (${pct(tailBlocks.length, tail.length)}, limit ${MAX_FALSE_BLOCK_RATE * 100}%)`);
for (const d of tailBlocks) {
  console.log(`  ${d}  ${verdictFor(`https://${d}/`, 1).evidence.map((e) => `${e.code}:${e.params.brand ?? ''}`).join(' ')}`);
}

const linksSource = SOURCES.find((s) => s.kind === 'urls');
const links = parseUrlList(await fetchText(linksSource.url)).slice(0, 20_000);
const onOpen = links.filter((u) => verdictFor(`http://${u}`, 1).action === 'block').length;
const atField = links.filter((u) => verdictFor(`http://${u}`, 2).action === 'block').length;
console.log(`Rules only, ${links.length} phishing links: ${pct(onOpen, links.length)} blocked on open; ${pct(atField, links.length)} by the time a sensitive field is used (URL signals only, so a lower bound).`);

if (topBlocks.length > 0 || rate > MAX_FALSE_BLOCK_RATE) {
  console.error('Release gate FAILED');
  process.exitCode = 1;
} else {
  console.log('Release gate passed');
}
