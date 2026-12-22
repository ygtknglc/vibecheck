import test from 'node:test';
import assert from 'node:assert/strict';
import { testServer } from './helpers/server';
import { catalog } from '../server/engine/catalog';
import { createSemantic } from '../server/engine/semantic';
import { constraintsOf, searchIdeas } from '../server/engine/search';

const july = Date.UTC(2026, 6, 15, 12);
const flat = new Map(catalog.map(a => [a.id, 0]));
const found = (q: string, scores = flat, hidden?: Set<string>) => searchIdeas(q, scores, { area: 'Kadıköy', now: july, hidden });
const activity = (id: string) => catalog.find(a => a.id === id)!;

test('plain words set what the model cannot be trusted with', () => {
  assert.deepEqual(constraintsOf('param yok ama evde oturmak istemiyorum'), { environment: 'Outdoor', cheap: true });
  assert.deepEqual(constraintsOf('Yağmur yağıyor EVDE ne yapsak'), { environment: 'Home', cheap: false });
  assert.deepEqual(constraintsOf('yağmur var, kalabalığız'), { environment: 'Indoor', cheap: false, team: 'group' });
  assert.deepEqual(constraintsOf('dışarıda ücretsiz bir şey'), { environment: 'Outdoor', cheap: true });
  assert.deepEqual(constraintsOf('İÇERİDE tek başıma'), { environment: 'Indoor', cheap: false, team: 'solo' });
  assert.deepEqual(constraintsOf('sevgilime sürpriz yapmak istiyorum'), { cheap: false, team: 'lovers' });
  assert.deepEqual(constraintsOf('deniz havası'), { cheap: false });
  assert.deepEqual(constraintsOf('devdeki bir şey'), { cheap: false });
  const home = found('yağmur yağıyor evde ne yapsak').ideas.map(i => activity(i.ideaId!));
  assert.ok(home.length === 4 && home.every(a => !a.place && a.environment !== 'Outdoor'), 'at home means nowhere to go to');
});
test('results follow the model and respect every constraint', () => {
  const scores = new Map(flat).set('ferry', 0.9).set('coast-walk', 0.8);
  assert.deepEqual(found('deniz havası', scores).ideas.slice(0, 2).map(i => i.ideaId), ['ferry', 'coast-walk']);
  const free = found('param yok ama evde oturmak istemiyorum', scores);
  assert.equal(free.ideas.length, 4);
  assert.ok(free.ideas.every(i => i.budget === '$' && activity(i.ideaId!).environment !== 'Indoor'));
  assert.equal(free.note, 'Süzgeç: dışarıda, ucuz.');
  assert.equal(found('deniz havası').note, undefined);
});
test('out of season and hidden ideas never come back, and one kind does not fill the screen', () => {
  const winterOnly = catalog.find(a => a.seasons && !a.seasons.includes('summer'))!;
  const scores = new Map(flat).set(winterOnly.id, 1).set('ferry', 0.9);
  assert.ok(found('bir şey', scores).ideas.every(i => i.ideaId !== winterOnly.id));
  assert.ok(found('bir şey', scores, new Set(['ferry'])).ideas.every(i => i.ideaId !== 'ferry'));
  const sporty = new Map(catalog.map(a => [a.id, a.category === 'spor' ? 1 : 0]));
  assert.equal(found('spor', sporty).ideas.filter(i => activity(i.ideaId!).category === 'spor').length, 2);
});
test('the model scores free text, and a missing model means no scores', async () => {
  const semantic = createSemantic(async () => async texts => texts.map(t => /vapur|deniz/i.test(t) ? [1, 0] : [0, 1]));
  const scores = (await semantic.search('deniz havası'))!;
  assert.ok(scores.get('ferry')! > scores.get('museum')!);
  assert.equal(await createSemantic(async () => { throw new Error('no model'); }).search('x'), undefined);
});
test('the search route checks its input and says when there is no model', { timeout: 60000 }, async () => {
  const s = await testServer();
  try {
    const cookie = (await s.request('/api/auth/register', { name: 'Ara', email: 'search@example.test', password: 'search password 123' })).cookie;
    const ask = (body: object, as = cookie) => s.request('/api/ai/search-ideas', body, as);
    assert.equal((await ask({ q: 'ab', area: 'İzmir' })).status, 400);
    assert.equal((await ask({ q: 'x'.repeat(151), area: 'İzmir' })).status, 400);
    assert.equal((await ask({ q: 'deniz havası', area: '' })).status, 400);
    assert.equal((await ask({ q: 'deniz havası', area: 'İzmir' }, '')).status, 401);
    assert.equal((await ask({ q: 'deniz havası', area: 'İzmir' })).status, 503);
  } finally { await s.close(); }
});
