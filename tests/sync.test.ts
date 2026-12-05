import test from 'node:test';
import assert from 'node:assert/strict';
import { DocumentSync, SyncRequestError, type LocalDraft, type PendingWrite, type RemoteDocument } from '../src/lib/documentSync';
import { MutationSync, type QueuedMutation } from '../src/lib/mutationSync';

const clone = <T>(value: T): T => structuredClone(value);
function fixture(initial: unknown = { city: 'İstanbul' }) {
  let remote: RemoteDocument = { value: initial, revision: 1 };
  let draft: LocalDraft | null = null;
  let online = true;
  let failWrite = false;
  let loseResponse = false;
  let backupFail = false;
  let calls = 0;
  let counter = 0;
  let held: Promise<void> | undefined;
  const receipts = new Map<string, { revision: number }>();
  const create = () => new DocumentSync(initial, {
    read: async () => clone(remote),
    write: async (write: PendingWrite) => {
      calls++;
      if (held) await held;
      if (failWrite) throw new SyncRequestError('Network unavailable');
      const receipt = receipts.get(write.requestId); if (receipt) return receipt;
      if (write.revision !== remote.revision) throw new SyncRequestError('Conflict', 409);
      remote = { value: clone(write.value), revision: remote.revision + 1 };
      const result = { revision: remote.revision }; receipts.set(write.requestId, result);
      if (loseResponse) { loseResponse = false; throw new SyncRequestError('Response lost'); }
      return result;
    },
    readDraft: () => clone(draft),
    saveDraft: value => { if (backupFail) throw new Error('Quota'); draft = clone(value); },
    online: () => online, id: () => `request-${++counter}`, broadcast: () => {},
  });
  return { create, get remote() { return remote; }, set remote(value) { remote = value; }, get draft() { return draft; }, get calls() { return calls; },
    set online(value: boolean) { online = value; }, set failWrite(value: boolean) { failWrite = value; }, set loseResponse(value: boolean) { loseResponse = value; }, set backupFail(value: boolean) { backupFail = value; }, set held(value: Promise<void> | undefined) { held = value; } };
}
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('loading does not write initial defaults back to the server', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh();
  assert.equal(doc.getSnapshot().status, 'saved'); assert.equal(f.calls, 0);
});
test('offline edits persist across a document instance/reload and save on reconnect', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh(); f.online = false;
  doc.update({ city: 'Ankara' });
  assert.equal(doc.getSnapshot().status, 'offline'); assert.deepEqual(f.draft?.value, { city: 'Ankara' });
  doc.dispose(); const restored = f.create(); f.online = true; await restored.retry();
  assert.deepEqual(f.remote.value, { city: 'Ankara' }); assert.equal(f.draft, null);
  assert.equal(restored.getSnapshot().status, 'saved');
});
test('a failed write remains editable and retry saves the newest local changes', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh(); f.failWrite = true;
  doc.update({ city: 'İzmir' }); await doc.save();
  assert.equal(doc.getSnapshot().status, 'error'); doc.update({ city: 'Bursa' }); await doc.save();
  f.failWrite = false; await doc.retry();
  assert.deepEqual(f.remote.value, { city: 'Bursa' }); assert.equal(doc.getSnapshot().dirty, false);
});
test('edits while a request is in flight are serialized and the newest value wins', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh();
  let release!: () => void; f.held = new Promise<void>(resolve => { release = resolve; });
  doc.update({ city: 'İzmir' }); doc.update({ city: 'Bursa' });
  release(); await doc.save();
  assert.deepEqual(f.remote.value, { city: 'Bursa' }); assert.equal(f.remote.revision, 3);
});
test('conflict never silently overwrites local draft or remote data', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh(); f.online = false;
  doc.update({ city: 'İzmir' }); f.remote = { value: { city: 'Ankara' }, revision: 2 }; f.online = true;
  await doc.retry();
  assert.equal(doc.getSnapshot().status, 'conflict'); assert.deepEqual(doc.getSnapshot().value, { city: 'İzmir' });
  assert.deepEqual(f.remote.value, { city: 'Ankara' });
  await doc.resolve('local'); assert.deepEqual(f.remote.value, { city: 'İzmir' }); assert.equal(f.remote.revision, 3);
});
test('choosing server version updates the view and removes the local pending draft', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh(); f.online = false;
  doc.update({ city: 'İzmir' }); f.remote = { value: { city: 'Ankara' }, revision: 2 }; f.online = true;
  await doc.retry(); await doc.resolve('remote');
  assert.deepEqual(doc.getSnapshot().value, { city: 'Ankara' }); assert.equal(f.draft, null);
});
test('a lost response followed by more edits replays the original ID instead of duplicating writes', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh(); f.loseResponse = true;
  doc.update({ city: 'İzmir' }); await doc.save();
  assert.equal(f.remote.revision, 2); f.online = false; doc.update({ city: 'Bursa' }); f.online = true;
  await doc.retry(); assert.deepEqual(f.remote.value, { city: 'Bursa' }); assert.equal(f.remote.revision, 3);
});
test('a newer remote edit after a lost response is still reported as a conflict', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh(); f.loseResponse = true;
  doc.update({ city: 'İzmir' }); await doc.save();
  f.remote = { value: { city: 'Ankara' }, revision: 3 }; await doc.retry();
  assert.equal(doc.getSnapshot().status, 'conflict'); assert.deepEqual(f.remote.value, { city: 'Ankara' });
});
test('unavailable browser storage is reported and never masquerades as a backed-up draft', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh(); f.online = false; f.backupFail = true;
  doc.update({ city: 'İzmir' }); assert.ok(doc.getSnapshot().backupError); assert.equal(doc.getSnapshot().dirty, true);
});
test('an edit before initial load is preserved without overwriting an unseen remote version', async () => {
  const f = fixture(); const doc = f.create(); doc.update({ city: 'İzmir' });
  await tick(); assert.deepEqual(doc.getSnapshot().value, { city: 'İzmir' });
  assert.equal(doc.getSnapshot().status, 'conflict'); assert.deepEqual(f.remote.value, { city: 'İstanbul' });
  await doc.resolve('local'); assert.deepEqual(f.remote.value, { city: 'İzmir' });
});
test('repeated remote changes during conflict resolution trigger another conflict', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh(); f.online = false;
  doc.update({ city: 'İzmir' }); f.remote = { value: { city: 'Ankara' }, revision: 2 }; f.online = true; await doc.retry();
  f.remote = { value: { city: 'Bursa' }, revision: 3 }; await doc.resolve('local');
  assert.equal(doc.getSnapshot().status, 'conflict'); assert.deepEqual(f.remote.value, { city: 'Bursa' });
});

test('failed mutations retain identity across reload and a successful retry clears only that operation', async () => {
  let saved: QueuedMutation[] = []; let online = false; const committed: string[] = []; const ids: string[] = [];
  const make = () => new MutationSync({
    read: () => clone(saved), persist: values => { saved = clone(values); }, online: () => online, id: () => 'unique-id',
    send: async op => { ids.push(op.id); return { success: true }; }, changed: () => {}, committed: op => { committed.push(op.id); },
  });
  const queue = make(); await assert.rejects(queue.submit('/api/squads', { name: 'My group' }));
  assert.equal(saved.length, 1); online = true;
  const restored = make(); await restored.retry('unique-id');
  assert.deepEqual(ids, ['unique-id']); assert.deepEqual(committed, ['unique-id']); assert.equal(saved.length, 0);
});
test('duplicate submission shares one in-flight request, while validation errors leave form data untouched', async () => {
  let sends = 0; let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  const queue = new MutationSync({ read: () => [], persist: () => {}, online: () => true, id: () => 'unique-id',
    send: async () => { sends++; await wait; throw new SyncRequestError('Invalid dates', 400); }, committed: () => assert.fail('Must not clear form'), changed: () => {},
  });
  const first = queue.submit('/api/squads/x/action', { action: 'availability' });
  const second = queue.submit('/api/squads/x/action', { action: 'availability' });
  release(); await Promise.all([assert.rejects(first), assert.rejects(second)]);
  assert.equal(sends, 1); assert.equal(queue.operations[0].status, 'rejected');
  assert.equal(queue.operations[0].error, 'Invalid dates');
  queue.dismissRejected('unique-id'); assert.equal(queue.operations.length, 0);
});

test('reverting to the original value after a lost response still reconciles the pending write', async () => {
  const f = fixture(); const doc = f.create(); await doc.refresh(); f.failWrite = true;
  doc.update({ city: 'İzmir' }); await doc.save(); f.online = false; doc.update({ city: 'İstanbul' });
  f.failWrite = false; f.online = true; await doc.retry();
  assert.deepEqual(f.remote.value, { city: 'İstanbul' }); assert.equal(f.remote.revision, 3);
  assert.equal(doc.getSnapshot().dirty, false);
});

test('copied sessionStorage cannot make two live tabs overwrite the same local draft', async () => {
  const { acquireTabLease } = await import('../src/lib/tabLease');
  const held = new Set<string>();
  const locks = { async request(name: string, _options: unknown, callback: (lock: unknown | null) => Promise<void>) {
    if (held.has(name)) return callback(null);
    held.add(name); try { await callback({ name }); } finally { held.delete(name); }
  } };
  const storage = () => { let value = 'original-tab'; return { getItem: () => value, setItem: (_key: string, next: string) => { value = next; } }; };
  const original = await acquireTabLease(storage(), locks, () => 'new-tab');
  const duplicate = await acquireTabLease(storage(), locks, () => 'duplicate-tab');
  assert.equal(original.id, 'original-tab'); assert.equal(duplicate.id, 'duplicate-tab');
  original.release(); duplicate.release(); await tick();
  const reloaded = await acquireTabLease(storage(), locks, () => 'unneeded-id');
  assert.equal(reloaded.id, 'original-tab'); reloaded.release();
});
