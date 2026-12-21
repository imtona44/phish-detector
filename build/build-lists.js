// Builds the published phishing lists. Run by .github/workflows/lists.yml every 3 hours.
// Usage: node build/build-lists.js --out site/lists [--previous https://…/lists/] [--allow-first-publish] [--save site/sources] [--accept-size-change]
// An unreachable source doesn't stop the others: its published entries are kept until it is back.
// Exits non-zero, writing nothing, if every source fails or a publish gate trips.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { SOURCES, fetchText, fetchTrancoTop } from './sources.js';
import { parseDomainList, parseUrlList, filterDomains, filterUrls, findUserHosts, checkGates, assembleRelease, downloadPrevious, sourcesFreshness, mergeEntries, GIVE_UP_AFTER_MS } from './lists-lib.js';
import { registrableDomain } from '../extension/engine/domain.js';
import { allOfficialDomains } from '../extension/engine/brands/index.js';
import { fingerprintAll, fingerprint, FingerprintSet, normalizeUrl, sha256Hex } from '../extension/engine/fingerprint.js';

const { values: args } = parseArgs({
  options: { out: { type: 'string' }, previous: { type: 'string' }, 'allow-first-publish': { type: 'boolean' }, save: { type: 'string' }, 'accept-size-change': { type: 'boolean' } },
});
if (!args.out) throw new Error('--out is required');

console.log('Downloading sources…');
// Two tries each, a minute apart. null = unreachable, or not a real list (an error page, a cut-off file).
const parse = (s, text) => (s.kind === 'domains' ? parseDomainList(text) : parseUrlList(text));
const texts = await Promise.all(SOURCES.map(async (s) => {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const text = await fetchText(s.url);
      const entries = parse(s, text).length;
      if (entries < 1000) throw new Error(`only ${entries} entries`);
      return text;
    } catch (e) {
      console.warn(`::warning::${s.name}, attempt ${attempt}: ${e.message}`);
      if (attempt === 1) await new Promise((r) => setTimeout(r, 60_000));
    }
  }
  return null;
}));
const missing = SOURCES.filter((_, i) => texts[i] === null);
if (missing.length === SOURCES.length) throw new Error('Every source is unreachable');
const previous = args.previous ? await downloadPrevious(args.previous, { allowFirstPublish: args['allow-first-publish'] }) : null;
if (missing.length && !previous) throw new Error(`No published list to fall back on for: ${missing.map((s) => s.name).join(', ')}`);
if (args.save) {
  await mkdir(args.save, { recursive: true });
  for (const [i, text] of texts.entries()) if (text !== null) await writeFile(path.join(args.save, `${i}.txt`), text);
}
const top = await fetchTrancoTop(1_000_000);
const popularRegs = [...new Set(top.slice(0, 100_000).map(registrableDomain).filter(Boolean))];
// A truncated ranking would shrink the popular-site safeguard and let list entries block real sites.
if (popularRegs.length < 90_000) throw new Error(`Tranco returned only ${popularRegs.length} registrable domains`);
const official = allOfficialDomains();

const popularSet = new Set(popularRegs);
const top1M = new Set(top);
const keptDomainSet = new Set();
const keptUrlSet = new Set();
const parsed = SOURCES.map((s, i) => (texts[i] === null ? [] : parse(s, texts[i])));
const userHosts = findUserHosts(SOURCES.flatMap((s, i) => (s.kind === 'domains' ? parsed[i] : [])), { popular: popularSet });
SOURCES.forEach((source, i) => {
  // Only an analyst-verified source may block a whole site that ranks in the top 1M.
  const filter = { popular: popularSet, official, known: source.verified ? new Set() : top1M, userHosts: source.verified ? 'any' : userHosts };
  const raw = parsed[i];
  const kept = source.kind === 'domains' ? filterDomains(raw, filter) : filterUrls(raw, filter);
  for (const entry of kept) (source.kind === 'domains' ? keptDomainSet : keptUrlSet).add(entry);
  console.log(`${source.name}: ${raw.length} raw → ${kept.length} kept`);
});
const keptDomains = [...keptDomainSet];
const keptUrls = [...keptUrlSet];
const listedReal = keptDomains.filter((d) => top1M.has(d));
console.log(`Domains: ${keptDomains.length}. URLs: ${keptUrls.length}. Top-1M sites on the list (analyst-verified): ${listedReal.length}: ${listedReal.join(' ')}`);

let domains = await fingerprintAll(keptDomains);
let urls = await fingerprintAll(keptUrls);
// While entries are kept, nothing can be removed, not even corrected mistakes. So not forever.
const missingSince = (s) => previous.manifest.sources.find((old) => old.url === s.url)?.missingSince;
const keepFor = missing.filter((s) => !missingSince(s) || Date.now() - Date.parse(missingSince(s)) < GIVE_UP_AFTER_MS);
if (keepFor.length) {
  const current = await previous.current();
  domains = mergeEntries(current.domains, domains);
  urls = mergeEntries(current.urls, urls);
  console.warn(`Kept the published entries, because these are unreachable: ${keepFor.map((s) => s.name).join(', ')}`);
}
const popular = await fingerprintAll(popularRegs);

const probeNames = [...new Set([...top.slice(0, 1000).map(registrableDomain).filter(Boolean), ...official])];
const probes = await Promise.all(probeNames.map(async (domain) => ({ domain, fp: await fingerprint(domain) })));
// Their homepages must not be on the URL list either (a path-less URL entry blocks the homepage).
const urlProbes = await Promise.all(probeNames.map(async (domain) => {
  const url = normalizeUrl(`https://${domain}/`);
  return { url, fp: await fingerprint(url) };
}));
const failures = checkGates({
  previous: previous?.manifest ?? null,
  counts: { domains: domains.length, urls: urls.length },
  domainSet: new FingerprintSet(domains),
  probes,
  urlSet: new FingerprintSet(urls),
  urlProbes,
  acceptSizeChange: args['accept-size-change'],
  listedRealSites: listedReal.length,
});
if (failures.length) {
  console.error(`Publish gates failed, keeping the previous list:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}

const now = new Date();
const encoder = new TextEncoder();
const hashed = await Promise.all(SOURCES.map(async ({ name, url, license }, i) =>
  ({ name, url, license, sha256: texts[i] === null ? undefined : await sha256Hex(encoder.encode(texts[i])) })));
const { sources, sourcesUpdated, stale, staleSources } = sourcesFreshness({ now, sources: hashed, previous: previous?.manifest ?? null });
// One stale source: publish the others, and say so (check-sources.js then fails the workflow run).
if (staleSources.length) console.warn(`Not updated for a week: ${staleSources.join(', ')}`);
if (stale) {
  console.error(`No source has changed since ${sourcesUpdated}: keeping the previous list.`);
  process.exit(1);
}
const { manifest, files } = await assembleRelease({ now, domains, urls, popular, previous, sources, sourcesUpdated });

await mkdir(args.out, { recursive: true });
for (const f of files) await writeFile(path.join(args.out, f.meta.file), f.bytes);
await writeFile(path.join(args.out, 'manifest.json'), JSON.stringify(manifest, null, 2));

const deltaBytes = manifest.delta ? Object.values(manifest.delta.files).reduce((s, m) => s + m.count * 8, 0) : 0;
console.log(`Published ${manifest.version}: base ${manifest.base.id}, ${manifest.delta ? `delta ${(deltaBytes / 1e6).toFixed(2)} MB` : 'new base'}.`);
if (deltaBytes > 2e6) console.warn('Delta is over the 2 MB target; it will shrink after the next weekly base.');
