import {LearningToggle} from './linkle/LearningToggle';
import {OperationsPanel} from './OperationsPanel';
import {AccountDataTools} from './AccountDataTools';
import {SocialArchive} from './PostControls';
import { BlockedUsers } from './BlockedUsers';
import { ModerationPanel } from "./ModerationPanel";
import { useEffect, useState } from 'react';
import { api } from '../sync/api';
import { useFormDraft } from '../sync/SyncProvider';
type Session={id:string;current:boolean;expires:number;createdAt:number;lastSeen:number;agent:string};
export function AccountSettings(){
  const [moderator,setModerator]=useState(false);
  const [user,setUser]=useState<{id:number;name:string;username:string;email:string;emailVerified:boolean}|null>(null);const [sessions,setSessions]=useState<Session[]>([]);const [enabled,setEnabled]=useState(false);const [error,setError]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
  const profile=useFormDraft('profile-name',{name:'',username:''});
  const load=async()=>{try{const [account,rows,cap]=await Promise.all([api<{user:any}>('/api/auth/me'),api<Session[]>('/api/account/sessions'),api<{emailEnabled:boolean;moderator:boolean}>('/api/auth/capabilities')]);setUser(account.user);setSessions(rows);setEnabled(cap.emailEnabled);setModerator(cap.moderator);}catch(e){setError(e instanceof Error?e.message:'Hesap bilgileri yüklenemedi.');}};
  useEffect(()=>{void load();const changed=()=>void load();window.addEventListener('mutation-committed',changed);return()=>window.removeEventListener('mutation-committed',changed);},[]);
  const action=async(url:string,body:object)=>{setBusy(true);setError('');setMessage('');try{const result=await api<{message?:string}>(url,body);await load();setMessage(result.message||'İşlem tamamlandı.');window.dispatchEvent(new Event('profile-updated'));}catch(e){setError(e instanceof Error?e.message:'İşlem tamamlanamadı.');}finally{setBusy(false);}};
  return <section className="organic-card p-5 space-y-5"><h3 className="font-bold text-lg">Hesap ve güvenlik</h3>
    {error&&<p role="alert" className="text-amber-200">{error}</p>}{message&&<p role="status" className="text-cyan">{message}</p>}
    {user&&<><p>{user.email} · {user.emailVerified?'Doğrulanmış':'Henüz doğrulanmamış'}</p>{!user.emailVerified&&<><button disabled={busy||!enabled} className="text-cyan disabled:opacity-40" onClick={()=>void action('/api/account/verify-email',{})}>Doğrulama bağlantısı gönder</button>{!enabled&&<p className="text-xs opacity-60">E-posta gönderimi şu anda kullanılamıyor.</p>}</>}
    <form className="space-y-3" onSubmit={e=>{e.preventDefault();void action('/api/account/profile',{name:profile.value.name||user.name,username:profile.value.username||user.username});}}><label className="block">Görünen ad<input maxLength={60} placeholder={user.name} value={profile.value.name} onChange={e=>profile.update({...profile.value,name:e.target.value})} className="w-full bg-white/10 p-3 rounded-xl"/></label><label className="block">Kullanıcı adı<input aria-label="Kullanıcı adı" pattern="[a-z0-9_]{3,24}" maxLength={24} placeholder={user.username} value={profile.value.username||''} onChange={e=>profile.update({...profile.value,username:e.target.value.toLowerCase()})} className="w-full bg-white/10 p-3 rounded-xl"/><span className="text-xs opacity-60">3–24 küçük harf, rakam veya alt çizgi. Şu an: @{user.username}</span></label><button disabled={busy} className="text-cyan">Profili güncelle</button></form></>}
    <details><summary className="font-bold cursor-pointer">Aktif oturumlar ({sessions.length})</summary><div className="space-y-3 mt-3">{sessions.map(session=><div key={session.id} className="rounded-xl bg-white/5 p-3 text-sm"><p>{session.current?'Bu cihaz':session.agent}</p><p>Son kullanım: {session.lastSeen?new Date(session.lastSeen).toLocaleString('tr-TR'):'Bilinmiyor'}</p>{!session.current&&<button disabled={busy} className="text-red-200" onClick={()=>void action('/api/account/sessions/revoke',{id:session.id})}>Bu oturumu kapat</button>}</div>)}<button disabled={busy} onClick={()=>void action('/api/account/sessions/revoke',{others:true})} className="text-red-200">Diğer tüm oturumları kapat</button></div></details>
    <button className="text-accent" onClick={()=>window.dispatchEvent(new Event("open-connections"))}>Arkadaşlar ve mesajlar</button>
    <LearningToggle/>
    <SocialArchive refresh={()=>window.dispatchEvent(new Event("app-refresh"))}/>
    <BlockedUsers/>
    {user&&<AccountDataTools userId={user.id}/>}
    {moderator&&<><OperationsPanel/><ModerationPanel/></>}
  </section>;
}
