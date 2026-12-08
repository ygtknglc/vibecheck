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
test('swipe history: passes push similar ideas down, and swiped ideas are not scored again', async () => {
  // Three directions: games, music, culture.
  const embed3 = async (texts: string[]) => texts.map(t => /Bowling|Bilardo|Kaçış/.test(t) ? [1, 0, 0] : /Karaoke/.test(t) ? [0, 1, 0] : [0, 0, 1]);
  const semantic = createSemantic(async () => embed3);
  const likedOnly = (await semantic.similar(new Map([['bowling', 2], ['karaoke', 2]])))!;
  const withPass = (await semantic.similar(new Map([['bowling', 2], ['karaoke', 2]]), new Map([['billiards', -1]])))!;
  assert.equal(withPass.get('billiards'), undefined);
  assert.ok(likedOnly.get('billiards')! > likedOnly.get('museum')!);
  // Something like a passed idea loses ground; unrelated ideas keep their score.
  assert.ok(withPass.get('escape')! < likedOnly.get('escape')!);
  assert.equal(withPass.get('museum'), likedOnly.get('museum'));
  assert.ok([...withPass.values()].every(v => v >= 0 && v <= 1));
});
test('stronger likes count more than a single pick', async () => {
  const embed3 = async (texts: string[]) => texts.map(t => /Bowling|Bilardo|Kaçış/.test(t) ? [1, 0, 0] : /Karaoke/.test(t) ? [0, 1, 0] : [0, 0, 1]);
  const semantic = createSemantic(async () => embed3);
  const finalBowling = (await semantic.similar(new Map([['bowling', 4], ['karaoke', 1]])))!;
  const finalKaraoke = (await semantic.similar(new Map([['bowling', 1], ['karaoke', 4]])))!;
  assert.ok(finalBowling.get('billiards')! > finalKaraoke.get('billiards')!);
});
test('a missing or slow model means no scores, not an error', async () => {
  const request = { team: 'solo' as const, area: 'x' };
  assert.equal(await createSemantic(async () => { throw new Error('no model'); }).context(request, 0), undefined);
  assert.equal(await createSemantic(() => new Promise(() => {}), 20).context(request, 0), undefined);
});
