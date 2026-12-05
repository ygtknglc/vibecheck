import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFile, expiredTimes, mapsUrl, planSeed, voterKey } from '../src/lib/linkPlan';

const idea = { title: 'A, B; C', why: 'x', duration: '2 saat', budget: '$' as const, area: 'Moda', mapsQuery: 'A&B Moda' };

test('voter key is stable per link and survives blocked storage', () => {
  const data = new Map<string, string>();
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
  const key = voterKey('t1', storage);
  assert.match(key, /^[0-9a-f]{32}$/);
  assert.equal(voterKey('t1', storage), key);
  assert.notEqual(voterKey('t2', storage), key);
  const blocked = { getItem: (): string | null => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
  assert.match(voterKey('t3', blocked), /^[0-9a-f]{32}$/);
  assert.equal(voterKey('t3', blocked), voterKey('t3', blocked));
});
test('calendar file uses UTC, two hours and escaped text', () => {
  const file = calendarFile(idea, Date.UTC(2026, 11, 6, 16));
  assert.ok(file.includes('DTSTART:20261206T160000Z\r\n'));
  assert.ok(file.includes('DTEND:20261206T180000Z\r\n'));
  assert.ok(file.includes(String.raw`SUMMARY:A\, B\; C` + '\r\n'));
});
test('maps link encodes the query', () => {
  assert.equal(mapsUrl(idea), 'https://www.google.com/maps/search/?api=1&query=A%26B%20Moda');
});
test('passed candidate times are found before sending', () => {
  assert.deepEqual(expiredTimes([500, 1000, 1500], 1000), [500, 1000]);
  assert.deepEqual(expiredTimes([1500], 1000), []);
});
test('the bored flow choices become an idea request', () => {
  assert.deepEqual(planSeed('Lovers', 'Indoor'), { prompt: 'Sevgilimle ikimiz için kapalı bir yerde yapacak bir şey arıyoruz.', team: 'lovers', people: 2, environment: 'Indoor', lovers: true });
  assert.deepEqual(planSeed('Solo', 'Any'), { prompt: 'Tek başıma yapacak bir şey arıyorum; ortam fark etmez, şaşırt beni.', team: 'solo', people: 1, environment: undefined, lovers: false });
  assert.equal(planSeed('Group', 'Outdoor').people, 4);
  assert.equal(planSeed('Duo', 'Outdoor').people, 2);
});
test('the tapped budget travels with the seed', () => {
  assert.equal(planSeed('Duo', 'Indoor', '$$').budget, '$$');
  assert.equal(planSeed('Duo', 'Indoor').budget, undefined);
});
