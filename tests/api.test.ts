import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
test('accounts, isolation, group collaboration, voting and locking', { timeout: 30000 }, async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'vibecheck-test-'));
  const port = 32000 + Math.floor(Math.random() * 10000);
  const child = spawn(process.execPath, ['--import', 'tsx', path.join(root, 'server.ts')], {
    cwd: root, env: { ...process.env, PORT: String(port), DB_PATH: path.join(dir, 'test.db'), NODE_ENV: 'production', PUBLIC_DEPLOYMENT: 'false', MEDIA_DIR: path.join(dir,'uploads'), BACKUP_DIR:path.join(dir,'backups'),BACKUP_INTERVAL_HOURS:'0',MAIL_API_KEY:'',MAIL_TRANSPORT:'', APP_URL: `http://127.0.0.1:${port}` }, stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = ''; child.stdout.on('data', b => { logs += b; }); child.stderr.on('data', b => { logs += b; });
  const base = `http://127.0.0.1:${port}`;
  async function request(url: string, method = 'GET', body?: object, cookie = '', origin?: string, requestId?: string) {
    const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie, ...(origin ? { Origin: origin } : {}), ...(requestId ? { 'Idempotency-Key': requestId } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] || '' };
  }
  try {
    let started = false;
    for (let i = 0; i < 100; i++) {
      try { await fetch(base + '/api/auth/me'); started = true; break; } catch {}
      if (child.exitCode !== null) throw new Error(logs);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.ok(started, logs);
    assert.equal((await request('/api/squads')).status, 401);
    const a = await request('/api/auth/register', 'POST', { name: 'A', email: 'a@example.com', password: 'correct horse 123' });
    assert.equal(a.status, 200); assert.ok(a.cookie); assert.ok(!JSON.stringify(a.body).includes('password_hash'));
    const b = await request('/api/auth/register', 'POST', { name: 'B', email: 'b@example.com', password: 'correct horse 456' });
    assert.equal(b.status, 200);
    assert.equal((await request('/api/auth/login', 'POST', { email: 'a@example.com', password: 'wrong password' })).status, 401);
    assert.equal((await request('/api/squads', 'POST', { name: 'Forbidden' }, a.cookie, 'https://evil.example')).status, 403);
    const put = async (body: object, cookie: string) => request('/api/state/memories', 'PUT', body, cookie);
    assert.equal((await put({ value: ['private'], revision: 0 }, a.cookie)).status, 200);
    assert.equal((await put({ value: ['overwrite'], revision: 0 }, a.cookie)).status, 409);
    assert.equal((await request('/api/state/memories', 'GET', undefined, b.cookie)).body.value, null);
    const documentWrite = { value: { city: 'İzmir' }, revision: 0 };
    const firstWrite = await request('/api/state/preferences', 'PUT', documentWrite, a.cookie, undefined, 'document-write-unique-0001');
    const repeatedWrite = await request('/api/state/preferences', 'PUT', documentWrite, a.cookie, undefined, 'document-write-unique-0001');
    assert.equal(firstWrite.status, 200); assert.equal(repeatedWrite.status, 200);
    assert.equal(repeatedWrite.body.revision, firstWrite.body.revision);
    const reusedId = await request('/api/state/preferences', 'PUT', { value: { city: 'Bursa' }, revision: 1 }, a.cookie, undefined, 'document-write-unique-0001');
    assert.equal(reusedId.status, 409);
    const created = await request('/api/squads', 'POST', { name: 'Real group' }, a.cookie);
    assert.equal(created.status, 201); const id = created.body.id;
    assert.equal((await request(`/api/squads/${id}`, 'GET', undefined, b.cookie)).status, 404);
    const invite = await request(`/api/squads/${id}/invite`, 'POST', {}, a.cookie);
    assert.equal((await request('/api/squads/join', 'POST', { token: invite.body.token }, b.cookie)).status, 200);
    const action = (body: object, cookie = a.cookie) => request(`/api/squads/${id}/action`, 'POST', body, cookie);
    const first = await action({ action: 'idea', title: 'Bowling' });
    const firstId = first.body.state.ideas[0].id;
    const second = await action({ action: 'idea', title: 'Coffee' }); const secondId = second.body.state.ideas[1].id;
    assert.equal((await action({action:'vote',ideaId:firstId},b.cookie)).status,409);
    assert.equal((await action({action:'phase',phase:'voting'},b.cookie)).status,403);
    await action({action:'phase',phase:'voting'});
    await action({ action: 'vote', ideaId: firstId }, b.cookie);
    assert.equal((await action({action:'phase',phase:'time'})).status,409);
    await action({action:'vote',ideaId:firstId});
    await action({action:'phase',phase:'time'});
    const start = Date.now() + 86400000, end = start + 3600000;
    await action({ action: 'availability', intervals: [{ start, end }] });
    assert.equal((await action({ action: 'lock', ideaId: firstId, start, end })).status, 400);
    assert.equal((await action({ action: 'availability', intervals: [{ start: end, end: start }] }, b.cookie)).status, 400);
    const automatic = await action({ action: 'availability', intervals: [{ start, end }] }, b.cookie);
    assert.equal(automatic.body.state.locked.title, 'Bowling');
    assert.equal((await action({ action: 'reopen', planId: automatic.body.state.planId }, b.cookie)).status, 200);
    assert.equal((await action({ action: 'lock', ideaId: secondId, start, end })).status, 400);
    assert.equal((await action({ action: 'lock', ideaId: firstId, start, end }, b.cookie)).status, 200);
    assert.equal((await action({ action: 'vote', ideaId: secondId }, b.cookie)).status, 409);
    const messageBody = { action: 'message', text: 'Hello from B' };
    await request(`/api/squads/${id}/action`, 'POST', messageBody, b.cookie, undefined, 'message-request-unique-001');
    await request(`/api/squads/${id}/action`, 'POST', messageBody, b.cookie, undefined, 'message-request-unique-001');
    const shared = await request(`/api/squads/${id}`, 'GET', undefined, a.cookie);
    assert.equal(shared.body.state.messages.find((m:any)=>m.text==='Hello from B').sender, 'B');
    assert.equal(shared.body.state.messages.filter((m:any)=>m.text==='Hello from B').length, 1);
    assert.ok(shared.body.state.messages.some((m:any)=>m.sender==='Plan bildirimi'&&m.text.startsWith('Plan kesinleşti:')));
    assert.equal(shared.body.state.locked.title, 'Bowling');
    const published = await request('/api/social', 'POST', { activity: 'Coffee meetup', tag: 'Coffee', location: 'Central', timeframe: 'Tomorrow', lookingFor: '2' }, a.cookie);
    assert.equal(published.status, 201);
    const postId = published.body[0].id;
    assert.equal((await request('/api/social', 'GET', undefined, b.cookie)).body[0].adData.author, 'A');
    const liked = await request(`/api/social/${postId}/reaction`, 'POST', { type: 'like' }, b.cookie, undefined, 'like-request-unique-00001');
    const likedAgain = await request(`/api/social/${postId}/reaction`, 'POST', { type: 'like' }, b.cookie, undefined, 'like-request-unique-00001');
    assert.equal(likedAgain.body[0].likes, 1);
    assert.equal(liked.body[0].likes, 1);
    assert.equal(liked.body[0].likedByYou, true);
    await request('/api/saved', 'POST', { name: 'Saved place', type: 'location', category: 'Coffee' }, a.cookie);
    const saved = await request('/api/saved', 'GET', undefined, a.cookie);
    assert.equal(saved.body.length, 1);
    assert.equal((await request('/api/saved', 'GET', undefined, b.cookie)).body.length, 0);
    assert.equal((await request(`/api/saved/${saved.body[0].id}`, 'DELETE', undefined, b.cookie)).status, 404);
    await request('/api/auth/logout', 'POST', {}, a.cookie);
    assert.equal((await request('/api/squads', 'GET', undefined, a.cookie)).status, 401);
  } finally {
    child.kill('SIGTERM');
    await new Promise<void>(resolve => { if (child.exitCode !== null) resolve(); else child.once('exit', () => resolve()); });
    await rm(dir, { recursive: true, force: true });
  }
});
