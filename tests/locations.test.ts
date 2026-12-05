import test from 'node:test';
import assert from 'node:assert/strict';
import { places, searchPlaces } from '../src/lib/locations';

test('districts and cities are found however they are typed', () => {
  assert.equal(searchPlaces('kadik')[0], 'Kadıköy, İstanbul');
  assert.equal(searchPlaces('KADIKÖY')[0], 'Kadıköy, İstanbul');
  assert.equal(searchPlaces('izm')[0], 'İzmir');
  assert.equal(searchPlaces('uskudar')[0], 'Üsküdar, İstanbul');
  assert.ok(searchPlaces('istanbul').length <= 8);
  assert.equal(searchPlaces('istanbul')[0], 'İstanbul');
  assert.deepEqual(searchPlaces('  '), []);
  assert.deepEqual(searchPlaces('zzzz'), []);
  assert.equal(places.filter(p => p.endsWith(', İstanbul')).length, 39);
  assert.equal(places.filter(p => !p.includes(',')).length, 81);
});
