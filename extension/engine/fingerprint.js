// Compact list storage: every domain or URL becomes an 8-byte fingerprint (first 8 bytes of
// SHA-256). Sorted BigUint64Arrays give instant binary search; a false match is ~entries/2^64.
// Works the same in Node 22 and in the extension (both have crypto.subtle).

export const normalizeDomain = (d) => d.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');

export const hasScheme = (s) => /^[a-z][a-z0-9+.-]*:\/\//i.test(s);

export function normalizeUrl(href) {
  const u = new URL(hasScheme(href) ? href : `http://${href}`);
  const host = normalizeDomain(u.hostname);
  const port = u.port && u.port !== '80' && u.port !== '443' ? `:${u.port}` : '';
  const path = u.pathname.replace(/\/+$/, '');
  return `${host}${port}${path}${u.search}`;
}

const encoder = new TextEncoder();

export async function fingerprint(text) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(text));
  return new DataView(digest).getBigUint64(0, false);
}

export async function fingerprintAll(texts) {
  const out = new BigUint64Array(texts.length);
  const CHUNK = 10000;
  for (let i = 0; i < texts.length; i += CHUNK) {
    const part = await Promise.all(texts.slice(i, i + CHUNK).map(fingerprint));
    out.set(part, i);
  }
  return sortedUnique(out);
}

export function sortedUnique(values) {
  const a = BigUint64Array.from(values).sort();
  let n = 0;
  for (let i = 0; i < a.length; i++) if (i === 0 || a[i] !== a[i - 1]) a[n++] = a[i];
  return a.slice(0, n);
}

export class FingerprintSet {
  constructor(sorted = new BigUint64Array(0)) {
    this.values = sorted;
  }

  get size() {
    return this.values.length;
  }

  has(fp) {
    let lo = 0;
    let hi = this.values.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const v = this.values[mid];
      if (v === fp) return true;
      if (v < fp) lo = mid + 1;
      else hi = mid - 1;
    }
    return false;
  }
}

export function diff(base, current) {
  const inBase = new FingerprintSet(base);
  const inCurrent = new FingerprintSet(current);
  return { added: current.filter((fp) => !inBase.has(fp)), removed: base.filter((fp) => !inCurrent.has(fp)) };
}

export function applyDelta(base, added, removed) {
  const gone = new FingerprintSet(removed);
  const kept = base.filter((fp) => !gone.has(fp));
  const out = new BigUint64Array(kept.length + added.length);
  out.set(kept);
  out.set(added, kept.length);
  return sortedUnique(out);
}

export const toBuffer = (values) => values.buffer.slice(values.byteOffset, values.byteOffset + values.byteLength);

export function fromBuffer(bytes) {
  const view = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const copy = new ArrayBuffer(view.byteLength);
  new Uint8Array(copy).set(view);
  return new BigUint64Array(copy);
}

export async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
