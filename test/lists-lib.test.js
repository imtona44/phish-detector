import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDomainList, parseUrlList, filterDomains, filterUrls, checkGates, assembleRelease, REBASE_DELTA_RATIO,
  sourcesFreshness, downloadPrevious, findUserHosts, mergeEntries,
} from '../build/lists-lib.js';
import { fingerprintAll, fingerprint, FingerprintSet, sha256Hex, fromBuffer } from '../extension/engine/fingerprint.js';

test('parseDomainList skips comments and junk, strips www', () => {
  assert.deepEqual(parseDomainList('# comment\n\nWWW.Evil.com\nbad domain!\nxn--pypal-4ve.com\n'), ['evil.com', 'xn--pypal-4ve.com']);
});

test('parseUrlList keeps web links only, normalized', () => {
  assert.deepEqual(
    parseUrlList('http://Evil.com/Login/\nftp://files.example/x\nevil.org/path\nnot a url\nevil.net/r?u=http://x.com\n'),
    ['evil.com/Login', 'evil.org/path', 'evil.net/r?u=http://x.com'],
  );
});

test('filterDomains drops popular and official domains, keeps the rest', () => {
  const kept = filterDomains(
    ['sites.google.com', 'login.microsoftonline.com', 'evil.blogspot.com', 'paypa1.com', 'tiny-gov-site.gov.ph'],
    { popular: new Set(['google.com', 'blogspot.com']), official: ['microsoftonline.com', 'tiny-gov-site.gov.ph'] },
  );
  assert.deepEqual(kept, ['evil.blogspot.com', 'paypa1.com']);
});

test('filterUrls drops bare homepages of popular and official sites, keeps real paths', () => {
  const kept = filterUrls(
    ['amazon.com', 'www.google.com.br', 'notion.so', 'login.microsoftonline.com', 'microsoftonline.com:8443',
      'amazon.com/gp/phish', 'notion.so?x=1', 'evil.com', 'sites.google.com/view/fake'],
    { popular: new Set(['amazon.com', 'google.com.br', 'notion.so']), official: ['microsoftonline.com'] },
  );
  assert.deepEqual(kept, ['amazon.com/gp/phish', 'notion.so?x=1', 'evil.com', 'sites.google.com/view/fake']);
});

test('gates fail when a top or official homepage is on the URL list', async () => {
  const urlSet = new FingerprintSet(await fingerprintAll(['amazon.com']));
  const urlProbes = [{ url: 'amazon.com', fp: await fingerprint('amazon.com') }];
  const args = { previous: null, counts: { domains: 5, urls: 5 }, domainSet: new FingerprintSet(), probes: [], urlProbes };
  assert.deepEqual(checkGates({ ...args, urlSet }), ['amazon.com would be blocked (URL list)']);
  assert.deepEqual(checkGates({ ...args, urlSet: new FingerprintSet() }), []);
});

test('gates catch big swings and blocked top sites', async () => {
  const domainSet = new FingerprintSet(await fingerprintAll(['google.com']));
  const probes = [{ domain: 'google.com', fp: await fingerprint('google.com') }];
  const previous = { counts: { domains: 1000, urls: 1000 } };
  assert.deepEqual(checkGates({ previous, counts: { domains: 1000, urls: 1000 }, domainSet: new FingerprintSet(), probes }), []);
  assert.equal(checkGates({ previous, counts: { domains: 400, urls: 1000 }, domainSet: new FingerprintSet(), probes }).length, 1);
  assert.equal(checkGates({ previous, counts: { domains: 1000, urls: 3500 }, domainSet: new FingerprintSet(), probes }).length, 1);
  assert.deepEqual(checkGates({ previous: null, counts: { domains: 5, urls: 5 }, domainSet, probes }), ['google.com would be blocked']);
});

test('assembleRelease: fresh base, then a delta against it', async () => {
  const sources = [{ name: 's', url: 'u', license: 'l' }];
  const day1 = new Date('2026-12-13T03:00:00Z');
  const domains = await fingerprintAll(['a.com', 'b.com', 'c.com', 'd.com', 'e.com']);
  const urls = await fingerprintAll(['a.com/x']);
  const popular = await fingerprintAll(['google.com']);
  const first = await assembleRelease({ now: day1, domains, urls, popular, previous: null, sources });
  assert.equal(first.manifest.delta, null);
  assert.equal(first.manifest.counts.domains, 5);
  for (const f of first.files) assert.equal(await sha256Hex(f.bytes), f.meta.sha256);

  const baseFiles = first.files.filter((f) => f.meta.file.includes('-base-'));
  const previous = {
    manifest: first.manifest,
    domainsBase: fromBuffer(baseFiles.find((f) => f.meta.file.startsWith('domains')).bytes),
    urlsBase: fromBuffer(baseFiles.find((f) => f.meta.file.startsWith('urls')).bytes),
    baseFiles,
  };
  const day1later = new Date('2026-12-13T06:00:00Z');
  const domains2 = await fingerprintAll(['a.com', 'b.com', 'c.com', 'd.com', 'e.com', 'f.com']);
  const second = await assembleRelease({ now: day1later, domains: domains2, urls, popular, previous, sources });
  assert.equal(second.manifest.base.id, first.manifest.base.id);
  assert.equal(second.manifest.delta.files.domainsAdded.count, 1);
  assert.equal(second.manifest.delta.files.domainsRemoved.count, 0);
  assert.ok(second.files.some((f) => f.meta.file === first.manifest.base.files.domains.file), 'base re-published');

  const allNew = await fingerprintAll(['v.com', 'w.com', 'x.com', 'y.com', 'z.com']);
  const third = await assembleRelease({ now: day1later, domains: allNew, urls, popular, previous, sources });
  assert.equal(third.manifest.delta, null, `changes above ${REBASE_DELTA_RATIO} force a new base`);
});

test('each source is dated by its last change; a week without any change is stale', () => {
  const day = 24 * 3600 * 1000;
  const t0 = new Date('2026-12-01T00:00:00Z');
  const a = [{ name: 'one', url: 'u1', sha256: 'aa' }, { name: 'two', url: 'u2', sha256: 'bb' }];
  const first = sourcesFreshness({ now: t0, sources: a, previous: null });
  assert.equal(first.sourcesUpdated, t0.toISOString());
  assert.equal(first.stale, false);

  const previous = { created: t0.toISOString(), sourcesUpdated: first.sourcesUpdated, sources: first.sources };
  const t8 = new Date(t0.getTime() + 8 * day);
  const frozen = sourcesFreshness({ now: t8, sources: a, previous });
  assert.equal(frozen.stale, true);
  assert.deepEqual(frozen.staleSources, ['one', 'two']);

  // One source moves, one is frozen: publish, but name the frozen one.
  const mixed = sourcesFreshness({ now: t8, sources: [a[0], { ...a[1], sha256: 'cc' }], previous });
  assert.equal(mixed.stale, false);
  assert.equal(mixed.sourcesUpdated, t8.toISOString());
  assert.deepEqual(mixed.staleSources, ['one']);
});

test('an unverified source cannot block a whole known site; a verified one can', () => {
  const base = { popular: new Set(), official: [] };
  assert.deepEqual(filterDomains(['bithomp.com', 'evil.sbs'], { ...base, known: new Set(['bithomp.com']) }), ['evil.sbs']);
  assert.deepEqual(filterUrls(['bithomp.com', 'bithomp.com/phish'], { ...base, known: new Set(['bithomp.com']) }), ['bithomp.com/phish']);
  assert.deepEqual(filterDomains(['roblox.ly'], base), ['roblox.ly']);
});

test('reported customer pages on hosting platforms are kept, never the platform or a brand', () => {
  const popular = new Set(['squarespace.com', 'claude.com', 'google.com']);
  const reports = [...Array.from({ length: 20 }, (_, i) => `scam${i}.squarespace.com`), 'academy.claude.com'];
  const userHosts = findUserHosts(reports, { popular });
  assert.deepEqual([...userHosts], ['squarespace.com']);
  const kept = filterDomains(['scam1.squarespace.com', 'squarespace.com', 'academy.claude.com', 'sites.google.com'],
    { popular, official: ['google.com'], userHosts });
  assert.deepEqual(kept, ['scam1.squarespace.com']);
  assert.deepEqual(filterDomains(['x.claude.com', 'sites.google.com'], { popular, official: ['google.com'], userHosts: 'any' }), ['x.claude.com']);
});

test('assembleRelease records sourcesUpdated', async () => {
  const empty = await fingerprintAll([]);
  const { manifest } = await assembleRelease({
    now: new Date('2026-12-13T03:00:00Z'), domains: empty, urls: empty, popular: empty, previous: null,
    sources: [{ name: 's', url: 'u', license: 'l', sha256: 'aa' }], sourcesUpdated: '2026-12-12T00:00:00Z',
  });
  assert.equal(manifest.sourcesUpdated, '2026-12-12T00:00:00Z');
  assert.equal(manifest.sources[0].sha256, 'aa');
});

test('a missing previous release is only accepted for the first publish', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('not found', { status: 404 }));
  await assert.rejects(downloadPrevious('https://example.test/lists/'), /first publish/);
  assert.equal(await downloadPrevious('https://example.test/lists/', { allowFirstPublish: true }), null);
});

test('an unreachable source keeps its published entries and its old date', async () => {
  const published = await fingerprintAll(['from-a.com', 'from-b.com']);
  const now = await fingerprintAll(['from-a.com', 'new-in-a.com']); // b is down
  assert.deepEqual([...mergeEntries(published, now)], [...await fingerprintAll(['from-a.com', 'from-b.com', 'new-in-a.com'])]);

  const day = 24 * 3600 * 1000;
  const previous = { created: '2026-12-01T00:00:00.000Z', sources: [{ name: 'b', url: 'b', sha256: 'bb', updated: '2026-12-01T00:00:00.000Z' }] };
  const { sources, staleSources } = sourcesFreshness({ now: new Date(Date.parse(previous.created) + 8 * day), sources: [{ name: 'b', url: 'b' }], previous });
  assert.equal(sources[0].sha256, 'bb');
  assert.equal(sources[0].updated, previous.sources[0].updated);
  assert.equal(sources[0].missingSince, '2026-12-09T00:00:00.000Z'); // after two weeks its old entries are let go
  assert.deepEqual(staleSources, ['b']);
});
