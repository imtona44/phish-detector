// Holds the phishing lists in memory, keeps them updated, and answers lookups.
// Nothing about visited pages ever leaves the device: lookups are local.
import { FingerprintSet, fingerprint, normalizeDomain, normalizeUrl, fromBuffer, sha256Hex, applyDelta } from '../engine/fingerprint.js';
import { hostLevels, registrableDomain } from '../engine/domain.js';
import { idbGet, idbPut } from './idb.js';
import { LIST_BASE_URL } from '../config.js';

// Two IndexedDB keys: the merged sets every check needs ('lists', read on each service-worker
// start), and the delta bases only an update needs ('lists-base'), so a cold start reads half as much.
const HOT = 'lists';
const BASES = 'lists-base';

let state = { record: null, domains: new FingerprintSet(), urls: new FingerprintSet(), popular: new FingerprintSet() };

export function planUpdate(stored, manifest) {
  if (stored?.version === manifest.version) return null;
  return { needBase: !stored || stored.baseId !== manifest.base.id };
}

export async function verify(bytes, meta) {
  if (bytes.byteLength !== meta.count * 8) throw new Error(`${meta.file}: size ${bytes.byteLength}, expected ${meta.count * 8}`);
  if ((await sha256Hex(bytes)) !== meta.sha256) throw new Error(`${meta.file}: checksum mismatch`);
}

function useRecord(record) {
  state = {
    record,
    domains: new FingerprintSet(record.domains),
    urls: new FingerprintSet(record.urls),
    popular: new FingerprintSet(record.popular),
  };
}

export async function init() {
  let record = null;
  try {
    record = await idbGet(HOT);
  } catch (e) {
    console.warn('Reading the stored list failed; starting with the bundled popular list', e);
  }
  if (record?.domains) {
    useRecord(record);
    return;
  }
  // First run (or unreadable storage): no list yet, but the top-100k safeguard must work from the first page.
  try {
    const res = await fetch(chrome.runtime.getURL('data/popular.bin'));
    state.popular = new FingerprintSet(fromBuffer(await res.arrayBuffer()));
  } catch (e) {
    console.warn('Bundled popular list missing', e);
  }
}

async function baseUrl() {
  const { listBaseUrl } = await chrome.storage.local.get('listBaseUrl');
  return listBaseUrl ?? LIST_BASE_URL;
}

async function fetchOk(url) {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

// Downloads and verifies everything first; the old list stays in use if anything fails.
export async function update() {
  const base = await baseUrl();
  const manifest = await (await fetchOk(`${base}manifest.json`)).json();
  const stored = state.record;
  const plan = planUpdate(stored, manifest);
  if (!plan) return false;
  let bases = null;
  if (!plan.needBase) {
    bases = await idbGet(BASES).catch(() => null);
    if (bases?.baseId !== manifest.base.id) plan.needBase = true; // bases missing or out of step
  }

  const get = async (meta) => {
    const bytes = new Uint8Array(await (await fetchOk(base + meta.file)).arrayBuffer());
    await verify(bytes, meta);
    return fromBuffer(bytes);
  };
  const domainsBase = plan.needBase ? await get(manifest.base.files.domains) : bases.domainsBase;
  const urlsBase = plan.needBase ? await get(manifest.base.files.urls) : bases.urlsBase;
  let domains = domainsBase;
  let urls = urlsBase;
  if (manifest.delta) {
    const f = manifest.delta.files;
    domains = applyDelta(domainsBase, await get(f.domainsAdded), await get(f.domainsRemoved));
    urls = applyDelta(urlsBase, await get(f.urlsAdded), await get(f.urlsRemoved));
  }
  const popular = stored?.popularSha === manifest.popular.sha256 ? stored.popular : await get(manifest.popular);

  const record = {
    version: manifest.version,
    created: manifest.created,
    sourcesUpdated: manifest.sourcesUpdated ?? manifest.created,
    baseId: manifest.base.id,
    popularSha: manifest.popular.sha256,
    domains, urls, popular,
    counts: manifest.counts,
  };
  useRecord(record); // protects from now on, even if saving fails
  try {
    // Bases first: the hot record's baseId then never points at bases that weren't written.
    if (plan.needBase) await idbPut(BASES, { baseId: manifest.base.id, domainsBase, urlsBase });
    await idbPut(HOT, record);
  } catch (e) {
    console.warn('The new list is in use but could not be saved; it will be downloaded again', e);
  }
  return true;
}

// 'url' = this exact page is listed, 'domain' = a host level is listed, null = not listed.
export async function isListed(href) {
  if (state.urls.has(await fingerprint(normalizeUrl(href)))) return 'url';
  for (const level of hostLevels(new URL(href).hostname)) {
    if (state.domains.has(await fingerprint(normalizeDomain(level)))) return 'domain';
  }
  return null;
}

export async function isPopular(host) {
  const reg = registrableDomain(host);
  return reg ? state.popular.has(await fingerprint(reg)) : false;
}

export function status() {
  const r = state.record;
  // "Updated" = when the sources last changed, not when the build last ran (a stuck source shows its age).
  return r ? { updated: r.sourcesUpdated ?? r.created, count: r.counts.domains + r.counts.urls } : null;
}
