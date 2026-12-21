// Pure building blocks of the list build. build-lists.js wires them to the network.
import { registrableDomain, hostLevels } from '../extension/engine/domain.js';
import { normalizeDomain, normalizeUrl, hasScheme, diff, applyDelta, sortedUnique, toBuffer, fromBuffer, sha256Hex } from '../extension/engine/fingerprint.js';

export const REBASE_AFTER_MS = 7 * 24 * 3600 * 1000; // new base at least weekly
export const REBASE_DELTA_RATIO = 0.25; // ...or when changes exceed 25% of the base
export const GIVE_UP_AFTER_MS = 14 * 24 * 3600 * 1000; // an unreachable source's old entries are kept this long
export const STALE_AFTER_MS = 7 * 24 * 3600 * 1000; // no source content change for a week: the build fails

const HOSTNAME = /^(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z0-9-]{2,63}$/;

export function parseDomainList(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim().toLowerCase();
    if (!line || line.startsWith('#')) continue;
    const domain = normalizeDomain(line.split(/\s/)[0]);
    if (HOSTNAME.test(domain)) out.push(domain);
  }
  return out;
}

export function parseUrlList(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    let url;
    try {
      url = new URL(hasScheme(line) ? line : `http://${line}`);
    } catch {
      continue;
    }
    if (url.protocol === 'http:' || url.protocol === 'https:') out.push(normalizeUrl(url.href));
  }
  return out;
}

// A host whose whole site must never be blocked by a list entry: popular or official.
function protectedHost(host, popular, officialSet) {
  const reg = registrableDomain(host);
  if (!reg || popular.has(reg)) return true;
  return hostLevels(host).some((level) => officialSet.has(level));
}

const OWN_SERVICE = /^(www|api|app|apps|go|m|my|web|mail|login|account|accounts|auth|sso|cdn|static|assets|img|images|help|support|docs|blog|status|link|links|click|track|email)\d*$/;

// Domain entries for popular or official sites are dropped (they'd block a whole real site).
// Full-URL entries are kept elsewhere, so one listed page on a popular host still blocks.
// known: domains that may not be blocked as a whole either (the top 1M, for unverified sources).
// userHosts: popular domains whose subdomains belong to their customers (see findUserHosts):
// a reported customer page there is kept, the host itself is not. 'any' trusts the source on that.
export function filterDomains(domains, { popular, official, known = new Set(), userHosts = new Set() }) {
  const officialSet = new Set(official);
  return domains.filter((d) => {
    if (known.has(d)) return false;
    if (!protectedHost(d, popular, officialSet)) return true;
    const reg = registrableDomain(d);
    if (!reg || d === reg || hostLevels(d).some((level) => officialSet.has(level))) return false;
    // go.onelink.me and api.elasticemail.com are the host's own services, not a customer's page.
    if (OWN_SERVICE.test(d.slice(0, -(reg.length + 1)))) return false;
    return userHosts === 'any' || userHosts.has(reg);
  });
}

// Popular domains with many different reported subdomains (squarespace.com, readme.io) are hosts whose
// subdomains belong to customers. One or two reports (academy.example.com) are more likely mistakes.
export function findUserHosts(domains, { popular, min = 20 }) {
  const count = new Map();
  for (const d of new Set(domains)) {
    const reg = registrableDomain(d);
    if (reg && reg !== d && popular.has(reg)) count.set(reg, (count.get(reg) ?? 0) + 1);
  }
  return new Set([...count].filter(([, n]) => n >= min).map(([reg]) => reg));
}

// A URL entry without a path or query (amazon.com) is a homepage: on a popular or official
// site it would block the real site, so it is dropped. Entries with a real path are kept.
export function filterUrls(urls, { popular, official, known = new Set(), userHosts = new Set() }) {
  const officialSet = new Set(official);
  return urls.filter((u) => {
    if (u.includes('/') || u.includes('?')) return true;
    const host = u.replace(/:\d+$/, '');
    return filterDomains([host], { popular, official: officialSet, known, userHosts }).length === 1;
  });
}

export function checkGates({ previous, counts, domainSet, probes, acceptSizeChange = false, urlSet, urlProbes = [], listedRealSites = 0, maxListedRealSites = 500 }) {
  const failures = [];
  if (previous && !acceptSizeChange) {
    for (const key of ['domains', 'urls']) {
      const before = previous.counts[key];
      const now = counts[key];
      if (before > 0 && (now < before * 0.5 || now > before * 3)) {
        failures.push(`${key}: ${before} → ${now} entries (outside 50%–300% of the previous build)`);
      }
    }
  }
  for (const { domain, fp } of probes) if (domainSet.has(fp)) failures.push(`${domain} would be blocked`);
  for (const { url, fp } of urlProbes) if (urlSet.has(fp)) failures.push(`${url} would be blocked (URL list)`);
  if (listedRealSites > maxListedRealSites) failures.push(`${listedRealSites} top-1M sites would be blocked (limit ${maxListedRealSites})`);
  return failures;
}

// Each source's `updated` = when its content last changed (by SHA-256), carried forward from the
// previous manifest while it doesn't. A source that keeps serving the same text for a week is stale
// (this happened: a GitHub copy of Phishing.Database sat frozen for a year while looking fine).
// sourcesUpdated = the newest of them. stale = no source changed: there is nothing worth publishing.
export function sourcesFreshness({ now, sources, previous }) {
  const before = new Map((previous?.sources ?? []).map((src) => [src.url, src]));
  const dated = sources.map((src) => {
    const old = before.get(src.url);
    const unchanged = old && src.sha256 && old.sha256 === src.sha256;
    // Unreachable this time (no checksum): keep what the previous build knew about it.
    if (!src.sha256) return { ...src, sha256: old?.sha256, missingSince: old?.missingSince ?? now.toISOString(), updated: old?.updated ?? previous?.sourcesUpdated ?? previous?.created ?? now.toISOString() };
    return { ...src, updated: unchanged ? old.updated ?? previous.sourcesUpdated ?? previous.created : now.toISOString() };
  });
  const sourcesUpdated = dated.map((src) => src.updated).sort().at(-1);
  const old = (iso) => now - Date.parse(iso) > STALE_AFTER_MS;
  return { sources: dated, sourcesUpdated, stale: old(sourcesUpdated), staleSources: dated.filter((src) => old(src.updated)).map((src) => src.name) };
}

export const fileId = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

export async function packFile(file, values) {
  const bytes = new Uint8Array(toBuffer(values));
  return { meta: { file, sha256: await sha256Hex(bytes), count: values.length }, bytes };
}

export async function assembleRelease({ now, domains, urls, popular, previous, sources, sourcesUpdated = now.toISOString() }) {
  const id = fileId(now);
  const files = [];
  const add = async (file, values) => {
    const packed = await packFile(file, values);
    files.push(packed);
    return packed.meta;
  };

  let base = null;
  let delta = null;
  if (previous && now - Date.parse(previous.manifest.base.created) < REBASE_AFTER_MS) {
    const d = diff(previous.domainsBase, domains);
    const u = diff(previous.urlsBase, urls);
    const changed = d.added.length + d.removed.length + u.added.length + u.removed.length;
    const baseSize = previous.domainsBase.length + previous.urlsBase.length;
    if (changed <= baseSize * REBASE_DELTA_RATIO) {
      base = previous.manifest.base;
      files.push(...previous.baseFiles); // the Pages deploy replaces the whole site, so re-publish the base
      delta = {
        files: {
          domainsAdded: await add(`domains-added-${id}.bin`, d.added),
          domainsRemoved: await add(`domains-removed-${id}.bin`, d.removed),
          urlsAdded: await add(`urls-added-${id}.bin`, u.added),
          urlsRemoved: await add(`urls-removed-${id}.bin`, u.removed),
        },
      };
    }
  }
  if (!base) {
    base = {
      id,
      created: now.toISOString(),
      files: { domains: await add(`domains-base-${id}.bin`, domains), urls: await add(`urls-base-${id}.bin`, urls) },
    };
  }

  const manifest = {
    schema: 1,
    version: id,
    created: now.toISOString(),
    sourcesUpdated,
    counts: { domains: domains.length, urls: urls.length, popular: popular.length },
    base,
    delta,
    popular: await add(`popular-${id}.bin`, popular),
    sources,
  };
  return { manifest, files };
}

// The currently published release. A missing one (404) is only accepted for the very first publish:
// otherwise a Pages outage would silently skip every gate that compares against the previous build.
export async function downloadPrevious(baseUrl, { allowFirstPublish = false } = {}) {
  const res = await fetch(`${baseUrl}manifest.json`, { cache: 'no-store' });
  if (res.status === 404) {
    if (allowFirstPublish) return null;
    throw new Error('previous manifest: HTTP 404 (pass --allow-first-publish only for the first publish)');
  }
  if (!res.ok) throw new Error(`previous manifest: HTTP ${res.status}`);
  const manifest = await res.json();
  const get = async (meta) => {
    const r = await fetch(baseUrl + meta.file);
    if (!r.ok) throw new Error(`${meta.file}: HTTP ${r.status}`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    if ((await sha256Hex(bytes)) !== meta.sha256) throw new Error(`${meta.file}: checksum mismatch`);
    return { meta, bytes };
  };
  const domainsFile = await get(manifest.base.files.domains);
  const urlsFile = await get(manifest.base.files.urls);
  const domainsBase = fromBuffer(domainsFile.bytes);
  const urlsBase = fromBuffer(urlsFile.bytes);
  // current(): what users have now, i.e. the base with the published changes applied.
  const current = async () => {
    if (!manifest.delta) return { domains: domainsBase, urls: urlsBase };
    const [da, dr, ua, ur] = await Promise.all(['domainsAdded', 'domainsRemoved', 'urlsAdded', 'urlsRemoved']
      .map(async (k) => fromBuffer((await get(manifest.delta.files[k])).bytes)));
    return { domains: applyDelta(domainsBase, da, dr), urls: applyDelta(urlsBase, ua, ur) };
  };
  return { manifest, domainsBase, urlsBase, baseFiles: [domainsFile, urlsFile], current };
}

// A source was unreachable: keep every published entry (some came from it) and add the new ones.
export const mergeEntries = (a, b) => sortedUnique([...a, ...b]);
