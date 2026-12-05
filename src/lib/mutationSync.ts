import { SyncRequestError } from './documentSync';
export type QueuedMutation = { id: string; url: string; method?: 'POST' | 'DELETE'; body: object; formKey?: string; formValue?: unknown; status: 'saving' | 'error' | 'offline' | 'rejected'; error?: string };
export type MutationDependencies = {
  read(): QueuedMutation[]; persist(operations: QueuedMutation[]): void;
  online(): boolean; id(): string;
  send(operation: QueuedMutation): Promise<unknown>;
  formSnapshot?(key: string): unknown;
  committed(operation: QueuedMutation): void;
  changed(): void;
};
export class MutationSync {
  operations: QueuedMutation[] = [];
  backupError?: string;
  private flights = new Map<string, Promise<unknown>>();
  constructor(private deps: MutationDependencies) {
    try { this.operations = deps.read().map(o => o.status === 'rejected' ? o : ({ ...o, status: 'error', error: 'Önceki oturumdan kalan işlem. Aynı istek kimliğiyle güvenle tekrar deneyebilirsin.' })); }
    catch { this.backupError = 'Bekleyen işlemler cihazdan okunamadı.'; }
  }
  private persist() {
    try { this.deps.persist(this.operations); this.backupError = undefined; }
    catch { this.backupError = 'İşlem taslağı cihazda saklanamadı. Sonuç kesinleşene kadar sayfayı kapatmayın.'; }
    this.deps.changed();
  }
  async submit<T>(url: string, body: object, formKey?: string, method: 'POST' | 'DELETE' = 'POST'): Promise<T> {
    let operation = this.operations.find(o => o.status !== 'rejected' && o.url === url && (o.method || 'POST') === method && JSON.stringify(o.body) === JSON.stringify(body));
    if (!operation) {
      operation = { id: this.deps.id(), url, method, body, formKey, formValue: formKey ? this.deps.formSnapshot?.(formKey) : undefined, status: 'saving' };
      this.operations = [...this.operations, operation]; this.persist();
    }
    return this.retry(operation.id) as Promise<T>;
  }
  dismissRejected(id: string) {
    this.operations = this.operations.filter(o => o.id !== id || o.status !== 'rejected'); this.persist();
  }
  async retry(id: string): Promise<unknown> {
    if (this.flights.has(id)) return this.flights.get(id);
    const operation = this.operations.find(o => o.id === id);
    if (!operation) return;
    if (operation.status === 'rejected') throw new SyncRequestError(operation.error || 'İşlem reddedildi.', 400);
    if (!this.deps.online()) {
      operation.status = 'offline'; operation.error = 'İşlem henüz sunucuya gönderilemedi. Bağlantı gelince Tekrar dene düğmesini kullan.'; this.persist();
      throw new SyncRequestError(operation.error);
    }
    operation.status = 'saving'; operation.error = undefined; this.persist();
    const flight = (async () => {
      try {
        const data = await this.deps.send(operation);
        this.operations = this.operations.filter(o => o.id !== id); this.persist();
        try { this.deps.committed(operation); }
        catch { this.backupError = 'İşlem sunucuya kaydedildi, ancak ekran yenilenemedi. Sayfayı yenileyin.'; this.deps.changed(); }
        return data;
      } catch (error) {
        const definitive = error instanceof SyncRequestError && error.status >= 400 && error.status < 500 && error.status !== 429 && error.status !== 401;
        if (definitive) { operation.status = 'rejected'; operation.error = error.message; }
        else { operation.status = this.deps.online() ? 'error' : 'offline'; operation.error = error instanceof Error ? error.message : 'İşlem tamamlanamadı.'; }
        this.persist(); throw error;
      }
    })();
    this.flights.set(id, flight);
    try { return await flight; } finally { this.flights.delete(id); }
  }
}
