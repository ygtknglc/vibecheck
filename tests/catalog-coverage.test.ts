import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../server/engine/catalog';
import { placeKinds } from '../server/engine/places';

const teams = ['solo', 'duo', 'lovers', 'group'] as const;
const seasons = ['winter', 'spring', 'summer', 'autumn'] as const;

test('the catalog is large and every place kind it names exists', () => {
  assert.ok(catalog.length >= 195, String(catalog.length));
  for (const a of catalog) if (a.place) assert.ok(placeKinds[a.place], `${a.id} ${a.place}`);
});
test('every category, budget and environment has depth', () => {
  for (const category of new Set(catalog.map(a => a.category))) assert.ok(catalog.filter(a => a.category === category).length >= 15, category);
  for (const budget of [1, 2, 3]) assert.ok(catalog.filter(a => a.budget === budget).length >= (budget === 3 ? 30 : 40), `budget ${budget}`);
  for (const environment of ['Indoor', 'Outdoor']) assert.ok(catalog.filter(a => a.environment === environment || a.environment === 'Any').length >= 80, environment);
});
test('every team has plenty to do in every season, also on a tight budget indoors', () => {
  for (const team of teams) for (const season of seasons) {
    const open = catalog.filter(a => a.teams.includes(team) && (!a.seasons || a.seasons.includes(season)));
    assert.ok(open.length >= 80, `${team} ${season} ${open.length}`);
    assert.ok(open.filter(a => a.budget === 1 && a.environment !== 'Outdoor').length >= 15, `cheap indoor ${team} ${season}`);
  }
});
test('about half of the ideas point to a real kind of place and the places are varied', () => {
  assert.ok(catalog.filter(a => a.place).length >= catalog.length * 0.4);
  assert.ok(new Set(catalog.flatMap(a => a.place ? [a.place] : [])).size >= 24);
});
