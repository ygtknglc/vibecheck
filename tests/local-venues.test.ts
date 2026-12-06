import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { createLocal } from '../server/engine/localVenues';
import { venuesNear, recommendVenues } from '../server/engine/venues';
import { activityById } from '../server/engine/catalog';

// area: name, lat, lon, radius in metres. venue: kind, name, lat, lon, how well known (0-20)
const local = createLocal({
  areas: [['Kadıköy, İstanbul', 40.99, 29.03, 5000], ['Ankara', 39.92, 32.85, 20000]],
  venues: [
    ['park', 'Yoğurtçu Parkı', 40.985, 29.04, 2], ['park', 'Fenerbahçe Parkı', 40.97, 29.04, 6], ['park', 'Uzak Park', 41.2, 29.3, 9],
    ['park', 'Moda Sahil Parkı', 40.98, 29.025, 4], ['park', 'Caddebostan Parkı', 40.965, 29.06, 1],
    ['museum', 'Kadıköy Müzesi', 40.99, 29.02, 3], ['library', 'Ankara Kütüphanesi', 39.93, 32.86, 5],
  ],
});

test('a position becomes the district or city it is in, or nothing when it is far from every area', () => {
  assert.equal(local.nearest(40.99, 29.03), 'Kadıköy, İstanbul');
  assert.equal(local.nearest(40.97, 29.07), 'Kadıköy, İstanbul');
  assert.equal(local.nearest(39.95, 32.8), 'Ankara');
  assert.equal(local.nearest(36.0, 30.0), undefined);
  assert.equal(local.nearest(NaN, 29), undefined);
});
test('an area is found whatever the letters or whether the city is attached', () => {
  for (const name of ['Kadıköy, İstanbul', 'kadikoy, istanbul', ' KADIKÖY, İSTANBUL ']) assert.ok(local.venues('park', name), name);
  assert.ok(local.venues('park', 'Kadıköy', 'İstanbul'));
  assert.equal(local.venues('park', 'Moda'), undefined);
  assert.equal(local.venues('park', 'Bilinmeyen Köy', 'İstanbul'), undefined);
});
test('venues come from inside the area, well known and close ones first', () => {
  const found = local.venues('park', 'Kadıköy, İstanbul')!;
  assert.deepEqual(found.map(v => v.name), ['Moda Sahil Parkı', 'Fenerbahçe Parkı', 'Yoğurtçu Parkı', 'Caddebostan Parkı']);
  assert.ok(found.every(v => Number.isFinite(v.lat) && Number.isFinite(v.lon) && /km$/.test(v.address)));
  assert.equal(local.venues('park', 'Kadıköy, İstanbul', undefined, 2)!.length, 2);
  assert.deepEqual(local.venues('museum', 'Ankara')!, []);
});
test('local places only report kinds that exist, so a gap never rules an idea out', () => {
  const places = local.places('Kadıköy, İstanbul')!;
  assert.equal(places.get('park')!.count, 4);
  assert.deepEqual(places.get('museum')!.names, ['Kadıköy Müzesi']);
  assert.equal(places.has('cinema'), false);
});
test('the local list answers without the network when it has enough', async () => {
  const db = new Database(':memory:'); let calls = 0;
  const request = (async () => { calls++; throw new Error('offline'); }) as any;
  const found = await venuesNear(db, 'park', 'Kadıköy, İstanbul', { fetch: request, local, gap: 0 });
  assert.equal(found!.length, 4); assert.equal(calls, 0);
});
test('a thin local list is kept when the map service is down, an empty one stays unknown', async () => {
  const db = new Database(':memory:'); const down = (async () => { throw new Error('offline'); }) as any;
  assert.deepEqual((await venuesNear(db, 'museum', 'Kadıköy, İstanbul', { fetch: down, local, gap: 0 }))!.map(v => v.name), ['Kadıköy Müzesi']);
  assert.equal(await venuesNear(db, 'cinema', 'Kadıköy, İstanbul', { fetch: down, local, gap: 0 }), undefined);
});
test('a decided idea still gets places from the local list when the map service is down', async () => {
  const db = new Database(':memory:'); const down = (async () => { throw new Error('offline'); }) as any;
  const result = await recommendVenues(db, activityById.get('park-walk')!, 'Kadıköy, İstanbul', { fetch: down, local, gap: 0 });
  assert.equal(result.places!.length, 4);
});
