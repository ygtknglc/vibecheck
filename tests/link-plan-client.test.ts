import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarFile, expiredTimes, isClassicUI, mapsUrl, voterKey } from '../src/lib/linkPlan';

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
test('old interface opens only for the flag or a group invite link', () => {
  assert.equal(isClassicUI('', undefined), false);
  assert.equal(isClassicUI('?join=abc', undefined), true);
  assert.equal(isClassicUI('', 'true'), true);
});
test('passed candidate times are found before sending', () => {
  assert.deepEqual(expiredTimes([500, 1000, 1500], 1000), [500, 1000]);
  assert.deepEqual(expiredTimes([1500], 1000), []);
});
