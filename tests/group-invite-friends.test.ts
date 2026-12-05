import test from 'node:test';
import assert from 'node:assert/strict';
import { testServer } from './helpers/server';

test('a new group can start with chosen friends, and only friends', async () => {
  const server = await testServer(), r = server.request;
  try {
    const user = (name: string) => r('/api/auth/register', { name, email: `${name}@example.test`, password: 'password-for-test-123' });
    const a = await user('kurucu'), b = await user('arkadas'), c = await user('yabanci');
    await r(`/api/friends/${b.body.user.id}`, { action: 'request' }, a.cookie);
    await r(`/api/friends/${a.body.user.id}`, { action: 'accept' }, b.cookie);
    assert.equal((await r('/api/squads', { name: 'Olmaz', memberIds: [c.body.user.id] }, a.cookie)).status, 400);
    assert.equal((await r('/api/squads', { name: 'Olmaz', memberIds: 'hepsi' }, a.cookie)).status, 400);
    assert.deepEqual((await r('/api/squads', undefined, a.cookie)).body, []);
    const made = await r('/api/squads', { name: 'Biz', memberIds: [b.body.user.id, b.body.user.id] }, a.cookie);
    assert.equal(made.status, 201);
    assert.equal(made.body.members.length, 2);
    assert.equal((await r('/api/squads', undefined, b.cookie)).body[0].name, 'Biz');
    assert.deepEqual((await r('/api/squads', undefined, c.cookie)).body, []);
  } finally { await server.close(); }
});
