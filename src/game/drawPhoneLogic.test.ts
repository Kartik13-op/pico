import test from 'node:test';
import assert from 'node:assert/strict';
import { assignDerangementIndices, pickDistinctTopics } from './drawPhoneLogic.ts';

test('assignDerangementIndices produces fixed-point-free permutation for 2..7 players', () => {
  for (let n = 2; n <= 7; n++) {
    for (let trial = 0; trial < 20; trial++) {
      const perm = assignDerangementIndices(n);
      assert.equal(perm.length, n);
      const seen = new Set(perm);
      assert.equal(seen.size, n);
      for (let i = 0; i < n; i++) {
        assert.notEqual(perm[i], i, `Fixed point at index ${i} for n=${n}`);
      }
    }
  }
});

test('assignDerangementIndices handles 0 and 1 safely', () => {
  assert.deepEqual(assignDerangementIndices(0), []);
  assert.deepEqual(assignDerangementIndices(1), [0]);
});

test('pickDistinctTopics returns requested number of distinct topics', () => {
  const topics = pickDistinctTopics(7);
  assert.equal(topics.length, 7);
  assert.equal(new Set(topics).size, 7);
});
