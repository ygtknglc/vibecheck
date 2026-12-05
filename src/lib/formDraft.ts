export class FormDraft<T extends Record<string, string>> {
  private value: T;
  private listeners = new Set<() => void>();
  constructor(private initial: T, private storage: { read(): T | null; write(value: T | null): void }, private failed: () => void) {
    try { this.value = { ...initial, ...storage.read() }; } catch { this.value = initial; failed(); }
  }
  hasChanges = () => JSON.stringify(this.value) !== JSON.stringify(this.initial);
  getSnapshot = () => this.value;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  update = (value: T) => {
    this.value = value;
    try { this.storage.write(value); } catch { this.failed(); }
    for (const listener of this.listeners) listener();
  };
  reset = () => {
    this.value = { ...this.initial };
    try { this.storage.write(null); } catch { this.failed(); }
    for (const listener of this.listeners) listener();
  };
}
