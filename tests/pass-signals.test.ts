import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { communitySignals, initSignals, ownSignals, recordSignal } from '../server/engine/signals';
import { catalog } from '../server/engine/catalog';
import { recommend, type EngineRequest } from '../server/engine/rank';
import { testServer } from './helpers/server';

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const request: EngineRequest = { team: 'group', area: 'Kadıköy', people: 4 };
const hits = (id: string, own: Map<string, number>) => { let n = 0; for (let seed = 1; seed <= 200; seed++) if (recommend(request, { now: Date.UTC(2026, 6, 11, 12), random: seeded(seed), own }).ideas.some(i => i.ideaId === id)) n++; return n; };

test('a swipe away is remembered as a mild dislike, once a day, and never counts for other people', () => {
  const db = new Database(':memory:'); initSignals(db); const now = Date.UTC(2026, 11, 6);
  recordSignal(db, { activity: 'bowling', area: 'Kadıköy', kind: 'passed', actor: 'u:1', owner: 1 }, now);
  recordSignal(db, { activity: 'bowling', area: 'Kadıköy', kind: 'passed', actor: 'u:1', owner: 1 }, now);
  assert.equal(ownSignals(db, 1).get('bowling'), -1);
  assert.equal(communitySignals(db, 'Kadıköy', 2).has('bowling'), false);
  recordSignal(db, { activity: 'bowling', area: 'Kadıköy', kind: 'chosen', actor: 'u:1', owner: 1 }, now + 86400000);
  assert.equal(ownSignals(db, 1).get('bowling'), 0);
});
test('ideas a person keeps passing on come up less, even after many passes', () => {
  const id = catalog.find(a => a.teams.includes('group') && (!a.seasons || a.seasons.includes('summer')))!.id;
  const neutral = hits(id, new Map());
  assert.ok(neutral > 0);
  for (const passes of [-1, -4, -30]) assert.ok(hits(id, new Map([[id, passes]])) <= neutral, String(passes));
  assert.ok(hits(id, new Map([[id, -4]])) < neutral);
});
test('the choose route accepts a pass', { timeout: 60000 }, async () => {
  const s = await testServer();
  try {
    const cookie = (await s.request('/api/auth/register', { name: 'Pas', email: 'pass@example.test', password: 'link plan password' })).cookie;
    assert.equal((await s.request('/api/ideas/choose', { ideaId: 'bowling', area: 'Kadıköy', kind: 'passed' }, cookie)).status, 200);
    assert.equal((await s.request('/api/ideas/choose', { ideaId: 'bowling', area: 'Kadıköy', kind: 'liked-a-lot' }, cookie)).status, 400);
  } finally { await s.close(); }
});
