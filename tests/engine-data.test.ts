import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { placeKeys, placesNear } from '../server/engine/places';
import { recommendVenues, venuesNear } from '../server/engine/venues';
import { activityById } from '../server/engine/catalog';
import { createLocal } from '../server/engine/localVenues';
const none = createLocal({ areas: [], venues: [] });
import { communitySignals, exportSignals, hideIdea, hiddenIdeas, initSignals, recordSignal, setSharing, totalSignals, ownSignals } from '../server/engine/signals';

const geo = { features: [{ geometry: { coordinates: [29.03, 40.99] } }] };
const alley = (name?: string) => ({ type: 'node', tags: { leisure: 'bowling_alley', ...(name && { name }) } });
const overpass = { elements: [alley('Salon A'), alley(), alley('Salon B'), { type: 'way', tags: { leisure: 'pitch', sport: 'tennis' } }] };
const fake = (calls: string[]) => (async (url: any) => { calls.push(String(url)); return new Response(JSON.stringify(String(url).includes('photon') ? geo : overpass)); }) as typeof fetch;

test('places are counted per kind and cached for a week', async () => {
  const db = new Database(':memory:'); const calls: string[] = []; const now = Date.UTC(2026, 11, 6);
  const found = await placesNear(db, 'Kadıköy', { fetch: fake(calls), now, gap: 0 });
  assert.deepEqual(found!.get('bowling'), { count: 3, names: ['Salon A', 'Salon B'] });
  assert.equal(found!.get('museum')!.count, 0);
  assert.equal(calls.length, 2);
  await placesNear(db, 'kadıköy ', { fetch: fake(calls), now: now + 6 * 86400000, gap: 0 });
  assert.equal(calls.length, 2);
  await placesNear(db, 'Kadıköy', { fetch: fake(calls), now: now + 8 * 86400000, gap: 0 });
  assert.equal(calls.length, 4);
});
test('a district is looked up inside the preferred city, among places only', async () => {
  const db = new Database(':memory:'); const calls: string[] = [];
  await placesNear(db, 'Moda', { city: 'İstanbul', fetch: fake(calls), gap: 0 });
  assert.match(decodeURIComponent(calls[0]), /q=moda, İstanbul/i);
  assert.match(calls[0], /osm_tag=place/);
  assert.equal((await placesNear(db, 'Moda', { city: 'İstanbul', fetch: fake(calls), gap: 0 }))!.get('pitch')!.count, 0);
  assert.equal(calls.length, 2);
});
test('a failed lookup is not retried straight away', async () => {
  const db = new Database(':memory:'); let calls = 0; const now = Date.UTC(2026, 11, 6);
  const down = (async () => { calls++; throw new Error('busy'); }) as any;
  await placesNear(db, 'Yer', { fetch: down, now, gap: 0 });
  await placesNear(db, 'Yer', { fetch: down, now: now + 60000, gap: 0 });
  assert.equal(calls, 1);
  await placesNear(db, 'Yer', { fetch: down, now: now + 6 * 60000, gap: 0 });
  assert.equal(calls, 2);
});
test('a broken or slow map service means no places, not an error', async () => {
  const db = new Database(':memory:');
  for (const broken of [async () => { throw new Error('down'); }, async () => new Response('busy', { status: 429 }), async () => new Response('{}'), async () => new Response(JSON.stringify({ ...geo, elements: [], remark: 'runtime error' }))])
    assert.equal(await placesNear(db, 'Yer', { fetch: broken as any, gap: 0 }), undefined);
  assert.equal(await placesNear(db, 'Yavaş', { fetch: (() => new Promise(() => {})) as any, gap: 0, patience: 20 }), undefined);
});
test('signals count once a day, stay anonymous in totals and respect the sharing switch', () => {
  const db = new Database(':memory:'); initSignals(db); const now = Date.UTC(2026, 11, 6);
  const add = (owner: number, actor = `u:${owner}`, at = now) => recordSignal(db, { activity: 'bowling', area: 'Kadıköy', kind: 'chosen', actor, owner }, at);
  add(1); add(1); add(1);
  assert.deepEqual(communitySignals(db, 'KADIKÖY', 99).get('bowling'), { score: 1, accounts: 1 });
  add(2); add(3); add(3, 'v:5');
  assert.equal(communitySignals(db, 'kadıköy', 99).get('bowling')!.accounts, 3);
  assert.equal(communitySignals(db, 'Beşiktaş', 99).size, 0);
  assert.equal(ownSignals(db, 1).get('bowling'), 1);
  assert.equal(totalSignals(db), 4);
  setSharing(db, 1, false); add(1, 'u:1', now + 86400000);
  assert.equal(communitySignals(db, 'Kadıköy', 99).get('bowling')!.accounts, 2);
  assert.equal(ownSignals(db, 1).size, 0);
  assert.equal(totalSignals(db), 3);
  recordSignal(db, { activity: 'uydurma', area: 'Kadıköy', kind: 'chosen', actor: 'u:2', owner: 2 }, now);
  assert.equal(totalSignals(db), 3);
  hideIdea(db, 2, 'bowling'); hideIdea(db, 2, 'uydurma');
  assert.deepEqual([...hiddenIdeas(db, 2)], ['bowling']);
  assert.equal(hiddenIdeas(db, 3).size, 0);
  assert.equal(exportSignals(db, 2).signals.length, 1);
});
test('venues for a decision are named, matched to the kind and cached', async () => {
  const db = new Database(':memory:'); const calls: string[] = []; const now = Date.UTC(2026, 11, 6);
  const answer = [{ name: 'Kadıköy Sineması', type: 'cinema', lat: '40.99', lon: '29.02', address: { road: 'Bahariye', suburb: 'Moda' } }, { name: '', type: 'cinema', lat: '1', lon: '2' }, { name: 'Sinema Sokağı', category: 'highway', type: 'residential', lat: '1', lon: '2' }];
  const request = (async (url: any) => { calls.push(decodeURIComponent(String(url))); return new Response(JSON.stringify(answer)); }) as typeof fetch;
  const found = await venuesNear(db, 'cinema', 'Kadıköy', { city: 'İstanbul', local: none, fetch: request, now, gap: 0 });
  assert.deepEqual(found, [{ name: 'Kadıköy Sineması', address: 'Bahariye, Moda', lat: 40.99, lon: 29.02 }]);
  assert.match(calls[0], /nominatim/); assert.match(calls[0], /cinema in /); assert.match(calls[0], /Kadıköy, İstanbul/i);
  await venuesNear(db, 'cinema', 'kadıköy', { city: 'İstanbul', local: none, fetch: request, now: now + 86400000, gap: 0 });
  assert.equal(calls.length, 1);
  const down = (async () => new Response('busy', { status: 429 })) as any;
  // An old answer is better than none while the service is busy.
  assert.equal((await venuesNear(db, 'cinema', 'Kadıköy', { city: 'İstanbul', local: none, fetch: down, now: now + 30 * 86400000, gap: 0 }))!.length, 1);
  assert.equal(await venuesNear(db, 'museum', 'Kadıköy', { local: none, fetch: down, gap: 0 }), undefined);
});
test('every decision gets places to go to, even without an exact match', async () => {
  const db = new Database(':memory:');
  const request = (async (url: any) => {
    const asked = decodeURIComponent(String(url));
    if (/bilardo|billiards/.test(asked)) return new Response('[]');
    if (/kafe|cafe/.test(asked)) return new Response(JSON.stringify([{ name: 'Deneme Kafe', category: 'amenity', type: 'cafe', lat: '41', lon: '29' }]));
    return new Response('[]');
  }) as typeof fetch;
  const billiards = await recommendVenues(db, activityById.get('billiards')!, 'İstanbul', { local: none, fetch: request, gap: 0 });
  assert.equal(billiards.places![0].name, 'Deneme Kafe');
  assert.match(billiards.note!, /bulunamadı/);
  const home = await recommendVenues(db, activityById.get('home-spa')!, 'İstanbul', { local: none, fetch: request, gap: 0 });
  assert.equal(home.places![0].name, 'Deneme Kafe');
  assert.match(home.note!, /evde/);
  // Places known only by name, such as a billiard cafe, count too; shops do not.
  const named = (async () => new Response(JSON.stringify([{ name: 'Ağa Bilardo Cafe', category: 'amenity', type: 'cafe', lat: '41', lon: '29' }, { name: 'Derya Bilardo', category: 'shop', type: 'billiard_shop', lat: '41', lon: '29' }]))) as any;
  assert.deepEqual((await venuesNear(db, 'billiards', 'Ankara', { local: none, fetch: named, gap: 0 }))!.map(v => v.name), ['Ağa Bilardo Cafe']);
  const down = (async () => new Response('busy', { status: 503 })) as any;
  assert.equal((await recommendVenues(db, activityById.get('bowling')!, 'Bursa', { local: none, fetch: down, gap: 0 })).places, null);
});
test('namesakes of the city are not offered as places in it', async () => {
  const db = new Database(':memory:');
  const rows = [{ name: 'Istanbul', category: 'amenity', type: 'cafe', display_name: 'Istanbul, Berlin, Deutschland', lat: '52', lon: '13' },
    { name: 'Kafe İstanbul', category: 'amenity', type: 'cafe', display_name: 'Kafe İstanbul, Hauptstraße, Wien', lat: '48', lon: '16' },
    { name: 'Moda Kahvesi', category: 'amenity', type: 'cafe', display_name: 'Moda Kahvesi, Kadıköy, İstanbul, Türkiye', lat: '40.98', lon: '29.02' }];
  const request = (async (url: any) => new Response(JSON.stringify(decodeURIComponent(String(url)).includes('cafe in') ? [] : rows))) as typeof fetch;
  const found = await venuesNear(db, 'cafe', 'İstanbul', { local: none, fetch: request, gap: 0 });
  assert.deepEqual(found!.map(v => v.name), ['Moda Kahvesi']);
});
test('an empty related kind moves on to the next one', async () => {
  const db = new Database(':memory:');
  const request = (async (url: any) => new Response(JSON.stringify(decodeURIComponent(String(url)).includes('park in') ? [{ name: 'Deneme Parkı', category: 'leisure', type: 'park', lat: '41', lon: '29' }] : []))) as typeof fetch;
  const walk = await recommendVenues(db, activityById.get('walk')!, 'İstanbul', { local: none, fetch: request, gap: 0 });
  assert.equal(walk.places![0].name, 'Deneme Parkı');
  assert.match(walk.note!, /park/);
});
