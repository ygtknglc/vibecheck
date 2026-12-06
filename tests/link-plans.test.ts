import test from 'node:test';
import assert from 'node:assert/strict';
import { testServer } from './helpers/server';
import { expiresAt, takeWrite, voterLimitReached } from '../server/linkPlans';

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

test('expiry', () => {
  const d = 86400000;
  assert.equal(expiresAt(0, 'open'), 30 * d);
  assert.equal(expiresAt(0, 'final', 40 * d), 41 * d);
  assert.equal(expiresAt(0, 'final', 2 * d), 30 * d);
});

test('voter limit is thirty', () => {
  assert.equal(voterLimitReached(29), false);
  assert.equal(voterLimitReached(30), true);
});

test('thirty public writes per IP per minute', () => {
  for (let i = 0; i < 30; i++) assert.equal(takeWrite('10.0.0.1', 1000), true);
  assert.equal(takeWrite('10.0.0.1', 1000), false);
  assert.equal(takeWrite('10.0.0.2', 1000), true);
  assert.equal(takeWrite('10.0.0.1', 61001), true);
});

test('friends answer without an account', { timeout: 60000 }, async () => {
  const s = await testServer();
  try {
    const a = await account(s, 'host');
    const made = (await s.request('/api/link-plans', { prompt: 'gizli istek', activities: [idea('Piknik')], times: [soon()] }, a)).body;
    const url = `/api/public/plans/${made.token}`;
    const call = async (key: string, body?: object) => {
      const r = await fetch(s.base + url + (body ? '/response' : ''), { method: body ? 'PUT' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Voter-Key': key }, body: body && JSON.stringify(body) });
      return { status: r.status, headers: r.headers, body: await r.json() };
    };
    const k1 = '1'.repeat(32), k2 = '2'.repeat(32);
    const first = await call(k1);
    assert.equal(first.status, 200);
    assert.equal(first.body.voters, undefined);
    assert.equal(first.headers.get('x-robots-tag'), 'noindex');
    assert.doesNotMatch(JSON.stringify(first.body), /gizli istek|example\.test|owner_id|"token"/);
    const ids = [first.body.activities[0].id, first.body.times[0].id];
    await call(k1, { name: 'Ece', optionIds: ids });
    const again = await call(k1, { name: 'Ece', optionIds: [] });
    assert.equal(again.body.voters.length, 1);
    assert.deepEqual(again.body.mine.optionIds, []);
    assert.equal((await call(k2, { name: 'Ece', optionIds: ids })).body.voters.length, 2);
    assert.equal((await call(k2, { name: '', optionIds: ids })).status, 400);
    assert.equal((await call(k2, { name: 'x'.repeat(41), optionIds: ids })).status, 400);
    assert.equal((await call(k2, { name: 'Ece', optionIds: [999999] })).status, 400);
    assert.equal((await call('abc', { name: 'Ece', optionIds: [] })).status, 400);
    for (let i = 3; i <= 30; i++) await call(i.toString(16).padStart(32, 'a'), { name: `K${i}`, optionIds: [] });
    const limited = await call('f'.repeat(32), { name: 'Fazla', optionIds: [] });
    assert.ok([409, 429].includes(limited.status));
    assert.equal((await fetch(s.base + '/api/public/plans/' + '0'.repeat(32))).status, 404);
  } finally { await s.close(); }
});

test('confirming requires the owner and the latest revision', { timeout: 30000 }, async () => {
  const s = await testServer();
  try {
    const a = await account(s, 'host'), b = await account(s, 'intruder');
    const made = (await s.request('/api/link-plans', { prompt: 'p', activities: [idea('Piknik')], times: [soon()] }, a)).body;
    const url = `/api/link-plans/${made.id}`;
    const publicUrl = `${s.base}/api/public/plans/${made.token}`;
    const answer = (name: string) => fetch(publicUrl + '/response', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Voter-Key': '1'.repeat(32) }, body: JSON.stringify({ name, optionIds: [] }) });
    const before = (await s.request(url, undefined, a)).body;
    const choice = { activityId: before.activities[0].id, timeId: before.times[0].id };
    assert.equal((await answer('Ece')).status, 200);
    const stale = await s.request(url + '/finalize', { ...choice, revision: before.revision }, a);
    assert.equal(stale.status, 409);
    assert.match(stale.body.error, /Yeni bir cevap geldi/);
    const revision = async () => (await s.request(url, undefined, a)).body.revision;
    assert.equal((await s.request(url + '/finalize', { activityId: choice.timeId, timeId: choice.activityId, revision: await revision() }, a)).status, 400);
    assert.equal((await s.request(url + '/finalize', { ...choice, revision: await revision() }, b)).status, 404);
    assert.equal((await s.request(url + '/finalize', { ...choice, revision: await revision() }, a)).status, 200);
    const shown = await (await fetch(publicUrl)).json();
    assert.equal(shown.status, 'final');
    assert.deepEqual(shown.final, choice);
    assert.equal((await answer('Ece')).status, 409);
    assert.equal((await s.request(url + '/close', { revision: await revision() }, b)).status, 404);
    assert.equal((await s.request(url, undefined, b, 'DELETE')).status, 404);
    assert.equal((await s.request(url + '/reopen', { revision: await revision() }, a)).status, 200);
    assert.equal((await answer('Ece')).status, 200);
    assert.equal((await s.request(url + '/close', { revision: await revision() }, a)).status, 200);
    assert.equal((await fetch(publicUrl)).status, 410);
    assert.equal((await s.request(url, undefined, a, 'DELETE')).status, 200);
    assert.equal((await fetch(publicUrl)).status, 404);
  } finally { await s.close(); }
});

test('export and deletion include link plans', { timeout: 30000 }, async () => {
  const s = await testServer();
  try {
    const a = await account(s, 'leaver');
    const made = (await s.request('/api/link-plans', { prompt: 'dışa aktar beni', activities: [idea('Piknik')], times: [soon()] }, a)).body;
    const publicUrl = `${s.base}/api/public/plans/${made.token}`;
    await fetch(publicUrl + '/response', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Voter-Key': '1'.repeat(32) }, body: JSON.stringify({ name: 'Ece', optionIds: [] }) });
    const data = await s.request('/api/account/export', { password: 'link plan password' }, a);
    assert.equal(data.body.linkPlans[0].prompt, 'dışa aktar beni');
    assert.equal(data.body.linkPlans[0].voters[0].name, 'Ece');
    const text = JSON.stringify(data.body);
    assert.doesNotMatch(text, /key_hash/);
    assert.ok(!text.includes(made.token));
    assert.equal((await s.request('/api/account/delete', { password: 'link plan password', confirmation: 'HESABIMI SİL' }, a)).status, 200);
    assert.equal((await fetch(publicUrl)).status, 404);
  } finally { await s.close(); }
});

test('the organizer is told once when a friend answers, and again only for a new friend', { timeout: 30000 }, async () => {
  const s = await testServer();
  try {
    const a = await account(s, 'notified');
    const made = (await s.request('/api/link-plans', { prompt: 'Cumartesi', activities: [idea('Piknik')], times: [soon()] }, a)).body;
    const publicUrl = `${s.base}/api/public/plans/${made.token}`;
    const answer = (name: string, key: string) => fetch(publicUrl + '/response', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Voter-Key': key.repeat(32) }, body: JSON.stringify({ name, optionIds: [] }) });
    assert.equal((await answer('Ece', '1')).status, 200);
    assert.equal((await answer('Ece', '1')).status, 200);
    let inbox = (await s.request('/api/notifications', undefined, a)).body;
    assert.equal(inbox.items.length, 1);
    assert.match(inbox.items[0].title, /Ece.*oy verdi/);
    assert.equal(inbox.items[0].kind, 'plan');
    assert.equal((await answer('Can', '2')).status, 200);
    inbox = (await s.request('/api/notifications', undefined, a)).body;
    assert.equal(inbox.items.length, 2);
  } finally { await s.close(); }
});
