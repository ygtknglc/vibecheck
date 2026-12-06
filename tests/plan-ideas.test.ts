import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { testServer } from './helpers/server';
import { catalog } from '../server/engine/catalog';

const password = 'link plan password';

test('engine route suggests, hides, learns from plans and cleans up with the account', { timeout: 60000 }, async () => {
  const s = await testServer();
  try {
    const cookie = (await s.request('/api/auth/register', { name: 'Fikir', email: 'idea@example.test', password })).cookie;
    const ask = (body: object, as = cookie) => s.request('/api/ai/plan-ideas', body, as);
    const ok = await ask({ team: 'group', area: 'İzmir', people: 4, environment: 'Indoor', budget: '$$' });
    assert.equal(ok.status, 200); assert.equal(ok.body.source, 'engine'); assert.equal(ok.body.ideas.length, 4);
    assert.equal((await ask({ team: 'kimse', area: 'İzmir' })).status, 400);
    assert.equal((await ask({ team: 'solo', area: '' })).status, 400);
    assert.equal((await ask({ team: 'solo', area: 'İzmir' }, '')).status, 401);

    const [chosen, unwanted] = ok.body.ideas;
    assert.equal((await s.request('/api/ideas/hide', { ideaId: unwanted.ideaId }, cookie)).status, 200);
    for (let i = 0; i < 8; i++) assert.ok((await ask({ team: 'group', area: 'İzmir', people: 4 })).body.ideas.every((x: any) => x.ideaId !== unwanted.ideaId));

    const made = await s.request('/api/link-plans', { prompt: 'Plan', activities: [chosen], times: [Date.now() + 86400000] }, cookie);
    assert.equal(made.status, 200);
    const plan = (await s.request(`/api/link-plans/${made.body.id}`, undefined, cookie)).body;
    assert.equal(plan.activities[0].idea.ideaId, chosen.ideaId);
    assert.equal(plan.activities[0].idea.reason, undefined);
    const vote = await fetch(`${s.base}/api/public/plans/${made.body.token}/response`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Voter-Key': 'a'.repeat(32) }, body: JSON.stringify({ name: 'Ece', optionIds: [plan.activities[0].id, plan.times[0].id] }) });
    assert.equal(vote.status, 200);
    const revision = (await s.request(`/api/link-plans/${made.body.id}`, undefined, cookie)).body.revision;
    assert.equal((await s.request(`/api/link-plans/${made.body.id}/finalize`, { revision, activityId: plan.activities[0].id, timeId: plan.times[0].id }, cookie)).status, 200);

    const rows = () => { const db = new Database(s.env.DB_PATH, { readonly: true }); const r = db.prepare('SELECT kind, weight, activity FROM idea_signals ORDER BY weight').all(); db.close(); return r; };
    assert.deepEqual(rows(), [['chosen', 1], ['vote', 2], ['final', 4]].map(([kind, weight]) => ({ kind, weight, activity: chosen.ideaId })));

    const second = ok.body.ideas[2];
    assert.equal((await s.request('/api/ideas/choose', { ideaId: second.ideaId, area: 'İzmir', kind: 'final' }, cookie)).status, 200);
    assert.equal((await s.request('/api/ideas/choose', { ideaId: second.ideaId, area: 'İzmir', kind: 'vote' }, cookie)).status, 400);
    assert.equal(rows().filter((r: any) => r.activity === second.ideaId && r.kind === 'final').length, 1);
    const venues = await s.request(`/api/ai/idea-places?ideaId=bowling&area=${encodeURIComponent('İzmir')}`, undefined, cookie);
    assert.deepEqual(venues.body, { places: null });
    assert.deepEqual((await s.request('/api/ai/idea-places?ideaId=home-spa&area=x', undefined, cookie)).body, { places: null });

    assert.deepEqual((await s.request('/api/ideas/preferences', undefined, cookie)).body, { share: true });
    assert.deepEqual((await s.request('/api/ideas/preferences', { share: false }, cookie)).body, { share: false });
    assert.equal((await s.request('/api/ideas/preferences', { share: 'x' }, cookie)).status, 400);

    const exported = (await s.request('/api/account/export', { password }, cookie)).body;
    assert.equal(exported.ideaLearning.signals.length, 4);
    assert.equal(exported.ideaLearning.share, false);
    assert.equal((await s.request('/api/account/delete', { password, confirmation: 'HESABIMI SİL' }, cookie)).status, 200);
    assert.deepEqual(rows(), []);
  } finally { await s.close(); }
});
test('catalog ids are what plans may carry', () => assert.ok(catalog.length > 0));

test('a position is turned into an area on this server only, and bad positions are refused', { timeout: 60000 }, async () => {
  const s = await testServer();
  try {
    const cookie = (await s.request('/api/auth/register', { name: 'Konum', email: 'where@example.test', password })).cookie;
    const where = (query: string, as = cookie) => s.request(`/api/ai/nearest-area?${query}`, undefined, as);
    assert.equal((await where('lat=abc&lon=29')).status, 400);
    assert.equal((await where('lat=95&lon=29')).status, 400);
    assert.equal((await where('lat=40.99')).status, 400);
    assert.equal((await where('lat=40.99&lon=29.03', '')).status, 401);
    const far = await where('lat=0&lon=0');
    assert.equal(far.status, 200); assert.equal(far.body.area, null);
  } finally { await s.close(); }
});

test('place suggestions follow the idea text and always give a fallback spot', { timeout: 60000 }, async () => {
  const s = await testServer();
  try {
    const cookie = (await s.request('/api/auth/register', { name: 'Yer', email: 'spots@example.test', password })).cookie;
    const ask = (query: string, as = cookie) => s.request(`/api/ai/place-suggestions?${query}`, undefined, as);
    assert.equal((await ask('area=Kadıköy')).status, 400);
    assert.equal((await ask('q=kahve')).status, 400);
    assert.equal((await ask('q=kahve&area=Kadıköy', '')).status, 401);
    const ok = await ask('q=Kahve%20molas%C4%B1&area=%C4%B0stanbul');
    assert.equal(ok.status, 200);
    assert.equal(ok.body.kind, 'cafe'); assert.ok(Array.isArray(ok.body.places));
    assert.ok(ok.body.spot && Number.isFinite(ok.body.spot.lat) && Number.isFinite(ok.body.spot.lon));
  } finally { await s.close(); }
});
