// Builds the published phishing lists. Run by .github/workflows/lists.yml every 3 hours.
// Usage: node build/build-lists.js --out site/lists [--previous https://…/lists/]
// Exits non-zero, writing nothing, if a source fails or a publish gate trips.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { SOURCES, fetchText, fetchTrancoTop } from './sources.js';
import { parseDomainList, parseUrlList, filterDomains, filterUrls, checkGates, assembleRelease, downloadPrevious } from './lists-lib.js';
import { registrableDomain } from '../extension/engine/domain.js';
import { allOfficialDomains } from '../extension/engine/brands/index.js';
import { fingerprintAll, fingerprint, FingerprintSet, normalizeUrl } from '../extension/engine/fingerprint.js';

const { values: args } = parseArgs({ options: { out: { type: 'string' }, previous: { type: 'string' } } });
if (!args.out) throw new Error('--out is required');

const enabled = SOURCES.filter((s) => s.enabled);
console.log('Downloading sources…');
const texts = await Promise.all(enabled.map((s) => fetchText(s.url)));
const top = await fetchTrancoTop(100_000);
const popularRegs = [...new Set(top.map(registrableDomain).filter(Boolean))];
const official = allOfficialDomains();

const rawDomains = enabled.flatMap((s, i) => (s.kind === 'domains' ? parseDomainList(texts[i]) : []));
const rawUrls = enabled.flatMap((s, i) => (s.kind === 'urls' ? parseUrlList(texts[i]) : []));
const keptDomains = filterDomains([...new Set(rawDomains)], { popular: new Set(popularRegs), official });
const keptUrls = filterUrls([...new Set(rawUrls)], { popular: new Set(popularRegs), official });
console.log(`Domains: ${rawDomains.length} raw → ${keptDomains.length} kept. URLs: ${rawUrls.length} raw → ${keptUrls.length} kept.`);

const domains = await fingerprintAll(keptDomains);
const urls = await fingerprintAll(keptUrls);
const popular = await fingerprintAll(popularRegs);

const previous = args.previous ? await downloadPrevious(args.previous) : null;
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
});
if (failures.length) {
  console.error(`Publish gates failed, keeping the previous list:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}

const sources = enabled.map(({ name, url, license }) => ({ name, url, license }));
const { manifest, files } = await assembleRelease({ now: new Date(), domains, urls, popular, previous, sources });

await mkdir(args.out, { recursive: true });
for (const f of files) await writeFile(path.join(args.out, f.meta.file), f.bytes);
await writeFile(path.join(args.out, 'manifest.json'), JSON.stringify(manifest, null, 2));

const deltaBytes = manifest.delta ? Object.values(manifest.delta.files).reduce((s, m) => s + m.count * 8, 0) : 0;
console.log(`Published ${manifest.version}: base ${manifest.base.id}, ${manifest.delta ? `delta ${(deltaBytes / 1e6).toFixed(2)} MB` : 'new base'}.`);
if (deltaBytes > 2e6) console.warn('Delta is over the 2 MB target; it will shrink after the next weekly base.');
