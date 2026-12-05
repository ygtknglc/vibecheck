import { existsSync } from 'node:fs';
import { photoFor } from '../server/engine/photos';
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../server/engine/catalog';
import { recommend, type Context, type EngineRequest } from '../server/engine/rank';
import { activityIdeas } from '../server/activityIdeas';
import { isIdea } from '../src/lib/linkPlan';

const summer = Date.UTC(2026, 6, 11, 12), winter = Date.UTC(2026, 11, 12, 12);
const base: EngineRequest = { team: 'group', area: 'Kadıköy', people: 4 };
const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const run = (request: Partial<EngineRequest> = {}, context: Partial<Context> = {}, seed = 1) =>
  recommend({ ...base, ...request }, { now: summer, random: seeded(seed), ...context });
const entry = (id: string) => catalog.find(a => a.id === id)!;
const frequency = (id: string, context: Partial<Context>, request: Partial<EngineRequest> = {}) => {
  let hits = 0;
  for (let seed = 1; seed <= 200; seed++) if (run(request, context, seed).ideas.some(i => i.ideaId === id)) hits++;
  return hits;
};

test('the catalog is broad, unique and keeps the old ids', () => {
  assert.ok(catalog.length >= 140, String(catalog.length));
  assert.equal(new Set(catalog.map(a => a.id)).size, catalog.length);
  for (const old of activityIdeas) assert.ok(entry(old.id), old.id);
  for (const a of catalog) assert.ok(a.title.length <= 80 && a.description.length <= 300 && a.min <= a.max && a.teams.length && /^[a-z0-9-]{1,60}$/.test(a.id), a.id);
});
test('every tap combination yields four valid ideas of different categories without breaking hard choices', () => {
  const people = { solo: 1, duo: 2, lovers: 2, group: 4 } as const;
  for (const team of ['solo', 'duo', 'lovers', 'group'] as const) for (const environment of ['Indoor', 'Outdoor', undefined] as const) for (const budget of ['$', '$$', '$$$', undefined] as const) for (const now of [summer, winter]) {
    const result = run({ team, environment, budget, people: people[team] }, { now });
    assert.equal(result.ideas.length, 4);
    assert.equal(new Set(result.ideas.map(i => entry(i.ideaId!).category)).size, 4);
    for (const idea of result.ideas) {
      const a = entry(idea.ideaId!);
      assert.ok(isIdea(idea) && idea.reason, a.id);
      assert.ok(a.teams.includes(team), `${a.id} ${team}`);
      if (environment) assert.ok(a.environment === 'Any' || a.environment === environment, `${a.id} ${environment}`);
      if (budget && !result.note) assert.ok(a.budget <= budget.length, `${a.id} ${budget}`);
    }
  }
});
test('out of season activities are not suggested', () => {
  for (let seed = 1; seed <= 100; seed++) for (const idea of run({ environment: 'Outdoor' }, { now: winter }, seed).ideas) {
    const a = entry(idea.ideaId!);
    assert.ok(!a.seasons || a.seasons.includes('winter'), a.id);
  }
});
test('hidden activities never come back', () => {
  const hidden = new Set(catalog.filter((_, i) => i % 3 === 0).map(a => a.id));
  for (let seed = 1; seed <= 50; seed++) assert.ok(run({}, { hidden }, seed).ideas.every(i => !hidden.has(i.ideaId!)));
});
test('too many people relaxes limits and says so', () => {
  const result = run({ people: 30, budget: '$' });
  assert.equal(result.ideas.length, 4);
  assert.ok(result.note);
});
test('found places rank higher, are named, and missing places are never suggested', () => {
  const places = new Map([['bowling', { count: 3, names: ['Salon A', 'Salon B'] }], ['museum', { count: 0, names: [] }]]);
  const request = { environment: 'Indoor' as const };
  assert.ok(frequency('bowling', { places }, request) > frequency('bowling', {}, request));
  for (let seed = 1; seed <= 200; seed++) {
    for (const idea of run(request, { places }, seed).ideas) {
      assert.notEqual(entry(idea.ideaId!).place, 'museum');
      if (idea.ideaId === 'bowling') { assert.match(idea.reason!, /3/); assert.deepEqual(idea.places, ['Salon A', 'Salon B']); }
    }
  }
});
test('choices of people and of the user change the ranking', () => {
  const quiet = frequency('board-game', {});
  assert.ok(frequency('board-game', { community: new Map([['board-game', { score: 40, accounts: 5 }]]) }) > quiet + 20);
  assert.ok(frequency('board-game', { own: new Map([['board-game', 8]]) }) > quiet + 20);
  const reason = (accounts: number) => {
    for (let seed = 1; seed <= 100; seed++) {
      const found = run({}, { community: new Map([['board-game', { score: 40, accounts }]]) }, seed).ideas.find(i => i.ideaId === 'board-game');
      if (found) return found.reason;
    }
  };
  assert.match(reason(3)!, /sık seçiliyor/);
  assert.doesNotMatch(reason(2)!, /sık seçiliyor/);
});
test('model scores shape the cold start and matter less as choices pile up', () => {
  const semantic = new Map(catalog.map(a => [a.id, a.id === 'board-game' ? 1 : 0]));
  const cold = frequency('board-game', { semantic });
  assert.ok(cold > frequency('board-game', {}) + 20);
  assert.ok(frequency('board-game', { semantic, totalSignals: 500 }) < cold);
});
test('recently shown ideas step back', () => {
  const first = run({}, {}, 7).ideas.map(i => i.ideaId!);
  const again = run({ seen: first }, {}, 7).ideas.map(i => i.ideaId!);
  assert.ok(again.filter(id => first.includes(id)).length <= 1, again.join());
});
test('every activity has a photo shipped with the app', () => {
  for (const a of catalog) assert.ok(existsSync(`public${photoFor(a)}`), `${a.id} ${photoFor(a)}`);
  assert.ok(run().ideas.every(i => i.photo === photoFor(entry(i.ideaId!))));
  assert.equal(photoFor(entry('bowling')), '/ideas/spor-1.jpg');
});
