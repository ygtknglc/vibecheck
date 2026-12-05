import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { testServer } from './helpers/server';
import { buildInstruction, catalogIdeas, suggestIdeas, takeDailyQuota } from '../server/planIdeas';
import { activityIdeas, ideaDetails } from '../server/activityIdeas';
import { isIdea } from '../src/lib/linkPlan';

const request = { prompt: 'sakin bir şey', area: 'Kadıköy', people: 4 };
const good = { title: 'Piknik', why: 'Sakin', duration: '2 saat', budget: '$', area: 'Moda', mapsQuery: 'Moda sahil' };

test('valid AI ideas are used', async () => {
  const r = await suggestIdeas(request, async () => ({ ideas: [good, good, good, good] }));
  assert.equal(r.source, 'ai'); assert.equal(r.ideas.length, 4);
});
test('broken AI output falls back to the catalog', async () => {
  for (const generate of [undefined, async () => { throw new Error('down'); }, async () => 'x', async () => null, async () => ({ ideas: [good, {}] })]) {
    const r = await suggestIdeas(request, generate as any);
    assert.equal(r.source, 'catalog'); assert.equal(r.ideas.length, 4); assert.ok(r.ideas.every(isIdea));
  }
});
test('catalog still returns four for a big group with a budget', async () => {
  const r = await suggestIdeas({ ...request, people: 30, budget: '$$$' });
  assert.equal(r.ideas.length, 4);
});
test('catalog respects the chosen environment and the couple option', () => {
  for (let run = 0; run < 20; run++) {
    for (const idea of catalogIdeas({ ...request, people: 1, environment: 'Outdoor' })) assert.ok(activityIdeas.some(i => i.title === idea.title && i.environment !== 'Indoor'), idea.title);
    for (const idea of catalogIdeas({ ...request, people: 2, lovers: true })) assert.ok(activityIdeas.some(i => i.title === idea.title && ideaDetails[i.id].lovers), idea.title);
  }
});
test('instruction forbids invented venues and carries the request', () => {
  const text = buildInstruction(request);
  assert.match(text, /işletme adı/i); assert.match(text, /adres/i); assert.match(text, /puan/i);
  assert.ok(text.includes('sakin bir şey') && text.includes('Kadıköy') && text.includes('4'));
});
test('thirty AI requests per account per day', () => {
  const db = new Database(':memory:'); const now = Date.UTC(2026, 11, 5, 12);
  for (let i = 0; i < 30; i++) assert.equal(takeDailyQuota(db, 1, now), true);
  assert.equal(takeDailyQuota(db, 1, now), false);
  assert.equal(takeDailyQuota(db, 2, now), true);
  assert.equal(takeDailyQuota(db, 1, now + 86400000), true);
});
test('idea route works without a key and requires login', { timeout: 30000 }, async () => {
  process.env.GEMINI_API_KEY = '';
  const s = await testServer();
  try {
    const cookie = (await s.request('/api/auth/register', { name: 'Fikir', email: 'idea@example.test', password: 'link plan password' })).cookie;
    const ok = await s.request('/api/ai/plan-ideas', { prompt: 'x', area: 'İzmir' }, cookie);
    assert.equal(ok.status, 200); assert.equal(ok.body.source, 'catalog');
    assert.equal((await s.request('/api/ai/plan-ideas', { prompt: '', area: 'İzmir' }, cookie)).status, 400);
    assert.equal((await s.request('/api/ai/plan-ideas', { prompt: 'x', area: 'İzmir' })).status, 401);
  } finally { await s.close(); }
});
