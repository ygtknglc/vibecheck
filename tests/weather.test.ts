import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { weatherAt, describeWeather } from '../server/engine/weather';
import { recommend, type Context, type EngineRequest } from '../server/engine/rank';
import { catalog } from '../server/engine/catalog';
import { createLocal } from '../server/engine/localVenues';

const answer = (temperature: number, rain: number, code = 3) => (async () => new Response(JSON.stringify({ current: { temperature_2m: temperature, precipitation: rain, weather_code: code } }))) as typeof fetch;

test('weather is read for a point, rounded, cached for half an hour and never blocks', async () => {
  const db = new Database(':memory:'); const now = Date.UTC(2026, 11, 6, 12); let calls = 0;
  const counted = (async (...args: Parameters<typeof fetch>) => { calls++; return answer(4, 1.2, 61)(...args); }) as typeof fetch;
  const first = await weatherAt(db, 40.99, 29.03, { fetch: counted, now });
  assert.deepEqual(first, { temperature: 4, rain: true });
  await weatherAt(db, 40.9904, 29.0301, { fetch: counted, now: now + 10 * 60000 });
  assert.equal(calls, 1);
  await weatherAt(db, 40.99, 29.03, { fetch: counted, now: now + 31 * 60000 });
  assert.equal(calls, 2);
  for (const broken of [async () => { throw new Error('down'); }, async () => new Response('x', { status: 500 }), async () => new Response('{}')])
    assert.equal(await weatherAt(new Database(':memory:'), 41, 29, { fetch: broken as any }), undefined);
  assert.equal(await weatherAt(new Database(':memory:'), 41, 29, { fetch: (() => new Promise(() => {})) as any, patience: 20 }), undefined);
});
test('weather is described in a short Turkish phrase only when it matters', () => {
  assert.equal(describeWeather({ temperature: 12, rain: true }), 'Yağmurlu');
  assert.equal(describeWeather({ temperature: 2, rain: false }), 'Soğuk');
  assert.equal(describeWeather({ temperature: 35, rain: false }), 'Çok sıcak');
  assert.equal(describeWeather({ temperature: 20, rain: false }), undefined);
});

const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const request: EngineRequest = { team: 'group', area: 'Kadıköy', people: 4 };
const outdoorShare = (context: Partial<Context>) => {
  let outdoor = 0, total = 0;
  for (let seed = 1; seed <= 150; seed++) for (const idea of recommend(request, { now: Date.UTC(2026, 6, 11, 12), random: seeded(seed), ...context }).ideas) { total++; if (catalog.find(a => a.id === idea.ideaId)!.environment === 'Outdoor') outdoor++; }
  return outdoor / total;
};
test('rain and cold push outdoor ideas down, calm weather changes nothing', () => {
  const clear = outdoorShare({}), calm = outdoorShare({ weather: { temperature: 20, rain: false } });
  assert.equal(calm, clear);
  assert.ok(outdoorShare({ weather: { temperature: 12, rain: true } }) < clear - 0.15);
  assert.ok(outdoorShare({ weather: { temperature: 1, rain: false } }) < clear - 0.05);
});
test('a rainy day says so for indoor ideas', () => {
  const ideas = recommend({ ...request, environment: 'Indoor' }, { now: Date.UTC(2026, 6, 11, 12), random: seeded(3), weather: { temperature: 12, rain: true } }).ideas;
  assert.ok(ideas.some(i => /Yağmurlu havada/.test(i.reason || '')), ideas.map(i => i.reason).join('|'));
});
test('an area has a centre so its weather can be asked for', () => {
  const local = createLocal({ areas: [['Kadıköy, İstanbul', 40.99, 29.03, 5000]], venues: [] });
  assert.deepEqual(local.center('Kadıköy', 'İstanbul'), { lat: 40.99, lon: 29.03 });
  assert.equal(local.center('Yok'), undefined);
});
