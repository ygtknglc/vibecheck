// Framework-independent state machine. A pending write retains its exact payload and ID
// until acknowledged, including when the response is lost after the server commits.
export type SyncStatus = 'loading' | 'saved' | 'saving' | 'offline' | 'error' | 'conflict';
export type RemoteDocument = { value: unknown; revision: number };
export type PendingWrite = { value: unknown; revision: number; requestId: string };
export type LocalDraft = { value: unknown; base: RemoteDocument; pending?: PendingWrite };
export type DocumentSnapshot = {
  value: unknown; status: SyncStatus; dirty: boolean; error?: string;
  remote?: RemoteDocument; savedAt?: number; backupError?: string;
};
export class SyncRequestError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}
export type SyncDependencies = {
  read(): Promise<RemoteDocument>;
  write(write: PendingWrite): Promise<{ revision: number }>;
  readDraft(): LocalDraft | null;
  saveDraft(draft: LocalDraft | null): void;
  online(): boolean;
  id(): string;
  broadcast(): void;
};
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export class DocumentSync {
  private snapshot: DocumentSnapshot;
  private base: RemoteDocument = { value: null, revision: 0 };
  private pending?: PendingWrite;
  private listeners = new Set<() => void>();
  private initialized = false;
  private running?: Promise<void>;
  private reading?: Promise<void>;
  private disposed = false;
  private initial: unknown;
  private observed?: RemoteDocument;
  constructor(initial: unknown, private deps: SyncDependencies) {
    this.initial = initial;
    this.snapshot = { value: initial, status: 'loading', dirty: false };
    try {
      const draft = deps.readDraft();
      if (draft) {
        this.base = draft.base; this.pending = draft.pending;
        this.snapshot = { value: draft.value, status: deps.online() ? 'loading' : 'offline', dirty: true };
      }
    } catch { this.snapshot.backupError = 'Cihazdaki taslak okunamadı; yerel koruma kullanılamıyor.'; }
  }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private emit(patch: Partial<DocumentSnapshot>) {
    if (this.disposed) return;
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener();
  }
  private backup() {
    try {
      this.deps.saveDraft(this.snapshot.dirty ? { value: this.snapshot.value, base: this.base, pending: this.pending } : null);
      if (this.snapshot.backupError) this.emit({ backupError: undefined });
    } catch { this.emit({ backupError: 'Cihaz taslağı saklanamadı. Sunucuya kaydedilene kadar bu sayfayı kapatmayın.' }); }
  }
  async refresh(): Promise<void> {
    if (this.disposed) return;
    if (this.running) { await this.running; return this.refresh(); }
    if (this.reading) return this.reading;
    if (!this.deps.online()) { this.emit({ status: 'offline' }); return; }
    this.reading = (async () => {
      try {
        const remote = await this.deps.read();
        if (this.disposed) return;
        this.initialized = true; this.observed = remote;
        if (this.snapshot.dirty && this.pending) {
          this.emit({ status: 'saving', error: undefined });
        } else if (!this.snapshot.dirty) {
          this.base = remote;
          this.emit({ value: remote.value === null ? this.initial : remote.value, status: 'saved', error: undefined, remote: undefined });
        } else if (equal(remote.value, this.snapshot.value)) {
          this.base = remote; this.pending = undefined;
          this.emit({ dirty: false, status: 'saved', error: undefined, remote: undefined, savedAt: Date.now() }); this.backup();
        } else if (remote.revision !== this.base.revision && !this.pending) {
          this.emit({ status: 'conflict', remote, error: 'Başka bir sekmede farklı bir sürüm kaydedildi. İki sürüm de korunuyor.' });
        } else if (this.snapshot.status !== 'conflict') {
          // A pending request may already be committed: replay its ID before comparing revisions.
          this.emit({ status: 'saving', error: undefined });
        }
      } catch (error) { this.fail(error); }
    })();
    await this.reading; this.reading = undefined;
    if (this.initialized && this.snapshot.dirty && this.snapshot.status === 'saving') await this.save();
  }
  update(next: unknown | ((value: any) => unknown)) {
    if (this.disposed) return;
    const value = typeof next === 'function' ? next(this.snapshot.value) : next;
    this.emit({ value, dirty: true, status: this.snapshot.status === 'conflict' ? 'conflict' : this.deps.online() ? 'saving' : 'offline', error: undefined });
    this.backup();
    if (!this.initialized) { void this.refresh(); return; }
    if (this.snapshot.status !== 'conflict') void this.save();
  }
  private fail(error: unknown) {
    this.emit({ status: this.deps.online() ? 'error' : 'offline', error: error instanceof Error ? error.message : 'İşlem tamamlanamadı.' });
  }
  async save(): Promise<void> {
    if (this.running) return this.running;
    if (!this.initialized || this.snapshot.status === 'conflict' || this.disposed || !this.snapshot.dirty) return;
    if (!this.deps.online()) { this.emit({ status: 'offline' }); return; }
    this.running = (async () => {
      while (this.snapshot.dirty && !this.disposed) {
        const write = this.pending || { value: this.snapshot.value, revision: this.base.revision, requestId: this.deps.id() };
        this.pending = write; this.backup();
        this.emit({ status: 'saving', error: undefined });
        try {
          const result = await this.deps.write(write);
          if (this.disposed) return;
          this.base = { value: write.value, revision: result.revision }; this.pending = undefined;
          const dirty = !equal(this.snapshot.value, write.value);
          this.emit({ dirty, status: dirty ? 'saving' : 'saved', error: undefined, remote: undefined, savedAt: Date.now() });
          this.backup(); this.deps.broadcast();
          if (this.observed && this.observed.revision > result.revision && !equal(this.observed.value, this.snapshot.value)) {
            this.emit({ dirty: true, status: 'conflict', remote: this.observed, error: 'Bu kayıt alındıktan sonra başka bir sekme daha yeni bir sürüm kaydetti.' });
            this.backup(); break;
          }
        } catch (error) {
          if (error instanceof SyncRequestError && error.status === 409) {
            // This write was rejected, so its ID must not be reused for a different payload.
            this.pending = undefined; this.backup();
            try {
              const remote = await this.deps.read();
              this.emit({ status: 'conflict', remote, error: 'Başka bir sekmede farklı bir sürüm kaydedildi. Hangi sürümü kullanacağını seç.' });
            } catch (readError) { this.fail(readError); }
          } else {
            if (error instanceof SyncRequestError && error.status >= 400 && error.status < 500 && error.status !== 429) this.pending = undefined;
            this.backup(); this.fail(error);
          }
          break;
        }
      }
    })();
    await this.running; this.running = undefined;
  }
  async retry() {
    if (this.snapshot.status === 'conflict') return;
    await this.refresh();
    if (this.getSnapshot().status !== 'conflict' && this.snapshot.dirty) await this.save();
  }
  async resolve(choice: 'local' | 'remote') {
    const remote = this.snapshot.remote;
    if (this.snapshot.status !== 'conflict' || !remote) return;
    this.pending = undefined; this.base = remote;
    if (choice === 'remote') {
      this.emit({ value: remote.value === null ? this.initial : remote.value, dirty: false, status: 'saved', remote: undefined, error: undefined }); this.backup();
    } else {
      this.emit({ status: 'saving', remote: undefined, error: undefined }); this.backup(); await this.save();
    }
  }
  connectionChanged() {
    if (!this.deps.online()) this.emit({ status: 'offline' });
    else if (this.snapshot.status !== 'conflict') void this.retry();
  }
  dispose() { this.disposed = true; this.listeners.clear(); }
}
