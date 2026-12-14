import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../extension/engine/verdict.js';

const hard = { code: 'lookalike', kind: 'hard', params: {} };
const risk = { code: 'brand-with-words', kind: 'risk', params: {} };
const listed = { code: 'listed', kind: 'hard', params: {} };

test('verdict matrix', () => {
  const cases = [
    // evidence, popular, moment, expected action
    [[], false, 1, 'allow'],
    [[hard], false, 1, 'block'],
    [[hard], true, 1, 'allow'],
    [[risk], false, 1, 'allow'],
    [[risk], false, 2, 'block'],
    [[risk], true, 2, 'allow'],
    [[hard], false, 2, 'block'],
    [[listed], true, 1, 'block'],
    [[listed], true, 2, 'block'],
  ];
  for (const [evidence, popular, moment, want] of cases) {
    assert.equal(decide({ evidence, popular, moment }).action, want, JSON.stringify({ evidence, popular, moment }));
  }
});

test('a block returns only the evidence that caused it', () => {
  assert.deepEqual(decide({ evidence: [risk, hard], popular: false, moment: 1 }).evidence, [hard]);
  assert.deepEqual(decide({ evidence: [hard, listed], popular: false, moment: 1 }).evidence, [listed]);
  assert.deepEqual(decide({ evidence: [risk], popular: false, moment: 2 }).evidence, [risk]);
});
