import { useState } from 'react';
import { requestJSON } from '../lib/http';
export function RecoveryScreen({ kind, token, close }: {kind:'forgot'|'verify'|'reset';token?:string;close():void}) {
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [error,setError]=useState('');const [done,setDone]=useState(false);
  return <main className="min-h-screen flex items-center justify-center p-6"><form className="organic-card p-8 w-full max-w-md space-y-5" onSubmit={async e=>{
    e.preventDefault();setBusy(true);setError('');const form=new FormData(e.currentTarget);
    if(kind==='reset'&&form.get('password')!==form.get('confirm')){setError('Şifreler eşleşmiyor.');setBusy(false);return;}
    try {
      const data=await requestJSON<{message?:string}>(`/api/recovery/${kind}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:form.get('email'),token,password:form.get('password')})});
      setMessage(data.message||(kind==='verify'?'E-posta adresin doğrulandı.':'Şifren güncellendi. Tüm cihazlardaki oturumlar kapatıldı; yeni şifrenle giriş yapabilirsin.'));setDone(true);
      history.replaceState(null,'',window.location.pathname+window.location.search);
    }catch(e){setError(e instanceof Error?e.message:'İşlem tamamlanamadı.');}finally{setBusy(false);}
  }}>
    <h1 className="text-2xl font-bold">{kind==='forgot'?'Şifremi unuttum':kind==='verify'?'E-posta doğrulama':'Yeni şifre belirle'}</h1>
    {!done&&kind==='forgot'&&<label className="block">E-posta<input name="email" type="email" autoComplete="email" required maxLength={254} className="w-full bg-white/10 p-3 rounded-xl mt-1"/></label>}
    {!done&&kind==='reset'&&<><label className="block">Yeni şifre<input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required className="w-full bg-white/10 p-3 rounded-xl mt-1"/></label><label className="block">Yeni şifre tekrar<input name="confirm" type="password" autoComplete="new-password" minLength={10} maxLength={128} required className="w-full bg-white/10 p-3 rounded-xl mt-1"/></label></>}
    {error&&<p role="alert" className="text-amber-200">{error}</p>}{message&&<p role="status">{message}</p>}
    {!done&&<button disabled={busy} className="glow-button w-full">{busy?'Bekleyin…':kind==='verify'?'E-posta adresimi doğrula':'Gönder'}</button>}
    <button type="button" onClick={close} className="w-full text-cyan">Giriş ekranına dön</button>
  </form></main>;
}
