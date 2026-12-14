import test from 'node:test';
import assert from 'node:assert/strict';
import { planUpdate, verify } from '../extension/background/lists.js';
import { sha256Hex } from '../extension/engine/fingerprint.js';

const manifest = { version: 'v2', base: { id: 'b1' }, delta: null, popular: { sha256: 'p' } };

test('planUpdate', () => {
  assert.deepEqual(planUpdate(null, manifest), { needBase: true });
  assert.equal(planUpdate({ version: 'v2', baseId: 'b1' }, manifest), null);
  assert.deepEqual(planUpdate({ version: 'v1', baseId: 'b1' }, manifest), { needBase: false });
  assert.deepEqual(planUpdate({ version: 'v1', baseId: 'b0' }, manifest), { needBase: true });
});

test('verify accepts matching files and rejects corrupted ones', async () => {
  const bytes = new Uint8Array(16).fill(7);
  const meta = { file: 'x.bin', sha256: await sha256Hex(bytes), count: 2 };
  await verify(bytes, meta);
  await assert.rejects(verify(bytes, { ...meta, sha256: '0'.repeat(64) }), /checksum/i);
  await assert.rejects(verify(bytes, { ...meta, count: 3 }), /size/i);
});
