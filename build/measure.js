// Release gate (spec section 5). Exit code 1 means: don't release.
//  1. Tranco top 100k: must produce 0 blocks.
//  2. Tranco ranks 100k–1M, on open (moment 1): blocks must stay at or below 0.05%; each one is listed for review.
//  3. Tranco ranks 100k–1M, at a sensitive field (moment 2, URL signals only): at or below 0.10%; listed by check.
//  4. Rules-only catch rate on listed phishing links (stand-in for "not yet listed"), reported only.
import { fetchTrancoTop, sourceText, SOURCES } from './sources.js';
import { parseUrlList } from './lists-lib.js';
import { registrableDomain } from '../extension/engine/domain.js';
import { urlEvidence } from '../extension/engine/evidence.js';
import { decide } from '../extension/engine/verdict.js';

export const MAX_FALSE_BLOCK_RATE = 0.0005;
export const MAX_FIELD_FALSE_BLOCK_RATE = 0.001;
const pct = (n, total) => `${((100 * n) / total).toFixed(2)}%`;

const top = await fetchTrancoTop(1_000_000);
const popular = new Set(top.slice(0, 100_000).map(registrableDomain).filter(Boolean));

function verdictFor(href, moment) {
  const reg = registrableDomain(new URL(href).hostname);
  const isPopular = popular.has(reg);
  return decide({ evidence: urlEvidence(href, { popular: isPopular }), popular: isPopular, moment });
}

const blocked = (domains, moment) => domains
  .map((d) => ({ d, verdict: verdictFor(`https://${d}/`, moment) }))
  .filter(({ verdict }) => verdict.action === 'block');
const topBlocks = blocked(top.slice(0, 100_000), 1);
const tail = top.slice(100_000);
// Amazon's DNS name servers (awsdns-us-gov-01.com) rank by DNS traffic but have no pages: nobody can
// type a password there, so the field measurement leaves them out.
const pages = tail.filter((d) => !d.startsWith('awsdns-'));
const tailBlocks = blocked(tail, 1);
const rate = tailBlocks.length / tail.length;

console.log(`Top 100k: ${topBlocks.length} blocks (must be 0)`);
console.log(`Ranks 100k–1M, on open: ${tailBlocks.length} of ${tail.length} blocked (${pct(tailBlocks.length, tail.length)}, limit ${MAX_FALSE_BLOCK_RATE * 100}%)`);
for (const { d, verdict } of tailBlocks) {
  console.log(`  ${d}  ${verdict.evidence.map((e) => `${e.code}:${e.params.brand ?? ''}`).join(' ')}`);
}

const fieldBlocks = blocked(pages, 2);
const fieldRate = fieldBlocks.length / pages.length;
console.log(`Ranks 100k–1M, at a sensitive field (URL signals only): ${fieldBlocks.length} of ${pages.length} blocked (${pct(fieldBlocks.length, pages.length)}, limit ${MAX_FIELD_FALSE_BLOCK_RATE * 100}%)`);
const byCode = new Map();
for (const { d, verdict } of fieldBlocks) {
  for (const code of new Set(verdict.evidence.map((e) => e.code))) byCode.set(code, [...(byCode.get(code) ?? []), d]);
}
for (const [code, domains] of [...byCode].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`  ${code} (${domains.length}): ${domains.join(' ')}`);
}

const linksSource = SOURCES.find((s) => s.kind === 'urls');
const allLinks = parseUrlList(await sourceText(linksSource));
// Evenly spread: the file is sorted, and its first 20,000 lines are mostly bare IP addresses.
const links = allLinks.filter((_, i) => i % Math.max(1, Math.floor(allLinks.length / 20_000)) === 0);
const onOpen = links.filter((u) => verdictFor(`http://${u}`, 1).action === 'block').length;
const atField = links.filter((u) => verdictFor(`http://${u}`, 2).action === 'block').length;
console.log(`Rules only, ${links.length} phishing links: ${pct(onOpen, links.length)} blocked on open; ${pct(atField, links.length)} by the time a sensitive field is used (URL signals only, so a lower bound).`);

if (topBlocks.length > 0 || rate > MAX_FALSE_BLOCK_RATE || fieldRate > MAX_FIELD_FALSE_BLOCK_RATE) {
  console.error('Release gate FAILED');
  process.exitCode = 1;
} else {
  console.log('Release gate passed');
}
