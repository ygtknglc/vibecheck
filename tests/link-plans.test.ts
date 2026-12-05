import test from 'node:test';
import assert from 'node:assert/strict';
import { testServer } from './helpers/server';

export const idea = (title: string) => ({ title, why: 'Uygun', duration: '2 saat', budget: '$', area: 'Kadıköy', mapsQuery: `${title} Kadıköy` });
export const soon = () => Date.now() + 86400000;
export async function account(s: Awaited<ReturnType<typeof testServer>>, name: string) {
  return (await s.request('/api/auth/register', { name, email: `${name}@example.test`, password: 'link plan password' })).cookie;
}

test('owner creates and lists a plan; others cannot see it', { timeout: 30000 }, async () => {
  const s = await testServer();
  try {
    const a = await account(s, 'owner'), b = await account(s, 'stranger');
    const body = { prompt: '4 kişiyiz', activities: [idea('Piknik')], times: [soon()] };
    const made = await s.request('/api/link-plans', body, a);
    assert.equal(made.status, 200);
    assert.match(made.body.token, /^[0-9a-f]{32}$/);
    const list = await s.request('/api/link-plans', undefined, a);
    assert.equal(list.body[0].status, 'open');
    assert.equal(list.body[0].activities[0].idea.title, 'Piknik');
    assert.equal((await s.request(`/api/link-plans/${made.body.id}`, undefined, b)).status, 404);
    for (const bad of [
      { ...body, prompt: '' }, { ...body, prompt: 'x'.repeat(501) }, { ...body, activities: [] },
      { ...body, activities: Array(5).fill(idea('A')) }, { ...body, times: [] },
      { ...body, times: Array(7).fill(soon()) }, { ...body, activities: [{ ...idea('A'), budget: '₺' }] },
    ]) assert.equal((await s.request('/api/link-plans', bad, a)).status, 400);
    const past = await s.request('/api/link-plans', { ...body, times: [Date.now() - 1000] }, a);
    assert.equal(past.status, 400);
    assert.match(past.body.error, /gelecek/i);
    assert.equal((await s.request('/api/link-plans', body)).status, 401);
  } finally { await s.close(); }
});
