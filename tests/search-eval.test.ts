import test from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../training/evaluate_search';

test('conditions in the labelled sentences keep being read', () => {
  assert.equal(score('dev').right, score('dev').total);
  assert.ok(score('test').right >= 28, JSON.stringify(score('test').wrong));
});
