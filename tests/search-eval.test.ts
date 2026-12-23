import test from 'node:test';
import assert from 'node:assert/strict';
import { constraintsOf } from '../server/engine/search';
import { score } from '../training/evaluate_search';

test('conditions in the labelled sentences keep being read', () => {
  assert.equal(score('dev').right, score('dev').total);
  assert.ok(score('test').right >= 28, JSON.stringify(score('test').wrong));
});

test('words with a second meaning are not read as a condition', () => {
  assert.equal(constraintsOf('yalnız akşam olsun').team, undefined);
  assert.equal(constraintsOf('bütçem bol, güzel bir şey').cheap, false);
  assert.equal(constraintsOf('yalnızım').team, 'solo');
  assert.equal(constraintsOf('bütçem kısıtlı').cheap, true);
});
