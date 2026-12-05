export type TabLease = { id: string; release(): void };
type Locks = { request(name: string, options: { ifAvailable: boolean }, callback: (lock: unknown | null) => Promise<void>): Promise<unknown> };
// Duplicating a browser tab copies sessionStorage. Holding an origin-scoped Web Lock
// distinguishes that copy from a reload, so two live tabs cannot share a draft slot.
export async function acquireTabLease(storage: Pick<Storage, 'getItem' | 'setItem'>, locks: Locks | undefined, randomId: () => string): Promise<TabLease> {
  let candidate: string;
  try { candidate = storage.getItem('vibe-tab') || randomId(); } catch { candidate = randomId(); }
  const claim = (id: string) => new Promise<TabLease | null>((resolve, reject) => {
    locks!.request(`vibe-tab:${id}`, { ifAvailable: true }, async lock => {
      if (!lock) { resolve(null); return; }
      await new Promise<void>(release => resolve({ id, release }));
    }).catch(reject);
  });
  let lease: TabLease;
  if (locks) {
    // A held lock belongs to another live document, not a tab that is reloading.
    lease = await claim(candidate) || await claim(randomId()) || { id: randomId(), release() {} };
  } else {
    // Storage-only environments use tab-local sessionStorage for drafts.
    lease = { id: candidate, release() {} };
  }
  try { storage.setItem('vibe-tab', lease.id); } catch {}
  return lease;
}
