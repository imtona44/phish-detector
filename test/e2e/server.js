// Serves the test pages for every hostname (the browser maps all hosts to 127.0.0.1),
// plus two list releases: "good" and "bad" (bad has a corrupted checksum).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { assembleRelease } from '../../build/lists-lib.js';
import { fingerprintAll, normalizeUrl } from '../../extension/engine/fingerprint.js';

const PORT = 8765;
const PAGES = new URL('./pages/', import.meta.url);
const sources = [{ name: 'test fixture', url: 'local', license: 'test' }];

const good = await assembleRelease({
  now: new Date('2026-01-01T00:00:00Z'),
  domains: await fingerprintAll(['listed-phish.test']),
  urls: await fingerprintAll([
    normalizeUrl(`http://www.shopee.ph:${PORT}/forms/fake.html`),
    normalizeUrl(`http://www.shopee.ph:${PORT}/forms/fake2.html`),
  ]),
  popular: await fingerprintAll(['example.com']),
  previous: null,
  sources,
});
const bad = await assembleRelease({
  now: new Date('2026-02-01T00:00:00Z'),
  domains: await fingerprintAll(['only-in-bad.test']),
  urls: await fingerprintAll([]),
  popular: await fingerprintAll(['example.com']),
  previous: null,
  sources,
});
bad.manifest.base.files.domains.sha256 = '0'.repeat(64); // the client must reject this release
const releases = { good, bad };

function send(res, status, type, body) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(body);
}

http.createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  if (pathname === '/redirect') {
    res.writeHead(302, { location: searchParams.get('to') ?? '/', 'cache-control': 'no-store' });
    return res.end();
  }
  const list = pathname.match(/^\/lists\/(good|bad)\/(.+)$/);
  if (list) {
    const release = releases[list[1]];
    if (list[2] === 'manifest.json') return send(res, 200, 'application/json', JSON.stringify(release.manifest));
    const file = release.files.find((f) => f.meta.file === list[2]);
    return file ? send(res, 200, 'application/octet-stream', Buffer.from(file.bytes)) : send(res, 404, 'text/plain', 'not found');
  }
  try {
    send(res, 200, 'text/html; charset=utf-8', await readFile(new URL(`.${pathname}`, PAGES)));
  } catch {
    send(res, 404, 'text/plain', 'not found');
  }
}).listen(PORT, () => console.log(`e2e server on http://127.0.0.1:${PORT}`));
