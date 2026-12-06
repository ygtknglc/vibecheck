import test from 'node:test';
import assert from 'node:assert/strict';
import { newId } from '../src/lib/uuid';

const shape = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('newId works when crypto.randomUUID is missing (http LAN pages)', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis.crypto, 'randomUUID');
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true });
  try {
    const a = newId(), b = newId();
    assert.match(a, shape);
    assert.notEqual(a, b);
  } finally {
    if (original) Object.defineProperty(globalThis.crypto, 'randomUUID', original);
  }
});

test('newId uses randomUUID when available', () => {
  assert.match(newId(), shape);
});
