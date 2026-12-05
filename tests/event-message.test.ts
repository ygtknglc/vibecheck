import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEventMessage } from '../src/lib/eventMessage';

test('a shared event message becomes card data, ordinary chat stays text', () => {
  assert.deepEqual(parseEventMessage('Takılmaca — 22.08.2027 22:22:00 — 22.sokak'), { title: 'Takılmaca', date: new Date(2027, 7, 22, 22, 22), location: '22.sokak', map: undefined });
  const mapped = parseEventMessage('Park — günü — 01.09.2027 09:05:00 — Moda\nhttps://www.google.com/maps/search/?api=1&query=40.98,29.02')!;
  assert.equal(mapped.title, 'Park — günü');
  assert.equal(mapped.map, 'https://www.google.com/maps/search/?api=1&query=40.98,29.02');
  assert.equal(parseEventMessage('Yarın gelir misin?'), undefined);
  assert.equal(parseEventMessage('A — 22.08.2027 22:22:00 — B\nhttps://example.test/'), undefined);
});
