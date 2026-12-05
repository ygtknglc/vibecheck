import test from 'node:test';
import assert from 'node:assert/strict';
import { createSemantic } from '../server/engine/semantic';
import { catalog } from '../server/engine/catalog';

const embed = async (texts: string[]) => texts.map(t => /bowling|bilardo|sevgili/i.test(t) ? [1, 0.1] : [0.1, 1]);

test('model scores stay between zero and one and follow meaning', async () => {
  const semantic = createSemantic(async () => embed);
  const context = (await semantic.context({ team: 'lovers', area: 'x' }, Date.UTC(2026, 6, 1)))!;
  assert.equal(context.size, catalog.length);
  assert.ok([...context.values()].every(v => v >= 0 && v <= 1));
  assert.ok(context.get('bowling')! > context.get('museum')!);
  const similar = (await semantic.similar(new Map([['bowling', 3]])))!;
  assert.ok(similar.get('billiards')! > similar.get('museum')!);
  assert.equal(similar.get('bowling'), undefined);
  assert.equal(await semantic.similar(new Map()), undefined);
});
test('a missing or slow model means no scores, not an error', async () => {
  const request = { team: 'solo' as const, area: 'x' };
  assert.equal(await createSemantic(async () => { throw new Error('no model'); }).context(request, 0), undefined);
  assert.equal(await createSemantic(() => new Promise(() => {}), 20).context(request, 0), undefined);
});
