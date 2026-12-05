import { acquireTabLease, type TabLease } from "../lib/tabLease";
import { MutationSync } from "../lib/mutationSync";
import { FormDraft } from "../lib/formDraft";
import { setMutationClient } from "./api";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { DocumentSync, type LocalDraft } from '../lib/documentSync';
import { requestJSON } from '../lib/http';

const draftStorage = () => navigator.locks ? localStorage : sessionStorage;

const labels: Record<string, string> = { preferences: 'Tercihler', events: 'Etkinlikler', locations: 'Rota noktaları', memories: 'Anı albümleri', chat: 'Sohbet taslağı' };
export class SyncManager {
  documents = new Map<string, DocumentSync>();
  private listeners = new Set<() => void>();
  private version = 0;
  readonly tabId: string;
  readonly mutations: MutationSync;
  private forms = new Map<string, FormDraft<any>>();
  formError?: string;
  constructor(readonly userId: number, tabId?: string) {
    try {
      this.tabId = tabId || sessionStorage.getItem('vibe-tab') || crypto.randomUUID();
      sessionStorage.setItem('vibe-tab', this.tabId);
    } catch { this.tabId = tabId || crypto.randomUUID(); this.formError = 'Sekme kimliği saklanamadı. Yenilemeden önce taslaklarını indir veya kopyala.'; }
    const queueKey = `vibe-mutations:${userId}:${this.tabId}`;
    this.mutations = new MutationSync({
      read: () => JSON.parse(draftStorage().getItem(queueKey) || '[]'),
      persist: operations => { if (operations.length) draftStorage().setItem(queueKey, JSON.stringify(operations)); else draftStorage().removeItem(queueKey); },
      online: () => navigator.onLine,
      id: () => crypto.randomUUID(),
      send: operation => requestJSON(operation.url, { method: operation.method || 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': operation.id }, body: JSON.stringify(operation.body) }),
      changed: this.changed,
      formSnapshot: key => this.forms.get(key)?.getSnapshot(),
      committed: operation => {
        if (operation.formKey) {
          const form = this.forms.get(operation.formKey);
          if (form && JSON.stringify(form.getSnapshot()) === JSON.stringify(operation.formValue)) form.reset();
          else if (!form) {
            const key = `vibe-form:${userId}:${this.tabId}:${operation.formKey}`;
            try { if (JSON.stringify(JSON.parse(draftStorage().getItem(key) || 'null')) === JSON.stringify(operation.formValue)) draftStorage().removeItem(key); } catch {}
          }
        }
        window.dispatchEvent(new CustomEvent('mutation-committed', { detail: operation }));
        if (operation.url.endsWith('/memory') || operation.url.endsWith('/complete') || operation.url.endsWith('/attendance') || operation.url.endsWith('/action') || operation.url.startsWith('/api/media/')) this.refresh();
      },
    });
  }
  form<T extends Record<string, string>>(key: string, initial: T): FormDraft<T> {
    let form = this.forms.get(key);
    if (!form) {
      const storageKey = `vibe-form:${this.userId}:${this.tabId}:${key}`;
      form = new FormDraft(initial, {
        read: () => JSON.parse(draftStorage().getItem(storageKey) || 'null'),
        write: value => { if (value) draftStorage().setItem(storageKey, JSON.stringify(value)); else draftStorage().removeItem(storageKey); },
      }, () => { this.formError = 'Form taslağı cihazda saklanamadı. Bu sayfayı kapatmadan verilerini kopyala.'; queueMicrotask(this.changed); });
      form.subscribe(this.changed);
      this.forms.set(key, form);
    }
    return form;
  }
  hasFormDrafts() { return [...this.forms.values()].some(form => form.hasChanges()); }
  getVersion = () => this.version;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private changed = () => { this.version++; for (const listener of this.listeners) listener(); };
  get(key: string, initial: unknown) {
    let document = this.documents.get(key);
    if (!document) {
      const storageKey = `vibe-draft:${this.userId}:${this.tabId}:${key}`;
      document = new DocumentSync(initial, {
        read: () => requestJSON(`/api/state/${key}`),
        write: write => requestJSON(`/api/state/${key}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': write.requestId }, body: JSON.stringify({ value: write.value, revision: write.revision }) }),
        online: () => navigator.onLine,
        id: () => crypto.randomUUID(),
        readDraft: () => { const raw = draftStorage().getItem(storageKey); return raw ? JSON.parse(raw) as LocalDraft : null; },
        saveDraft: draft => { if (draft) draftStorage().setItem(storageKey, JSON.stringify(draft)); else draftStorage().removeItem(storageKey); },
        broadcast: () => { try { localStorage.setItem(`vibe-sync:${this.userId}`, JSON.stringify({ key, tabId: this.tabId, at: crypto.randomUUID() })); } catch {} },
      });
      document.subscribe(this.changed);
      this.documents.set(key, document);
    }
    return document;
  }
  dirty() { return this.mutations.operations.some(o => o.status !== 'rejected') || [...this.documents.values()].some(d => d.getSnapshot().dirty); }
  async flush() { await Promise.all([...this.documents.values()].map(d => d.retry())); return !this.dirty(); }
  refresh() { for (const doc of this.documents.values()) void doc.refresh(); }
  connectionChanged() { for (const doc of this.documents.values()) doc.connectionChanged(); this.changed(); }
  dispose() { for (const doc of this.documents.values()) doc.dispose(); this.listeners.clear(); }
}
const Context = createContext<SyncManager | null>(null);
export function useSyncManager() {
  const manager = useContext(Context);
  if (!manager) throw new Error('Kayıt sistemi için giriş yapılmalı.');
  return manager;
}
export function useFormDraft<T extends Record<string, string>>(key: string, initial: T) {
  const manager = useSyncManager();
  const form = useMemo(() => manager.form(key, initial), [manager, key]);
  const value = useSyncExternalStore(form.subscribe, form.getSnapshot);
  return { value, update: form.update, reset: form.reset, key };
}
export function SyncProvider({ userId, children }: { userId: number; children: ReactNode }) {
  const [lease, setLease] = useState<TabLease | null>(null);
  const [error, setError] = useState('');
  const leasePromise = useRef<Promise<TabLease> | null>(null);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    if (!leasePromise.current) {
      let storage: Pick<Storage, 'getItem' | 'setItem'>;
      try { storage = sessionStorage; } catch { storage = { getItem: () => null, setItem() {} }; }
      leasePromise.current = acquireTabLease(storage, navigator.locks, () => crypto.randomUUID());
    }
    leasePromise.current.then(value => { if (active.current) setLease(value); })
      .catch(() => { if (active.current) setError('Sekme taslak alanı hazırlanamadı. Sayfayı yenileyerek tekrar deneyin.'); });
    return () => {
      active.current = false;
      queueMicrotask(() => { if (!active.current) void leasePromise.current?.then(value => value.release()).catch(() => {}); });
    };
  }, []);
  if (!lease) return <main className="min-h-screen grid place-items-center"><p role="status">{error || 'Güvenli taslak alanı hazırlanıyor…'}</p></main>;
  return <ActiveSyncProvider userId={userId} tabId={lease.id}>{children}</ActiveSyncProvider>;
}
function ActiveSyncProvider({ userId, tabId, children }: { userId: number; tabId: string; children: ReactNode }) {
  const [manager] = useState(() => new SyncManager(userId, tabId));
  const active = useRef(false);
  useLayoutEffect(() => { setMutationClient(manager.mutations); return () => setMutationClient(undefined); }, [manager]);
  useEffect(() => {
    active.current = true;
    const online = () => manager.connectionChanged();
    const focus = () => manager.refresh();
    const storage = (event: StorageEvent) => { if (event.key === `vibe-sync:${userId}`) manager.refresh(); };
    const beforeUnload = (event: BeforeUnloadEvent) => { if (manager.dirty()) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('online', online); window.addEventListener('offline', online);
    window.addEventListener('focus', focus); window.addEventListener('storage', storage); window.addEventListener('beforeunload', beforeUnload);
    const timer = setInterval(() => { if (!document.hidden && navigator.onLine) manager.refresh(); }, 15000);
    return () => {
      active.current = false;
      window.removeEventListener('online', online); window.removeEventListener('offline', online);
      window.removeEventListener('focus', focus); window.removeEventListener('storage', storage); window.removeEventListener('beforeunload', beforeUnload);
      clearInterval(timer);
      queueMicrotask(() => { if (!active.current) manager.dispose(); });
    };
  }, [manager, userId]);
  return <Context.Provider value={manager}><SyncStatusPanel />{children}</Context.Provider>;
}
function SyncStatusPanel() {
  const manager = useSyncManager();
  useSyncExternalStore(manager.subscribe, manager.getVersion);
  const [expanded, setExpanded] = useState(false);
  const [comparison, setComparison] = useState<string | null>(null);
  const entries = [...manager.documents.entries()].map(([key, document]) => ({ key, document, ...document.getSnapshot() }));
  const problems = entries.filter(e => ['error', 'conflict', 'offline'].includes(e.status) || e.backupError);
  const saving = entries.some(e => e.status === 'saving');
  const loading = entries.some(e => e.status === 'loading');
  const offline = !navigator.onLine;
  const operations = manager.mutations.operations;
  const mutationProblems = operations.some(o => o.status !== 'saving') || manager.mutations.backupError || manager.formError;
  const status = offline ? 'Bağlantı yok' : (problems.length || mutationProblems) ? 'Kayıt kontrolü gerekiyor' : (saving || operations.some(o => o.status === 'saving')) ? 'Kaydediliyor…' : loading ? 'Veriler yükleniyor…' : 'Kaydedildi';
  const download = (key: string, value: unknown) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = `vibecheck-${key}-taslak.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <aside aria-label="Kayıt durumu" className={`save-status-bar ${problems.length||mutationProblems||offline?'needs-attention':''} sticky top-0 z-[190] bg-navy-900/95 border-b border-white/10 px-4 backdrop-blur-xl`}>
    <div className="flex justify-between items-center gap-3 max-w-3xl mx-auto">
      <p role="status" aria-live="polite" className={problems.length || mutationProblems || offline ? 'text-amber-200 text-sm' : 'text-cyan text-sm'}>{status}{offline && entries.some(e => e.dirty) ? entries.some(e => e.dirty && e.backupError) ? ' · Yerel taslak korumasını kontrol edin' : ' · Değişiklikler cihazında taslak olarak tutuluyor' : ''}</p>
      <button onClick={() => setExpanded(!expanded)} aria-expanded={expanded || problems.length > 0 || !!mutationProblems} className="text-xs underline">{expanded ? 'Ayrıntıları gizle' : 'Ayrıntılar'}</button>
    </div>
    {(expanded || problems.length > 0 || !!mutationProblems) && <div className="max-w-3xl mx-auto space-y-3 mt-3 max-h-[60vh] overflow-y-auto">
      {(entries.some(e => e.error?.includes('Yeniden giriş')) || operations.some(o => o.error?.includes('Yeniden giriş'))) && <button className="underline text-cyan" onClick={() => window.location.reload()}>Oturumu yenilemek için giriş ekranını aç</button>}
      {manager.formError && <p role="alert" className="text-amber-200">{manager.formError}</p>}
      {manager.mutations.backupError && <p role="alert" className="text-amber-200">{manager.mutations.backupError}</p>}
      {operations.map(operation => <section key={operation.id} className="rounded-xl bg-white/5 p-3 space-y-2 text-sm">
        <strong>{operation.url.startsWith('/api/social') ? 'Sosyal akış işlemi' : operation.url.startsWith('/api/saved') ? 'Kaydedilen mekân işlemi' : 'Grup işlemi'} · {operation.status === 'saving' ? 'Kaydediliyor' : operation.status === 'rejected' ? 'Sunucu işlemi reddetti' : 'Kaydedilemedi'}</strong>
        {operation.error && <p role="alert">{operation.error}</p>}
        <p className="break-words">{String((operation.body as any).text || (operation.body as any).title || (operation.body as any).activity || (operation.body as any).name || 'Bekleyen değişiklik')}</p>
        {operation.status === 'rejected' && <p>Bu işlem uygulanmadı. Formdaki bilgileri düzeltip yeniden gönderebilirsin.</p>}
        {operation.status === 'rejected' && <button className="underline" onClick={() => manager.mutations.dismissRejected(operation.id)}>Bildirimi kapat (form taslağı korunur)</button>}
        {!['saving', 'rejected'].includes(operation.status) && <button disabled={offline} className="underline text-cyan disabled:opacity-40" onClick={() => void manager.mutations.retry(operation.id).catch(() => {})}>Aynı işlemi güvenle tekrar dene</button>}
      </section>)}
      {entries.map(entry => <section key={entry.key} className="rounded-xl bg-white/5 p-3 space-y-2 text-sm">
        <div className="flex justify-between gap-2"><strong>{labels[entry.key] || 'Plan verisi'}</strong><span>{({ loading: 'Yükleniyor', saved: 'Kaydedildi', saving: 'Kaydediliyor', offline: entry.dirty ? 'Sunucu kaydı bekliyor' : 'Çevrimdışı', error: 'Kaydedilemedi / Yüklenemedi', conflict: 'Sürümler çakıştı' })[entry.status]}</span></div>
        {entry.error && <p role="alert" className="text-amber-200">{entry.error}</p>}
        {entry.backupError && <p role="alert" className="text-amber-200">{entry.backupError}</p>}
        {entry.dirty && entry.status !== 'conflict' && <button className="underline" onClick={() => download(entry.key, entry.value)}>Taslağımı indir</button>}
        {entry.status === 'conflict' ? <>
          <p>Sunucudaki sürüm, bu sekmedeki değişikliklerden farklı. Karar vermeden önce sürümleri karşılaştırabilir veya taslağını indirebilirsin.</p>
          <div className="flex flex-wrap gap-3">
            <button className="underline" onClick={() => setComparison(comparison === entry.key ? null : entry.key)}>Sürümleri karşılaştır</button>
            <button className="underline" onClick={() => download(entry.key, entry.value)}>Taslağımı indir</button>
            <button className="text-cyan" onClick={() => void entry.document.resolve('local')}>Benim sürümümü kaydet</button>
            <button className="text-cyan" onClick={() => { download(entry.key, entry.value); void entry.document.resolve('remote'); }}>Taslağımı indir ve sunucudakini kullan</button>
          </div>
          {comparison === entry.key && <div className="grid sm:grid-cols-2 gap-2"><div><h3>Bu sekmedeki taslak</h3><pre className="whitespace-pre-wrap break-all text-xs p-2 bg-black/20 max-h-64 overflow-auto">{JSON.stringify(entry.value, null, 2)}</pre></div><div><h3>Sunucudaki sürüm</h3><pre className="whitespace-pre-wrap break-all text-xs p-2 bg-black/20 max-h-64 overflow-auto">{JSON.stringify(entry.remote?.value, null, 2)}</pre></div></div>}
        </> : ['error', 'offline'].includes(entry.status) && <button disabled={offline} onClick={() => void entry.document.retry()} className="text-cyan underline disabled:opacity-40">Tekrar dene</button>}
      </section>)}
      {manager.hasFormDrafts() && <p className="text-xs opacity-70">Gönderilmemiş form metinleri bu cihazda taslak olarak tutuluyor. Sunucuya gönderilmesi için ilgili formu göndermelisin.</p>}
      {!entries.length && <p>Henüz kişisel kayıt yüklenmedi.</p>}
    </div>}
  </aside>;
}
