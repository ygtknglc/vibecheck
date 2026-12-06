import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { places } from '../src/lib/locations';
import { placeKinds } from '../server/engine/places';
import { bundled } from '../server/engine/localVenues';

// The list is built by npm run venues:build; without it the app falls back to the map service.
const file = 'server/engine/data/venues.json';
const data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { areas: [], venues: [] };
const built = { skip: existsSync(file) ? false : 'venues.json has not been built' };

test('the shipped venue list is well formed and inside Turkey', built, () => {
  assert.ok(data.venues.length >= 300, String(data.venues.length));
  for (const [kind, name, lat, lon, fame] of data.venues) {
    assert.ok(placeKinds[kind], kind);
    assert.ok(typeof name === 'string' && name.length > 1 && name.length <= 80 && !/^Q\d+$/.test(name), name);
    assert.ok(lat > 35.5 && lat < 42.5 && lon > 25.5 && lon < 45, `${name} ${lat},${lon}`);
    assert.ok(fame >= 0 && fame <= 20, name);
  }
});
test('every area of the location picker has a centre', built, () => {
  const known = new Set(data.areas.map((a: any[]) => a[0]));
  assert.deepEqual(places.filter(place => !known.has(place)), []);
  for (const [, lat, lon, radius] of data.areas) assert.ok(lat > 35.5 && lat < 42.5 && lon > 25.5 && lon < 45 && radius >= 1000);
});
test('the biggest city and its busiest districts have real places of many kinds', built, async () => {
  const local = await bundled();
  const kinds = [...local.places('İstanbul')!.keys()];
  assert.ok(kinds.length >= 4, kinds.join());
  for (const district of ['Kadıköy, İstanbul', 'Beşiktaş, İstanbul', 'Fatih, İstanbul', 'Üsküdar, İstanbul']) assert.ok(local.places(district)!.size >= 2, district);
  assert.ok(local.venues('museum', 'Fatih, İstanbul')!.length >= 3);
  assert.equal(local.nearest(41.0082, 28.9784), 'Fatih, İstanbul');
});
