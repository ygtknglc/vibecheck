import {LiveUpdates} from './LiveUpdates';
import { RecoveryScreen } from "./RecoveryScreen";
import { requestJSON } from "../lib/http";
import { SyncProvider } from "../sync/SyncProvider";
import { useEffect, useState, type ReactNode } from 'react';
export function AccountGate({ children }: { children: ReactNode }) {
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const [recovery,setRecovery] = useState<'forgot'|'verify'|'reset'|null>(fragment.has('verify')?'verify':fragment.has('reset')?'reset':null);
  const [recoveryToken] = useState(fragment.get('verify')||fragment.get('reset')||undefined);
  const [user, setUser] = useState<{ id: number; name: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const check = () => {
    setLoading(true); setError('');
    requestJSON<{ user: { id: number; name: string } | null }>('/api/auth/me').then(data => {
      setUser(data.user);
    }).catch(e => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(check, []);
  useEffect(()=>{const expired=()=>{setUser(null);setError('Oturumun sona erdi. Tekrar giriş yap.');};window.addEventListener('session-expired',expired);return()=>window.removeEventListener('session-expired',expired);},[]);
  if(recovery)return <RecoveryScreen kind={recovery} token={recoveryToken} close={()=>{history.replaceState(null,'',window.location.pathname+window.location.search);setRecovery(null);check();}}/>;
  if (loading) return <main className="min-h-screen grid place-items-center">Oturum kontrol ediliyor…</main>;
  if (user) return <SyncProvider key={user.id} userId={user.id}><LiveUpdates/>{children}</SyncProvider>;
  return <main className="min-h-screen flex items-center justify-center p-6">
    <form className="organic-card w-full max-w-md p-8 space-y-5" onSubmit={async event => {
      event.preventDefault(); setBusy(true); setError('');
      const values = Object.fromEntries(new FormData(event.currentTarget));
      try {
        const data = await requestJSON<{ user: { id: number; name: string } }>(`/api/auth/${register ? 'register' : 'login'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values) });
        setUser(data.user);
      } catch (e) { setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.'); }
      finally { setBusy(false); }
    }}>
      <h1 className="text-3xl font-bold">VibeCheck</h1>
      <p>{register ? 'Hesabını oluştur, planlarını kaybetme.' : 'Planlarına devam etmek için giriş yap.'}</p>
      {register && <label className="block">Adın<input name="name" autoComplete="name" required maxLength={60} className="block w-full bg-white/10 rounded-xl p-3 mt-1" /></label>}
      {register&&<label className="block">Kullanıcı adı (isteğe bağlı)<input aria-label="Kullanıcı adı (isteğe bağlı)" name="username" autoComplete="username" pattern="[a-z0-9_]{3,24}" maxLength={24} placeholder="orn_kullanici" className="block w-full bg-white/10 rounded-xl p-3 mt-1"/><span className="text-xs opacity-60">Boş bırakırsan otomatik atanır; profilinden değiştirebilirsin.</span></label>}
      <label className="block">E-posta<input name="email" type="email" autoComplete="email" required maxLength={254} className="block w-full bg-white/10 rounded-xl p-3 mt-1" /></label>
      <label className="block">Şifre<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={10} maxLength={128} className="block w-full bg-white/10 rounded-xl p-3 mt-1" /></label>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      <button disabled={busy} className="glow-button w-full disabled:opacity-50">{busy ? 'Bekleyin…' : register ? 'Hesap oluştur' : 'Giriş yap'}</button>
      <button type="button" disabled={busy} onClick={() => { setRegister(!register); setError(''); }} className="w-full text-cyan">{register ? 'Hesabım var' : 'Yeni hesap oluştur'}</button>
      <button type="button" onClick={()=>setRecovery('forgot')} className="w-full text-cyan">Şifremi unuttum</button>
      <button type="button" onClick={check} className="w-full text-sm">Bağlantıyı tekrar dene</button>
    </form>
  </main>;
}
