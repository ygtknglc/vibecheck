import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEventMessage, parseSharedPost, previewText, mapPoint, eventMessage } from '../src/lib/eventMessage';

test('a shared event message becomes card data, ordinary chat stays text', () => {
  assert.deepEqual(parseEventMessage('Takılmaca — 22.08.2027 22:22:00 — 22.sokak'), { title: 'Takılmaca', date: new Date(2027, 7, 22, 22, 22), location: '22.sokak', map: undefined });
  const mapped = parseEventMessage('Park — günü — 01.09.2027 09:05:00 — Moda\nhttps://www.google.com/maps/search/?api=1&query=40.98,29.02')!;
  assert.equal(mapped.title, 'Park — günü');
  assert.equal(mapped.map, 'https://www.google.com/maps/search/?api=1&query=40.98,29.02');
  assert.equal(parseEventMessage('Yarın gelir misin?'), undefined);
  assert.equal(parseEventMessage('A — 22.08.2027 22:22:00 — B\nhttps://example.test/'), undefined);
});

test('a call shared from the feed reads as a card, with its map point', () => {
  const post = parseSharedPost('Akıştan bir çağrı · @ada\nKonsol gecesi\nFatih Rehberlik Merkezi · 7 Ara 18:00 · Herkes gelebilir\nhttps://www.google.com/maps/search/?api=1&query=41.01,28.95')!;
  assert.deepEqual([post.kind, post.author, post.title, post.location, post.when, post.lookingFor], ['call', 'ada', 'Konsol gecesi', 'Fatih Rehberlik Merkezi', '7 Ara 18:00', 'Herkes gelebilir']);
  assert.deepEqual([post.date!.getDate(), post.date!.getMonth()], [7, 11]);
  assert.deepEqual(mapPoint(post.map), { lat: 41.01, lon: 28.95 });
});

test('long calls, memories and event announcements are understood too', () => {
  const long = parseSharedPost('Akıştan bir çağrı · @ada\nİlk satır\nikinci satır\nModa · 20.11.2027 18:00:00 · Arkadaşlarım')!;
  assert.equal(long.title, 'İlk satır\nikinci satır');
  assert.equal(long.date!.getFullYear(), 2027);
  assert.equal(long.map, undefined);
  const memory = parseSharedPost('Akıştan bir anı · @ada\nSahil günü\n2026-11-20 · Caddebostan')!;
  assert.deepEqual([memory.kind, memory.title, memory.location, memory.date!.getDate()], ['memory', 'Sahil günü', 'Caddebostan', 20]);
  assert.equal(parseSharedPost('selam nasılsın'), undefined);
  assert.equal(previewText('Akıştan bir anı · @ada\nSahil günü\n2026-11-20 · '), 'Anı · Sahil günü');
  assert.equal(previewText('selam'), 'selam');
});

test('a plan written by the app reads back as an event', () => {
  const at = new Date(2027, 10, 20, 19, 0).getTime();
  const event = parseEventMessage(eventMessage('Bowling', at, 'Moda Bowling', { lat: 40.98, lon: 29.02 }))!;
  assert.deepEqual([event.title, event.location, event.date.getTime()], ['Bowling', 'Moda Bowling', at]);
  assert.deepEqual(mapPoint(event.map), { lat: 40.98, lon: 29.02 });
});
