import { lazy, Suspense, useEffect, useState } from 'react';
import { Settings, X } from 'lucide-react';
import { useStoredState } from '../../hooks/useStoredState';
import { useSyncManager } from '../../sync/SyncProvider';
import { ConnectionsCenter } from '../ConnectionsCenter';
import { PlanCreator } from './PlanCreator';
import { MyPlans } from './MyPlans';

const AccountSettings = lazy(() => import('../AccountSettings').then(m => ({ default: m.AccountSettings })));

export function LinkleHome() {
  const [tab, setTab] = useState<'new' | 'plans'>('new');
  const [settings, setSettings] = useState(false);
  const [preferences, setPreferences] = useStoredState('preferences', { city: 'İstanbul' });
  const [error, setError] = useState('');
  const sync = useSyncManager();
  useEffect(() => { const close = () => setSettings(false); window.addEventListener('open-connections', close); return () => window.removeEventListener('open-connections', close); }, []);
  const logout = async () => {
    try {
      if (!await sync.flush()) throw new Error('Kaydedilmemiş değişiklikler var. Üstteki kayıt durumundan tekrar deneyin veya sürüm çakışmasını çözün.');
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Çıkış yapılamadı.');
      window.location.reload();
    } catch (e) { setError(e instanceof Error ? e.message : 'Çıkış yapılamadı.'); }
  };
  const tabClass = (on: boolean) => on ? 'glow-button flex-1' : 'flex-1 border border-white/10 rounded-lg px-5 py-3';

  return <div className="max-w-md mx-auto p-5 space-y-5">
    <header className="flex justify-between items-center">
      <h1 className="text-xl font-extrabold">VibeCheck<span className="text-accent ml-1">.</span></h1>
      <div className="flex gap-3"><ConnectionsCenter /><button aria-label="Ayarlar" aria-haspopup="dialog" className="w-11 h-11 border border-white/10 rounded-lg grid place-items-center" onClick={() => setSettings(true)}><Settings size={19} /></button></div>
    </header>
    <nav aria-label="Ana gezinme" className="flex gap-3">
      <button aria-current={tab === 'new'} className={tabClass(tab === 'new')} onClick={() => setTab('new')}>Yeni plan</button>
      <button aria-current={tab === 'plans'} className={tabClass(tab === 'plans')} onClick={() => setTab('plans')}>Planlarım</button>
    </nav>
    <main>{tab === 'new' ? <PlanCreator openPlans={() => setTab('plans')} /> : <MyPlans />}</main>
    {settings && <div data-app-dialog role="dialog" aria-modal="true" aria-label="Ayarlar" tabIndex={-1} className="settings-backdrop"><section className="settings-sheet">
      <header><h2>Ayarlar</h2><button data-dialog-close aria-label="Ayarları kapat" onClick={() => setSettings(false)}><X size={20} /></button></header>
      <div className="settings-body">
        <label className="block organic-card p-4">Varsayılan şehir<input className="block w-full bg-white/10 rounded-xl p-3 mt-1" maxLength={80} value={preferences.city} onChange={e => setPreferences({ ...preferences, city: e.target.value })} /></label>
        <Suspense fallback={<p>Yükleniyor…</p>}><AccountSettings /></Suspense>
        {error && <p role="alert" className="text-red-300">{error}</p>}
        <button className="w-full p-4 organic-card text-red-300 font-bold" onClick={logout}>Çıkış yap</button>
      </div>
    </section></div>}
  </div>;
}
