import test from 'node:test';
import assert from 'node:assert/strict';
import { testServer } from './helpers/server';

test('production security headers and account-wide mutation limit', { timeout: 30000 }, async () => {
  const server = await testServer();
  try {
    const page = await fetch(server.base + '/');
    const policy = page.headers.get('content-security-policy') || '';
    assert.ok(policy.includes("script-src 'self'"));
    assert.ok(policy.includes("object-src 'none'"));
    assert.ok(policy.includes("frame-ancestors 'none'"));
    assert.equal(page.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=(self)');
    const register = async (name: string) => server.request('/api/auth/register', {
      name, email: `${name}@example.test`, password: 'security test password',
    });
    const a = await register('limited');
    const b = await register('other');
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    // Alternate the two routes that previously bypassed the global limit.
    for (let i = 0; i < 120; i++) {
      const response = i % 2 === 0
        ? await server.request('/api/state/preferences', { value: { city: 'İzmir' }, revision: i / 2 }, a.cookie, 'PUT')
        : await server.request('/api/account/profile', { name: 'Limited' }, a.cookie);
      assert.equal(response.status, 200, `request ${i + 1}`);
    }
    for (const [url, body, method] of [
      ['/api/state/preferences', { value: {}, revision: 60 }, 'PUT'],
      ['/api/account/profile', { name: 'Blocked' }, 'POST'],
      ['/api/squads', { name: 'Blocked group' }, 'POST'],
    ] as const) {
      const response = await fetch(server.base + url, { method, headers: {
        Cookie: a.cookie, 'Content-Type': 'application/json',
      }, body: JSON.stringify(body) });
      assert.equal(response.status, 429);
      assert.ok(Number(response.headers.get('retry-after')) > 0);
    }
    assert.equal((await server.request('/api/account/profile', { name: 'Other' }, b.cookie)).status, 200);
    const saved = await server.request('/api/state/preferences', undefined, a.cookie);
    assert.equal(saved.status, 200);
    assert.equal(saved.body.revision, 60);
    assert.equal((await server.request('/api/auth/me', undefined, a.cookie)).body.user.name, 'Limited');
  } finally { await server.close(); }
});
