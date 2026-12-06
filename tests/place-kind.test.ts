import test from 'node:test';
import assert from 'node:assert/strict';
import { kindFor } from '../server/engine/placeKind';
import { placeKinds } from '../server/engine/places';

test('free text maps to a kind of place', () => {
  const cases: Record<string, string> = { 'Kahve': 'cafe', 'kahve molası': 'cafe', 'Yemek': 'restaurant', 'Akşam yemeği': 'restaurant', 'Film': 'cinema', 'Yürüyüş': 'park', 'Gün batımı': 'viewpoint', 'Bowling': 'bowling', 'Oyun gecesi': 'billiards', 'Bir şeyler içelim': 'cafe', 'Halı saha maçı': 'pitch', 'müze gezisi': 'museum', 'Plaja gidelim': 'beach' };
  for (const [text, kind] of Object.entries(cases)) assert.equal(kindFor(text), kind, text);
});
test('unknown text still gets a sensible kind', () => {
  assert.ok(placeKinds[kindFor('xyzzy')]);
  assert.ok(placeKinds[kindFor('')]);
});
